import { Injectable } from '@angular/core';
import { ApiService } from './api.service';
import { E2eeNativeService } from './e2ee-native.service';
import { Storage } from '@ionic/storage-angular';

export interface CodigoSeguridad {
  grupos: string[];             // 12 grupos de 5 cifras
  huella: string;               // identifica el par de claves (para saber si cambió)
  estado: 'verificado' | 'sin-verificar' | 'cambiado';
}

const VERIFICADOS = 'e2ee-codigos-verificados';

/*
 * Cifrado Olm (vodozemac) para un usuario, fuera de la pantalla de conversación.
 * Usa la misma sesión que el chat (clave = id del chat en los chats individuales),
 * así la conversación sigue por ella sin abrir otra.
 */
@Injectable({ providedIn: 'root' })
export class E2eeSesionesService {

  constructor(
    private api: ApiService,
    private e2eeNative: E2eeNativeService,
    private storage: Storage
  ) {}

  /*
   * Código de seguridad (como el "número de seguridad" de Signal): se calcula con
   * la clave de identidad de mi dispositivo y la del dispositivo del contacto.
   * Ordenadas, para que en los dos móviles salga exactamente el mismo número.
   * Si coincide al compararlo en persona o por llamada, nadie está en medio.
   */
  public async codigoSeguridad(usuarioId: number): Promise<CodigoSeguridad> {
    const mia = (await this.e2eeNative.ensureAccount()).identityKey;
    const bundles: any = await this.api.getE2eeDeviceBundles(usuarioId).toPromise();
    const suya = (Array.isArray(bundles) ? bundles : []).map((b: any) => b?.identity_key).filter(Boolean)[0];
    if (!mia || !suya) {
      throw new Error('Sin claves de identidad');
    }
    const [a, b] = [mia, suya].sort();
    let datos = new TextEncoder().encode('BlinderChat-codigo-seguridad-v1|' + a + '|' + b);
    // Varias vueltas de SHA-256 (como Signal) para que no salga barato buscar colisiones.
    for (let i = 0; i < 5200; i++) {
      datos = new Uint8Array(await crypto.subtle.digest('SHA-256', datos));
    }
    const extra = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('2|' + a + '|' + b)));
    const bytes = new Uint8Array([...datos, ...extra]);
    const grupos: string[] = [];
    for (let g = 0; g < 12; g++) {
      const o = g * 5;
      const n = ((bytes[o] * 2 ** 32) + (bytes[o + 1] << 24 >>> 0) + (bytes[o + 2] << 16) + (bytes[o + 3] << 8) + bytes[o + 4]) % 100000;
      grupos.push(String(n).padStart(5, '0'));
    }
    const huella = grupos.join('');
    let verificados: Record<string, string> = {};
    try { verificados = (await this.storage.get(VERIFICADOS)) || {}; } catch { /* sin almacenamiento */ }
    const previo = verificados[String(usuarioId)];
    const estado = !previo ? 'sin-verificar' : previo === huella ? 'verificado' : 'cambiado';
    return { grupos, huella, estado };
  }

  public async marcarVerificado(usuarioId: number, huella: string, verificado: boolean): Promise<void> {
    let verificados: Record<string, string> = {};
    try { verificados = (await this.storage.get(VERIFICADOS)) || {}; } catch { /* vacío */ }
    if (verificado) {
      verificados[String(usuarioId)] = huella;
    } else {
      delete verificados[String(usuarioId)];
    }
    await this.storage.set(VERIFICADOS, verificados);
  }

  // Si el otro reinstaló la app, su dispositivo tiene claves nuevas: la sesión guardada no sirve.
  private async validarSesion(clave: number | string, usuarioId: number): Promise<void> {
    try {
      const guardada = await this.e2eeNative.getChatSession(clave);
      if (!guardada) {
        return;
      }
      const respuesta = await this.api.getE2eeDeviceBundles(usuarioId).toPromise();
      const activas = (Array.isArray(respuesta) ? respuesta : [])
        .map((b: any) => b?.identity_key)
        .filter(Boolean);
      if (!guardada.remoteIdentityKey || !activas.includes(guardada.remoteIdentityKey)) {
        await this.e2eeNative.clearChatSession(clave, guardada.sessionId);
      }
    } catch (error) {
      console.warn('E2EE: no se pudo validar la sesión', error);
    }
  }

  public async cifrarParaUsuario(clave: number | string, usuarioId: number, plaintext: string): Promise<{
    sessionId: string; messageType: number; ciphertext: string;
  }> {
    await this.validarSesion(clave, usuarioId);

    const guardada = await this.e2eeNative.getChatSession(clave);
    if (guardada) {
      try {
        return await this.e2eeNative.encryptWithSession({ sessionId: guardada.sessionId, plaintext });
      } catch {
        await this.e2eeNative.clearChatSession(clave, guardada.sessionId);
      }
    }

    const bundle: any = await this.api.getE2eeDeviceBundle(usuarioId).toPromise();
    const fallback = Array.isArray(bundle?.fallback_key) ? bundle.fallback_key[0] : bundle?.fallback_key;
    const claveDestino = bundle?.one_time_prekey?.publicKey || fallback?.publicKey;
    if (!bundle?.identity_key || !claveDestino) {
      throw new Error('No hay bundle E2EE disponible para el destinatario');
    }

    const r = await this.e2eeNative.createOutboundSession({
      remoteIdentityKey: bundle.identity_key,
      remoteOneTimeKey: claveDestino,
      plaintext
    });
    await this.e2eeNative.saveChatSession(clave, r.sessionId, bundle.identity_key);
    return r;
  }
}
