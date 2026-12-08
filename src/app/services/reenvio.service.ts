import { Injectable } from '@angular/core';
import { ApiService } from './api.service';
import { E2eeNativeService } from './e2ee-native.service';
import { E2eeSesionesService } from './e2ee-sesiones.service';

/*
 * Reenviar una foto o un vídeo a otro contacto sin salir del visor.
 * El archivo (ya descifrado en este móvil) se vuelve a cifrar con una clave
 * nueva, se sube y se manda dentro de un mensaje Olm a ese contacto: es igual
 * que enviarlo por primera vez desde su chat.
 */
@Injectable({ providedIn: 'root' })
export class ReenvioService {

  private miId: number | null = null;

  constructor(
    private api: ApiService,
    private e2eeNative: E2eeNativeService,
    private sesiones: E2eeSesionesService
  ) {}

  public async reenviar(contacto: any, url: string, contenidoOriginal: any, tipo: 'imagen' | 'video', mime: string): Promise<void> {
    const chat = contacto?.usuarioCorrespondiente;
    const chatId = Number(chat?.id);
    if (!Number.isFinite(chatId) || chatId <= 0) {
      throw new Error('Chat no válido');
    }

    const yo = await this.miUsuario();
    const destinatario = Number(chat.usuario_id_1) === yo ? Number(chat.usuario_id_2) : Number(chat.usuario_id_1);
    if (!Number.isFinite(destinatario) || destinatario <= 0) {
      throw new Error('Destinatario no válido');
    }

    const blob = await (await fetch(url)).blob();

    // Archivo cifrado con una clave nueva (AES-256-GCM) y subido.
    const adjunto = await this.e2eeNative.cifrarAdjunto(await blob.arrayBuffer());
    const subida: any = await this.api
      .subirAdjuntoE2ee(new Blob([adjunto.cifrado], { type: 'application/octet-stream' }))
      .toPromise();
    if (!subida?.adjunto) {
      throw new Error('El servidor no ha devuelto el adjunto');
    }

    // Mismos datos de presentación (tamaño, duración, miniatura) con la clave nueva.
    const contenido = {
      ...(contenidoOriginal || {}),
      bcv: 1,
      tipo,
      m: contenidoOriginal?.m || mime || blob.type,
      k: adjunto.k,
      iv: adjunto.iv,
      h: adjunto.h
    };
    const texto = JSON.stringify(contenido);

    const cifrado = await this.sesiones.cifrarParaUsuario(chatId, destinatario, texto);
    const respuesta: any = await this.api
      .addSubEntity('chats-mensajes', chatId, 'mensajes', {
        texto: '',
        chat_id: chatId,
        e2ee: true,
        e2ee_session_id: cifrado.sessionId,
        e2ee_message_type: cifrado.messageType,
        e2ee_ciphertext: cifrado.ciphertext,
        e2ee_adjunto: subida.adjunto
      })
      .toPromise();

    const idMensaje = Number(respuesta?.mensaje_guardado?.id);
    if (!Number.isFinite(idMensaje)) {
      throw new Error(respuesta?.error || 'El servidor no ha guardado el mensaje');
    }

    // Olm no deja descifrar lo propio: se guarda en local para verlo en ese chat.
    await this.e2eeNative.cacheDecryptedMessage(chatId, idMensaje, texto);
    this.e2eeNative.audiosDescifrados.set(idMensaje, URL.createObjectURL(blob));
  }

  private async miUsuario(): Promise<number> {
    if (this.miId) {
      return this.miId;
    }
    const usuario: any = await this.api.getEntity('user').toPromise();
    this.miId = Number(usuario?.id);
    return this.miId;
  }
}
