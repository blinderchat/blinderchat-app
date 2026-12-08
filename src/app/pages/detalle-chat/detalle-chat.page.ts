import { EntregaService } from 'src/app/services/entrega.service';
import { NotificacionesSistemaService } from 'src/app/services/notificaciones-sistema.service';
import { TranslateService } from '@ngx-translate/core';
import { chatActivo } from 'src/app/services/chat-activo';
import {
  Component,
  NgZone,
  OnInit,
  OnDestroy
} from '@angular/core';

import { Keyboard } from '@capacitor/keyboard';

import { ImagenCifrada, Mensaje, NotaVoz, VideoCifrado } from 'src/app/models/Mensaje';
import { ApiService } from 'src/app/services/api.service';
import { NotificacionesNuevasService } from 'src/app/services/notificaciones-nuevas.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { E2eeNativeService } from 'src/app/services/e2ee-native.service';

import { ActionSheetController, NavController } from '@ionic/angular';

import {
  Media,
  MediaObject
} from '@ionic-native/media/ngx';

import { File } from '@ionic-native/file/ngx';

import {
  FileTransfer,
  FileTransferObject,
  FileUploadOptions,
  FileUploadResult
} from '@ionic-native/file-transfer/ngx';

import { environment } from 'src/environments/environment';

import { Subscription } from 'rxjs';

const TEXTO_NO_DISPONIBLE = '[Mensaje cifrado no disponible]';


@Component({
  selector: 'app-detalle-chat',
  templateUrl: './detalle-chat.page.html',
  styleUrls: ['./detalle-chat.page.scss'],
})
export class DetalleChatPage implements OnInit, OnDestroy {

  private currentUserId?: number;

  check: any;

  usuario: any;
  usuarioEnvia: any;
  chat: any;

  public messages: Mensaje[] = [];

  public lastMessage;

  public idChat: number;

  private e2eeDestinatarioId: number;

  public isLoading: boolean = true;

  public interval: any;

  private actualizacionPeriodicaEnCurso = false;

  private cargaInicialCompleta = false;

  // Id del último mensaje recibido del servidor (para pedir solo los nuevos).
  private ultimoIdServidor = 0;

  private validacionSesion: Promise<void> = Promise.resolve();

  private notificacionSub: Subscription;

  isRecording = false;

  recordingSeconds = 0;

  recordingTimer: any;

  audio: MediaObject;

  placeholder = 'Escribe un mensaje...';


  /*
   * =========================================================
   * TECLADO
   * =========================================================
   */

  private keyboardShowListener: any;
  private keyboardHideListener: any;


  /*
   * =========================================================
   * VISUAL VIEWPORT
   *
   * SOLO se utiliza para compensar el HEADER.
   * =========================================================
   */

  private visualViewportResizeHandler: any;
  private visualViewportScrollHandler: any;


  constructor(
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private ngZone: NgZone,
    private notificacionesService: NotificacionesNuevasService,
    private navCtrl: NavController,
    private media: Media,
    private file: File,
    private transfer: FileTransfer,
    private e2eeNative: E2eeNativeService,
    private notifSistema: NotificacionesSistemaService,
    private entrega: EntregaService,
    private translate: TranslateService,
    private actionSheetCtrl: ActionSheetController
  ) {}

  // Mantener pulsado un mensaje: copiar su texto y, si es propio, eliminarlo para todos.
  public async opcionesMensaje(mensaje: Mensaje): Promise<void> {
    const id = Number(mensaje?.id);
    const texto = typeof mensaje?.texto === 'string' ? mensaje.texto : '';
    const puedeBorrar = Number.isFinite(id) && id > 0 && Number(mensaje?.user_id) === Number(this.currentUserId);
    if (!texto && !puedeBorrar) {
      return;
    }
    const botones: any[] = [];
    if (texto) {
      botones.push({ text: this.translate.instant('bm-copiar'), role: 'copiar', icon: 'copy-outline' });
    }
    if (puedeBorrar) {
      botones.push({ text: this.translate.instant('bm-eliminar'), role: 'destructive', icon: 'trash-outline' });
    }
    botones.push({ text: this.translate.instant('grupos-cancelar'), role: 'cancel' });
    const hoja = await this.actionSheetCtrl.create({
      header: puedeBorrar ? this.translate.instant('bm-titulo') : undefined,
      subHeader: puedeBorrar ? this.translate.instant('bm-explica') : undefined,
      buttons: botones,
    });
    await hoja.present();
    const { role } = await hoja.onDidDismiss();
    if (role === 'copiar') {
      await this.copiarTexto(texto);
      return;
    }
    if (role !== 'destructive') {
      return;
    }
    this.apiService.borrarMensaje(Number(this.idChat), id).subscribe(
      () => this.ngZone.run(() => this.quitarMensaje(id)),
      () => this.utilities.showToast(this.translate.instant('bm-error'))
    );
  }

  private async copiarTexto(texto: string): Promise<void> {
    let copiado = false;
    try {
      await navigator.clipboard.writeText(texto);
      copiado = true;
    } catch {
      // WebView sin permiso de portapapeles: método clásico.
      const area = document.createElement('textarea');
      area.value = texto;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        copiado = document.execCommand('copy');
      } catch { /* sin portapapeles */ }
      document.body.removeChild(area);
    }
    this.utilities.showToast(this.translate.instant(copiado ? 'bm-copiado' : 'bm-error-copiar'));
  }

  private quitarMensaje(mensajeId: number): void {
    const antes = this.messages.length;
    this.messages = this.messages.filter(m => Number(m.id) !== mensajeId);
    if (this.messages.length !== antes) {
      this.guardarSnapshot();
    }
    this.e2eeNative.olvidarMensaje(Number(this.idChat), mensajeId).catch(() => {});
  }

  // La otra persona ha eliminado un mensaje para todos.
  private alBorrarMensaje = (evento: any) => {
    if (Number(evento?.detail?.chat_id) !== Number(this.idChat)) {
      return;
    }
    this.ngZone.run(() => this.quitarMensaje(Number(evento.detail.mensaje_id)));
  };


  // La otra persona ha destruido esta conversación: se vacía al momento.
  private alDestruirChat = (evento: any) => {
    if (Number(evento?.detail) !== Number(this.idChat)) {
      return;
    }
    this.ngZone.run(() => {
      this.messages = [];
      this.guardarSnapshot();
      this.utilities.showToast(this.translate.instant('dc-destruida-otro'));
    });
  };

  // Se registra al entrar (también al volver desde otra pantalla) y se quita al salir.
  ionViewWillEnter() {
    this.notifSistema.limpiar();
    window.removeEventListener('chat-destruido', this.alDestruirChat);
    window.addEventListener('chat-destruido', this.alDestruirChat);
  }

  // Chat a la vista (al entrar y al volver del visor de fotos): avisos de este
  // chat silenciados, escucha de mensajes al momento y consulta periódica.
  ionViewDidEnter() {
    this.getMensajes();
    this.instalarPegadoAbajo();
    // iPhone termina de colocar la pantalla un poco después de entrar:
    // se vuelve a bajar al último mensaje para que se vea entero.
    [150, 400, 900].forEach(ms => setTimeout(() => this.scrollToBottom(), ms));
  }

  /*
   * Pegado abajo: si estás al final de la conversación, sigue al final cuando
   * llega un mensaje nuevo o termina de cargar una foto (antes el desplazamiento
   * se hacía antes de pintar el mensaje y el último quedaba medio tapado).
   */
  private pegadoAbajo = true;
  private observadorChat: MutationObserver | null = null;

  private instalarPegadoAbajo(): void {
    const caja = document.getElementById('chat-wrapper');
    if (!caja || this.observadorChat) {
      return;
    }
    const bajar = () => {
      if (this.pegadoAbajo) {
        caja.scrollTop = caja.scrollHeight;
      }
    };
    caja.addEventListener('scroll', () => {
      this.pegadoAbajo = caja.scrollHeight - caja.clientHeight - caja.scrollTop < 120;
    }, { passive: true });
    // Fotos, miniaturas y vídeos cambian de alto al terminar de cargar.
    caja.addEventListener('load', () => requestAnimationFrame(bajar), true);
    // Los vídeos no avisan con "load", sino al conocer su tamaño.
    caja.addEventListener('loadedmetadata', () => requestAnimationFrame(bajar), true);

    // Si la caja de la conversación cambia de alto (al entrar, cuando la barra de
    // escribir termina de colocarse, al abrir o cerrar el teclado) o crece un
    // mensaje (foto, vídeo o nota de voz que termina de cargar), se sigue viendo
    // el último mensaje entero. En iPhone quedaba un poco tapado.
    const vigilarTamano = () => {
      if (!this.observadorTamano) {
        return;
      }
      Array.from(caja.children).forEach(hijo => this.observadorTamano.observe(hijo));
    };
    if (typeof ResizeObserver !== 'undefined') {
      this.observadorTamano = new ResizeObserver(() => requestAnimationFrame(bajar));
      this.observadorTamano.observe(caja);
      vigilarTamano();
    }

    this.observadorChat = new MutationObserver(() => {
      vigilarTamano();
      requestAnimationFrame(bajar);
    });
    this.observadorChat.observe(caja, { childList: true, subtree: true, characterData: true });
  }

  private observadorTamano: ResizeObserver | null = null;

  public ngOnInit(): void {

    /*
     * =======================================================
     * DATOS DEL CHAT
     * =======================================================
     */

    this.usuario =
      history.state.usuario ||
      history.state.chat;

    // Desde una notificación el id llega como texto.
    this.idChat = Number(history.state.chat_id);

    // Un grupo llega con su objeto "grupo" desde la lista de grupos.
    this.grupo = history.state.grupo || null;
    this.esGrupo = !!this.grupo;


    // Pintar al instante lo último que se vio de este chat mientras responde el servidor.
    if (Number.isFinite(this.idChat)) {
      this.e2eeNative.getChatSnapshot(this.idChat).then(snapshot => {
        if (snapshot && !this.cargaInicialCompleta && this.messages.length === 0) {
          this.messages = snapshot;
          setTimeout(() => this.scrollToBottom(), 50);
        }
      }).catch(() => {});
    }

    const peticionMensajes = this.apiService
      .getMensajesChat(this.idChat, undefined, !document.hidden)
      .toPromise();

    this.apiService.getEntity('user').subscribe(async (user: any) => {
      this.currentUserId = user?.id;

      // Si faltan los datos del chat (notificación, solicitud aceptada,
      // contacto...), se buscan: hacen falta para el nombre y para cifrar.
      await this.resolverChat();
      const chat = this.usuario?.usuarioCorrespondiente;

      if (this.esGrupo) {
        this.cargarMiembrosGrupo().catch(error => console.warn('No se pudieron cargar los miembros del grupo', error));
        this.apiService.deleteEntity('eliminar-notificaciones-grupo', 0).subscribe({ error: () => {} });
      } else if (chat && user?.id) {
        this.e2eeDestinatarioId =
          chat.usuario_id_1 == user.id
            ? chat.usuario_id_2
            : chat.usuario_id_1;

        // En segundo plano: comprobar que la sesión guardada sigue apuntando
        // al dispositivo actual del destinatario.
        this.validacionSesion = this.validarSesionDestinatario();
      }

      try {
        const mensajes: Mensaje[] = await peticionMensajes || [];
        this.messages = await this.procesarMensajesE2ee(mensajes);
        this.ultimoIdServidor = this.maxId(mensajes);
        this.guardarSnapshot();
        // Lo que ya no está en el servidor (registros eliminados) se borra también aquí.
        this.e2eeNative.podarChat(this.idChat, mensajes.map(m => Number(m.id))).catch(() => {});

        setTimeout(() => {
          this.scrollToBottom();
        }, 100);
      } catch (error) {
        console.log(error);
      }

      this.cargaInicialCompleta = true;
      this.iniciarIntervaloMensajes();
      // Ya con mis mensajes cargados: pintar al momento sus ✓ / ✓✓ azules.
      this.ngZone.run(() => this.markChatAsSeen());
    });

    this.usuarioEnvia =
      history.state.usuario_envia;


    /*
     * =======================================================
     * VALORES INICIALES
     * =======================================================
     */

    document.documentElement.style.setProperty(
      '--chat-keyboard-height',
      '0px'
    );

    document.documentElement.style.setProperty(
      '--chat-viewport-offset-top',
      '0px'
    );


    /*
     * =======================================================
     * TECLADO
     *
     * EL FOOTER SE MUEVE AQUÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¿ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â½.
     *
     * No esperamos a que el usuario escriba.
     * En cuanto Android anuncia keyboardWillShow,
     * usamos la altura real del teclado.
     * =======================================================
     */

    this.keyboardShowListener =
      Keyboard.addListener(
        'keyboardWillShow',
        (info) => {

          console.log(
            '================================'
          );

          console.log(
            'TECLADO ABIERTO'
          );

          console.log(
            'ALTURA TECLADO:',
            info.keyboardHeight
          );


          /*
           * FOOTER:
           *
           * Se coloca inmediatamente encima
           * del teclado.
           */

          document.documentElement.style.setProperty(
            '--chat-keyboard-height',
            `${info.keyboardHeight}px`
          );


          console.log(
            'FOOTER BOTTOM:',
            `${info.keyboardHeight}px`
          );


          /*
           * HEADER:
           *
           * Se actualiza por separado.
           */

          this.updateVisualViewportOffset();
          window.setTimeout(() => this.updateChatViewportHeight(), 100);
          window.setTimeout(() => this.updateChatViewportHeight(), 300);

          // Desplazar la conversaciÃƒÂ³n cuando el teclado termine de abrirse.
          window.setTimeout(() => this.scrollToBottom(), 100);
          window.setTimeout(() => this.scrollToBottom(), 100);


          console.log(
            '================================'
          );

        }
      );


    this.keyboardHideListener =
      Keyboard.addListener(
        'keyboardWillHide',
        () => {

          console.log(
            '================================'
          );

          console.log(
            'TECLADO CERRADO'
          );


          /*
           * Footer vuelve abajo.
           */

          document.documentElement.style.setProperty(
            '--chat-keyboard-height',
            '0px'
          );


          /*
           * Header vuelve a posiciÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¿ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â½n normal.
           */

          document.documentElement.style.setProperty(
            '--chat-viewport-offset-top',
            '0px'
          );


          console.log(
            'FOOTER BOTTOM: 0px'
          );

          console.log(
            '================================'
          );

        }
      );


    /*
     * =======================================================
     * VISUAL VIEWPORT
     *
     * SOLO HEADER.
     * =======================================================
     */

    if (window.visualViewport) {

      this.visualViewportResizeHandler =
        () => {

          this.updateVisualViewportOffset();
          window.setTimeout(() => this.updateChatViewportHeight(), 100);
          window.setTimeout(() => this.updateChatViewportHeight(), 300);

          // Desplazar la conversaciÃƒÂ³n cuando el teclado termine de abrirse.
          window.setTimeout(() => this.scrollToBottom(), 350);
          window.setTimeout(() => this.scrollToBottom(), 500);

        };


      this.visualViewportScrollHandler =
        () => {

          this.updateVisualViewportOffset();
          window.setTimeout(() => this.updateChatViewportHeight(), 100);
          window.setTimeout(() => this.updateChatViewportHeight(), 300);

          // Desplazar la conversaciÃƒÂ³n cuando el teclado termine de abrirse.
          window.setTimeout(() => this.scrollToBottom(), 350);
          window.setTimeout(() => this.scrollToBottom(), 500);

        };


      window.visualViewport.addEventListener(
        'resize',
        this.visualViewportResizeHandler
      );


      window.visualViewport.addEventListener(
        'scroll',
        this.visualViewportScrollHandler
      );


      /*
       * Estado inicial.
       */

      this.updateVisualViewportOffset();

    }


    /*
     * =======================================================
     * SCROLL INICIAL
     * =======================================================
     */

    this.scrollToBottom();


    /*
     * =======================================================
     * MENSAJES
     * =======================================================
     */



    /*
     * =======================================================
     * NOTIFICACIONES
     * =======================================================
     */

    this.notificacionSub = this.notificacionesService
      .getObservable()
      .subscribe(() => {
        // La notificación solo avisa de que hay algo nuevo: el mensaje
        // (cifrado) se descarga y se descifra desde el servidor.
        this.ngZone.run(() => this.cargarMensajesNuevos());
      });

  }


  /*
   * =========================================================
   * VISUAL VIEWPORT
   *
   * SOLO modifica el HEADER.
   *
   * El FOOTER no se toca aquÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¿ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â½.
   * =========================================================
   */

  private updateChatViewportHeight(): void {
    const viewport = window.visualViewport;

    if (viewport) {
      document.documentElement.style.setProperty(
        '--chat-viewport-height',
        `${Math.round(viewport.height)}px`
      );
    }
  }

  private updateVisualViewportOffset(): void {

    // En iPhone la pantalla ya no se desplaza con el teclado: la cabecera no se mueve.
    if (!window.visualViewport || document.body.classList.contains('plataforma-ios')) {
      return;
    }


    const offsetTop =
      window.visualViewport.offsetTop || 0;


    document.documentElement.style.setProperty(
      '--chat-viewport-offset-top',
      `${offsetTop}px`
    );


    console.log(
      'CHAT VIEWPORT OFFSET:',
      offsetTop
    );

  }


  /*
   * =========================================================
   * DESTROY
   * =========================================================
   */

  public ngOnDestroy(): void {
    this.observadorChat?.disconnect();
    this.observadorChat = null;
    this.observadorTamano?.disconnect();
    this.observadorTamano = null;

    this.notificacionSub?.unsubscribe();

    /*
     * Intervalo de mensajes.
     */

    if (this.interval) {

      clearInterval(
        this.interval
      );

      this.interval = null;

    }


    /*
     * Timer de grabaciÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¿ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â½n.
     */

    if (this.recordingTimer) {

      clearInterval(
        this.recordingTimer
      );

      this.recordingTimer = null;

    }


    /*
     * Listener teclado.
     */

    if (this.keyboardShowListener) {

      this.keyboardShowListener.remove();

      this.keyboardShowListener = null;

    }


    if (this.keyboardHideListener) {

      this.keyboardHideListener.remove();

      this.keyboardHideListener = null;

    }


    /*
     * Listener visualViewport resize.
     */

    if (
      window.visualViewport &&
      this.visualViewportResizeHandler
    ) {

      window.visualViewport.removeEventListener(
        'resize',
        this.visualViewportResizeHandler
      );

      this.visualViewportResizeHandler = null;

    }


    /*
     * Listener visualViewport scroll.
     */

    if (
      window.visualViewport &&
      this.visualViewportScrollHandler
    ) {

      window.visualViewport.removeEventListener(
        'scroll',
        this.visualViewportScrollHandler
      );

      this.visualViewportScrollHandler = null;

    }


    /*
     * Restaurar variables.
     */

    document.documentElement.style.setProperty(
      '--chat-keyboard-height',
      '0px'
    );

    document.documentElement.style.setProperty(
      '--chat-viewport-offset-top',
      '0px'
    );

  }


  /*
   * =========================================================
   * LEAVE
   * =========================================================
   */

  ionViewWillLeave() {

    window.removeEventListener('chat-destruido', this.alDestruirChat);
    document.removeEventListener('visibilitychange', this.alCambiarVisibilidadChat);
    window.removeEventListener('mensaje-nuevo', this.alLlegarMensaje);
    window.removeEventListener('mensaje-borrado', this.alBorrarMensaje);
    this.chatAbierto = false;
    if (chatActivo.id === Number(this.idChat)) {
      chatActivo.id = 0;
    }
    this.avisarSalidaPantalla();

    // Lo que llegó con el chat abierto ya está leído: se quitan los avisos.
    this.marcarMensajesNuevosLeidos();

    if (this.interval) {

      clearInterval(
        this.interval
      );

      this.interval = null;

    }

  }


  /*
   * =========================================================
   * OBTENER MENSAJES
   * =========================================================
   */

  public getMensajes(): void {
    this.chatAbierto = true;
    chatActivo.id = Number(this.idChat) || 0;
    document.removeEventListener('visibilitychange', this.alCambiarVisibilidadChat);
    document.addEventListener('visibilitychange', this.alCambiarVisibilidadChat);
    window.removeEventListener('mensaje-nuevo', this.alLlegarMensaje);
    window.addEventListener('mensaje-nuevo', this.alLlegarMensaje);
    window.removeEventListener('mensaje-borrado', this.alBorrarMensaje);
    window.addEventListener('mensaje-borrado', this.alBorrarMensaje);
    this.cargarMensajesNuevos();
    this.iniciarIntervaloMensajes();
    this.marcarMensajesNuevosLeidos();
    // Al entrar: leídos al momento (✓✓ azul para quien los envió), sin esperar 5 s.
    if (!document.hidden && Number.isFinite(this.idChat)) {
      this.markChatAsSeen();
    }
  }

  // Mientras la conversación está a la vista, el servidor no manda sus push.
  private chatAbierto = false;

  // Ha llegado un aviso de este chat: se carga ya (no a los 5 s).
  private repetirCarga = false;
  private alLlegarMensaje = (evento: any) => {
    if (Number(evento?.detail) !== Number(this.idChat)) {
      return;
    }
    if (this.actualizacionPeriodicaEnCurso) {
      this.repetirCarga = true;
      return;
    }
    // El aviso llega desde el plugin de notificaciones (fuera de Angular): sin
    // ngZone el mensaje se cargaba al momento pero no se pintaba hasta el
    // siguiente refresco (hasta 5 s).
    this.ngZone.run(() => this.cargarMensajesNuevos());
  };

  private alCambiarVisibilidadChat = () => {
    if (document.hidden) {
      this.avisarSalidaPantalla();
    } else if (this.chatAbierto) {
      this.ngZone.run(() => this.cargarMensajesNuevos());
    }
  };

  private avisarSalidaPantalla(): void {
    if (this.idChat) {
      this.apiService.salirDePantallaChat(this.idChat).subscribe({ error: () => { /* caduca solo en 12 s */ } });
    }
  }

  private iniciarIntervaloMensajes(): void {
    if (this.interval) {
      clearInterval(this.interval);
    }

    let ciclo = 0;

    // Dentro de Angular: este intervalo puede crearse tras una respuesta del
    // plugin nativo (fuera de Angular) y entonces los ✓✓ azules y los mensajes
    // nuevos no se pintaban hasta otro evento (por ejemplo, abrir el teclado).
    this.interval = setInterval(() => this.ngZone.run(() => {
      // Con la app en segundo plano no se consulta al servidor.
      if (document.hidden) {
        return;
      }
      this.cargarMensajesNuevos();
      this.markChatAsSeen();
      this.entrega.avisar();

      // Cada 10 s: comprobar si el otro usuario ha eliminado mensajes
      // (por si el aviso instantáneo no llega).
      ciclo++;
      if (ciclo % 2 === 0) {
        this.comprobarMensajesEliminados();
      }
    }), 5000);
  }

  private async comprobarMensajesEliminados(): Promise<void> {
    if (!this.cargaInicialCompleta) {
      return;
    }

    try {
      const respuesta = await this.apiService.getIdsMensajesChat(this.idChat).toPromise();

      // Un servidor sin soporte de ids_only devuelve mensajes completos: se ignora.
      if (!Array.isArray(respuesta) || respuesta.some(id => typeof id !== 'number')) {
        return;
      }

      const presentes = new Set<number>(respuesta);
      const antes = this.messages.length;
      this.messages = this.messages.filter(m => !Number.isFinite(Number(m.id)) || presentes.has(Number(m.id)));

      if (this.messages.length !== antes) {
        this.guardarSnapshot();
        await this.e2eeNative.podarChat(this.idChat, respuesta);
      }
    } catch (error) {
      console.warn('No se pudo comprobar si hay mensajes eliminados', error);
    }
  }

  /*
   * Solo pide al servidor los mensajes posteriores al último recibido y solo
   * descifra esos. Antes se descargaba y se volvía a procesar el chat entero.
   */
  private async cargarMensajesNuevos(): Promise<void> {
    if (!this.cargaInicialCompleta || this.actualizacionPeriodicaEnCurso) {
      return;
    }

    this.actualizacionPeriodicaEnCurso = true;

    try {
      const nuevos: Mensaje[] = await this.apiService
        .getMensajesChat(this.idChat, this.ultimoIdServidor, !document.hidden && this.chatAbierto)
        .toPromise() || [];

      this.ultimoIdServidor = Math.max(this.ultimoIdServidor, this.maxId(nuevos));

      const conocidos = new Set(this.messages.map(m => Number(m.id)));
      const pendientes = nuevos.filter(m => !conocidos.has(Number(m.id)));

      if (pendientes.length > 0) {
        const procesados = await this.procesarMensajesE2ee(pendientes);
        if (pendientes.some(m => Number(m.user_id) !== Number(this.currentUserId))) {
          this.marcarMensajesNuevosLeidos();
          if (!document.hidden) {
            this.notifSistema.limpiar();
          }
        }
        // Lo que se está enviando (sin id aún) sigue al final.
        const orden = (m: Mensaje) => m.temporal ? Number.MAX_SAFE_INTEGER : (Number(m.id) || 0);
        this.messages = [...this.messages, ...procesados]
          .sort((a, b) => orden(a) - orden(b));
        this.guardarSnapshot();

        setTimeout(() => {
          this.scrollToBottom();
        }, 100);
      }
    } catch (error) {
      console.error('E2EE POLLING: error al obtener mensajes', error);
    } finally {
      this.actualizacionPeriodicaEnCurso = false;
      if (this.repetirCarga) {
        this.repetirCarga = false;
        this.cargarMensajesNuevos();
      }
    }
  }

  // app-chat-item pinta a la izquierda los mensajes con icono.
  public esMensajeRecibido(m: Mensaje): boolean {
    if (this.currentUserId != null && m?.user_id != null) {
      return Number(m.user_id) !== Number(this.currentUserId);
    }
    return !!m?.avatar;
  }

  private marcarMensajesNuevosLeidos(): void {
    if (Number.isFinite(this.idChat)) {
      const chatId = Number(this.idChat);
      this.apiService.addEntity('eliminar-mensajes-nuevos-por-chat/' + chatId, {}).subscribe({
        next: () => window.dispatchEvent(new CustomEvent('mensajes-leidos', { detail: chatId })),
        error: () => {},
      });
    }
  }

  private async resolverChat(): Promise<void> {
    if (this.esGrupo || this.usuario?.usuarioCorrespondiente) {
      return;
    }

    const estado = history.state || {};

    try {
      const lista: any = await this.apiService.getEntity('obtener-usuario-y-contacto').toPromise();
      const encontrado = (Array.isArray(lista) ? lista : [])
        .find((x: any) => Number(x?.usuarioCorrespondiente?.id) === Number(this.idChat));

      if (encontrado) {
        this.usuario = encontrado;
        return;
      }
    } catch (error) {
      console.warn('No se pudieron cargar los datos del chat', error);
    }

    // Último recurso: el chat que trae la pantalla de origen (p. ej. al aceptar una solicitud).
    const chat = estado.chat?.usuario_id_1 ? estado.chat : null;
    if (chat) {
      this.usuario = {
        usuarioCorrespondiente: chat,
        contacto: estado.usuario_envia?.name || estado.usuario_envia?.nombre || null
      };
    }
  }

  private maxId(mensajes: Mensaje[]): number {
    let max = 0;
    for (const m of mensajes) {
      const id = Number(m.id);
      if (Number.isFinite(id) && id > max) {
        max = id;
      }
    }
    return max;
  }

  private guardarSnapshot(): void {
    if (Number.isFinite(this.idChat)) {
      this.e2eeNative.saveChatSnapshot(this.idChat, this.messages.filter(m => !m.temporal)).catch(() => {});
    }
  }

  private async procesarMensajesE2ee(mensajes: Mensaje[]): Promise<Mensaje[]> {
    const resultado: Mensaje[] = [];
    const chatId = Number(this.idChat);
    // Una sola lectura de la caché para todo el lote (antes era una por mensaje).
    const cache = Number.isFinite(chatId)
      ? await this.e2eeNative.getChatDecryptedMessages(chatId)
      : {};
    const nuevosEnCache: Array<[number, string]> = [];
    const bundlesPorUsuario = new Map<number, any[]>();

    for (const mensaje of mensajes) {
      if (!mensaje.e2ee) {
        resultado.push(mensaje);
        continue;
      }

      const id = Number(mensaje.id);
      const textoCacheado = cache[String(id)];

      if (typeof textoCacheado === 'string') {
        resultado.push({ ...mensaje, texto: textoCacheado });
        continue;
      }

      // Olm no permite descifrar los mensajes propios: solo se ven si se
      // guardaron al enviarlos desde este mismo dispositivo.
      const esPropio = Number(mensaje.user_id) === Number(this.currentUserId);
      const claveFallo = `${chatId}:${id}`;

      if (
        esPropio ||
        !mensaje.e2ee_session_id ||
        mensaje.e2ee_message_type === undefined ||
        mensaje.e2ee_message_type === null ||
        !mensaje.e2ee_ciphertext ||
        this.e2eeNative.noDescifrables.has(claveFallo)
      ) {
        resultado.push({ ...mensaje, texto: TEXTO_NO_DISPONIBLE });
        continue;
      }

      try {
        const plaintext = await this.descifrarMensajeRecibido(mensaje, bundlesPorUsuario);

        if (Number.isFinite(id)) {
          nuevosEnCache.push([id, plaintext]);
        }

        resultado.push({ ...mensaje, texto: plaintext });
      } catch (error) {
        // Un mensaje Olm que no se pudo descifrar no se podrá descifrar después:
        // no se reintenta en cada refresco.
        if (!(error as any)?.transitorio) {
          this.e2eeNative.noDescifrables.add(claveFallo);
        }

        console.error('E2EE DECRYPT ERROR: no se pudo descifrar el mensaje', {
          chatId,
          messageId: mensaje.id,
          error: error instanceof Error ? error.message : String(error)
        });

        resultado.push({ ...mensaje, texto: TEXTO_NO_DISPONIBLE });
      }
    }

    if (nuevosEnCache.length > 0) {
      await this.e2eeNative.cacheDecryptedMessages(chatId, nuevosEnCache);
    }

    return resultado.map(m => this.aplicarContenido(m));
  }

  private async descifrarMensajeRecibido(
    mensaje: Mensaje,
    bundlesPorUsuario: Map<number, any[]>
  ): Promise<string> {
    try {
      const descifrado = await this.e2eeNative.decryptWithSession({
        sessionId: mensaje.e2ee_session_id,
        messageType: Number(mensaje.e2ee_message_type),
        ciphertext: mensaje.e2ee_ciphertext
      });
      return descifrado.plaintext;
    } catch (sessionError) {
      // Solo un mensaje de tipo 0 (pre-key) puede abrir una sesión nueva.
      if (!mensaje.user_id || Number(mensaje.e2ee_message_type) !== 0) {
        throw sessionError;
      }

      const emisorId = Number(mensaje.user_id);
      let bundles = bundlesPorUsuario.get(emisorId);

      if (!bundles) {
        let respuesta: any;
        try {
          respuesta = await this.apiService.getE2eeDeviceBundles(emisorId).toPromise();
        } catch (networkError) {
          // Fallo de red: se puede reintentar en el siguiente refresco.
          throw Object.assign(new Error('No se pudieron obtener los dispositivos del emisor'), { transitorio: true });
        }
        bundles = Array.isArray(respuesta) ? respuesta : [];
        bundlesPorUsuario.set(emisorId, bundles);
      }

      let ultimoError: any = sessionError;

      for (const bundle of bundles) {
        if (!bundle?.identity_key) {
          continue;
        }

        try {
          const descifrado = await this.e2eeNative.createInboundSession({
            theirIdentityKey: bundle.identity_key,
            messageType: 0,
            ciphertext: mensaje.e2ee_ciphertext
          });

          // El otro extremo ha abierto una sesión nueva (por ejemplo, tras
          // borrar los datos de la app): las respuestas deben ir por ella.
          await this.e2eeNative.saveChatSession(
            this.claveSesion(emisorId),
            descifrado.sessionId,
            bundle.identity_key
          );

          return descifrado.plaintext;
        } catch (deviceError) {
          ultimoError = deviceError;
        }
      }

      throw ultimoError;
    }
  }

  /*
   * Si el destinatario borró los datos de la app o la reinstaló, su
   * dispositivo tiene claves nuevas y la sesión guardada ya no le sirve:
   * se descarta para que el próximo envío abra una sesión nueva.
   */
  private async validarSesionUsuario(usuarioId: number): Promise<void> {
    const clave = this.claveSesion(usuarioId);

    try {
      const guardada = await this.e2eeNative.getChatSession(clave);

      if (!guardada) {
        return;
      }

      const respuesta = await this.apiService
        .getE2eeDeviceBundles(usuarioId)
        .toPromise();
      const clavesActivas = (Array.isArray(respuesta) ? respuesta : [])
        .map((bundle: any) => bundle?.identity_key)
        .filter(Boolean);

      if (!guardada.remoteIdentityKey || !clavesActivas.includes(guardada.remoteIdentityKey)) {
        await this.e2eeNative.clearChatSession(clave, guardada.sessionId);
      }
    } catch (error) {
      console.warn('E2EE: no se pudo validar la sesión', error);
    }
  }

  private async validarSesionDestinatario(): Promise<void> {
    if (this.e2eeDestinatarioId) {
      await this.validarSesionUsuario(this.e2eeDestinatarioId);
    }
  }

  // Chats individuales: la sesión se guarda por chat. Grupos: por usuario.
  private claveSesion(usuarioId: number): number | string {
    return this.esGrupo ? `u:${usuarioId}` : this.idChat;
  }

  /*
   * =========================================================
   * GRUPOS
   * =========================================================
   */

  public esGrupo = false;

  public grupo: any = null;

  public miembrosGrupo: Array<{ id: number; name: string; es_creador?: boolean }> = [];

  public get nombresMiembros(): string {
    const yo = Number(this.currentUserId);
    return this.miembrosGrupo
      .map(m => (Number(m.id) === yo ? this.translate.instant('grupos-tu') : m.name))
      .join(', ');
  }

  private async cargarMiembrosGrupo(): Promise<Array<{ id: number; name: string }>> {
    const respuesta: any = await this.apiService
      .getEntity(`usuarios-grupo/${this.idChat}`)
      .toPromise();

    this.miembrosGrupo = Array.isArray(respuesta?.miembros) ? respuesta.miembros : [];
    return this.miembrosGrupo;
  }

  public abrirOpcionesGrupo(): void {
    this.navCtrl.navigateForward('/opciones-grupo', {
      state: { chat_id: this.idChat, grupo: this.grupo }
    });
  }

  /*
   * =========================================================
   * ENVIAR (todo cifrado de extremo a extremo)
   *
   * Texto, fotos y notas de voz siguen el mismo camino:
   *   - los archivos se cifran con una clave AES nueva y se suben cifrados;
   *   - el texto (o la clave del archivo) viaja dentro de un mensaje Olm;
   *   - en un grupo, el mensaje Olm se cifra una vez por cada miembro.
   * =========================================================
   */

  public enviandoNotaVoz = false;

  public async enviarNotaVoz(nota: { blob: Blob; duracion: number; mime: string }): Promise<void> {
    this.enviandoNotaVoz = true;

    try {
      const adjunto = await this.subirCifrado(nota.blob);

      const contenido: NotaVoz = {
        bcv: 1,
        tipo: 'audio',
        k: adjunto.k,
        iv: adjunto.iv,
        h: adjunto.h,
        d: nota.duracion,
        m: nota.mime
      };

      const enviado = await this.enviarCifrado(JSON.stringify(contenido), { e2ee_adjunto: adjunto.id });
      // El audio propio ya está en memoria: se reproduce sin descargarlo.
      this.e2eeNative.audiosDescifrados.set(Number(enviado.id), URL.createObjectURL(nota.blob));
    } catch (error) {
      console.error('Error al enviar la nota de voz', error);
      this.utilities.showToast(this.mensajeDeError(error, 'No se ha podido enviar la nota de voz'));
    } finally {
      this.enviandoNotaVoz = false;
    }
  }

  /*
   * Foto o vídeo enviándose: aparece ya en la conversación (con la foto o la
   * miniatura) y un porcentaje encima, para saber que se está enviando.
   * Al guardarse en el servidor se sustituye por el mensaje real.
   */
  private crearTemporal(vistaPrevia: string | undefined): Mensaje {
    const temporal: Mensaje = {
      temporal: true,
      enviando: 0,
      texto: '',
      imagen: vistaPrevia,
      user_id: Number(this.currentUserId),
      created_at: Date.now(),
      chat_id: this.idChat,
    };
    this.messages = [...this.messages, temporal];
    this.scrollToBottom();
    return temporal;
  }

  private quitarTemporal(temporal: Mensaje): void {
    this.messages = this.messages.filter(m => m !== temporal);
  }

  private async enviarFoto(dataUrl: string): Promise<void> {
    const temporal = this.crearTemporal(dataUrl);
    try {
      await this.enviarFotoConProgreso(dataUrl, temporal);
    } finally {
      this.quitarTemporal(temporal);
    }
  }

  // Preparar y cifrar: hasta el 10 %; subir: hasta el 95 %; enviar el mensaje: 100 %.
  private async enviarFotoConProgreso(dataUrl: string, temporal: Mensaje): Promise<void> {
    const foto = await this.comprimirImagen(dataUrl);
    temporal.enviando = 5;
    const adjunto = await this.subirCifrado(foto.blob, f => temporal.enviando = Math.round(10 + f * 85));
    temporal.enviando = 95;

    const contenido: ImagenCifrada = {
      bcv: 1,
      tipo: 'imagen',
      k: adjunto.k,
      iv: adjunto.iv,
      h: adjunto.h,
      m: 'image/jpeg',
      an: foto.ancho,
      al: foto.alto
    };

    const enviada = await this.enviarCifrado(JSON.stringify(contenido), { e2ee_adjunto: adjunto.id });
    this.e2eeNative.audiosDescifrados.set(Number(enviada.id), URL.createObjectURL(foto.blob));
  }

  /*
   * VÍDEO: se cifra entero (máx. 48 MB). Dentro del mensaje Olm viajan la
   * clave, la duración y una miniatura pequeña para mostrarlo sin descargarlo.
   */
  public enviandoVideo = false;
  private readonly MAX_VIDEO_BYTES = 48 * 1024 * 1024;

  public async enviarVideo(archivo: Blob): Promise<void> {
    this.enviandoVideo = true;
    let temporal: Mensaje | null = null;

    try {
      if (archivo.size > this.MAX_VIDEO_BYTES) {
        this.utilities.showToast(this.translate.instant('vc-demasiado-grande'));
        return;
      }

      const datos = await this.datosVideo(archivo);
      // El vídeo aparece ya con su miniatura y el porcentaje enviado encima.
      temporal = this.crearTemporal(datos.miniatura);
      const adjunto = await this.subirCifrado(archivo, f => temporal.enviando = Math.round(5 + f * 90));
      temporal.enviando = 95;

      const contenido: VideoCifrado = {
        bcv: 1,
        tipo: 'video',
        k: adjunto.k,
        iv: adjunto.iv,
        h: adjunto.h,
        m: archivo.type || 'video/mp4',
        d: datos.duracion,
        s: archivo.size,
        an: datos.ancho,
        al: datos.alto,
        t: datos.miniatura
      };

      const enviado = await this.enviarCifrado(JSON.stringify(contenido), { e2ee_adjunto: adjunto.id });
      this.e2eeNative.audiosDescifrados.set(Number(enviado.id), URL.createObjectURL(archivo));
    } catch (error) {
      console.error('Error al enviar el vídeo', JSON.stringify({
        estado: (error as any)?.status,
        mensaje: (error as any)?.message,
        servidor: (error as any)?.error
      }));
      const estado = (error as any)?.status;
      const motivo = estado === 413 || estado === 422
        ? 'el vídeo es demasiado grande para el servidor'
        : estado === 0 ? 'se ha cortado la conexión' : null;
      this.utilities.showToast(motivo
        ? `No se ha podido enviar el vídeo: ${motivo}`
        : this.mensajeDeError(error, 'No se ha podido enviar el vídeo'));
    } finally {
      if (temporal) {
        this.quitarTemporal(temporal);
      }
      this.enviandoVideo = false;
    }
  }

  // Duración, tamaño y una miniatura JPEG pequeña (cabe dentro del mensaje cifrado).
  private datosVideo(archivo: Blob): Promise<{ duracion: number; ancho: number; alto: number; miniatura: string | undefined }> {
    return new Promise(resolve => {
      const url = URL.createObjectURL(archivo);
      const video = document.createElement('video');
      let terminado = false;

      const acabar = (miniatura?: string) => {
        if (terminado) {
          return;
        }
        terminado = true;
        const duracion = Number.isFinite(video.duration) ? Math.round(video.duration) : 0;
        resolve({ duracion, ancho: video.videoWidth || 0, alto: video.videoHeight || 0, miniatura });
        URL.revokeObjectURL(url);
      };

      video.muted = true;
      video.preload = 'metadata';
      video.playsInline = true;

      video.onloadedmetadata = () => {
        const momento = Number.isFinite(video.duration) ? Math.min(1, video.duration / 2) : 0;
        video.currentTime = momento;
      };

      video.onseeked = () => {
        try {
          const escala = Math.min(1, 320 / Math.max(video.videoWidth || 1, video.videoHeight || 1));
          const lienzo = document.createElement('canvas');
          lienzo.width = Math.max(1, Math.round((video.videoWidth || 320) * escala));
          lienzo.height = Math.max(1, Math.round((video.videoHeight || 180) * escala));
          lienzo.getContext('2d').drawImage(video, 0, 0, lienzo.width, lienzo.height);

          let calidad = 0.6;
          let miniatura = lienzo.toDataURL('image/jpeg', calidad);
          while (miniatura.length > 24000 && calidad > 0.2) {
            calidad -= 0.15;
            miniatura = lienzo.toDataURL('image/jpeg', calidad);
          }
          acabar(miniatura.length <= 24000 ? miniatura : undefined);
        } catch (error) {
          acabar();
        }
      };

      video.onerror = () => acabar();
      setTimeout(() => acabar(), 5000);
      video.src = url;
    });
  }

  // Reduce la foto a 1600 px como máximo: se envía rápido y cabe en el límite del servidor.
  private comprimirImagen(dataUrl: string): Promise<{ blob: Blob; ancho: number; alto: number }> {
    return new Promise((resolve, reject) => {
      const imagen = new Image();

      imagen.onload = () => {
        const escala = Math.min(1, 1600 / Math.max(imagen.width, imagen.height));
        const ancho = Math.max(1, Math.round(imagen.width * escala));
        const alto = Math.max(1, Math.round(imagen.height * escala));
        const lienzo = document.createElement('canvas');
        lienzo.width = ancho;
        lienzo.height = alto;
        lienzo.getContext('2d').drawImage(imagen, 0, 0, ancho, alto);

        const exportar = (calidad: number) => lienzo.toBlob(blob => {
          if (!blob) {
            reject(new Error('No se ha podido preparar la foto'));
          } else if (blob.size > 1.7 * 1024 * 1024 && calidad > 0.5) {
            exportar(calidad - 0.15);
          } else {
            resolve({ blob, ancho, alto });
          }
        }, 'image/jpeg', calidad);

        exportar(0.82);
      };

      imagen.onerror = () => reject(new Error('No se ha podido leer la foto'));
      imagen.src = dataUrl;
    });
  }

  private async subirCifrado(blob: Blob, alProgreso?: (fraccion: number) => void): Promise<{ id: string; k: string; iv: string; h: string }> {
    const adjunto = await this.e2eeNative.cifrarAdjunto(await blob.arrayBuffer());
    const cifrado = new Blob([adjunto.cifrado], { type: 'application/octet-stream' });

    const subida: any = alProgreso
      ? await this.apiService.subirAdjuntoE2eeConProgreso(cifrado, alProgreso)
      : await this.apiService.subirAdjuntoE2ee(cifrado).toPromise();

    if (!subida?.adjunto) {
      throw new Error('El servidor no ha devuelto el adjunto');
    }

    return { id: subida.adjunto, k: adjunto.k, iv: adjunto.iv, h: adjunto.h };
  }

  /*
   * Cifra el contenido, lo envía y lo añade a la conversación.
   * El texto propio se guarda en la caché local, porque Olm no permite
   * descifrar después lo que uno mismo cifró.
   */
  private async enviarCifrado(plaintext: string, extra: Partial<Mensaje> = {}): Promise<Mensaje> {
    const msj: Mensaje = {
      texto: '',
      created_at: Date.now(),
      chat_id: this.idChat,
      e2ee: true,
      ...extra
    };

    if (this.esGrupo) {
      msj.e2ee_destinatarios = await this.cifrarParaGrupo(plaintext);
    } else {
      if (!this.e2eeDestinatarioId) {
        throw new Error('No se ha podido identificar al destinatario');
      }
      const e2eeResult = await this.cifrarParaDestinatario(plaintext);
      msj.e2ee_session_id = e2eeResult.sessionId;
      msj.e2ee_message_type = e2eeResult.messageType;
      msj.e2ee_ciphertext = e2eeResult.ciphertext;
    }

    const respuesta: any = await this.apiService
      .addSubEntity('chats-mensajes', this.idChat, 'mensajes', msj)
      .toPromise();

    const guardado = respuesta?.mensaje_guardado || {};
    const idMensaje = Number(guardado.id);

    if (!Number.isFinite(idMensaje)) {
      throw new Error(respuesta?.error || 'El servidor no ha guardado el mensaje');
    }

    await this.e2eeNative.cacheDecryptedMessage(this.idChat, idMensaje, plaintext);

    const nuevo = this.aplicarContenido({
      ...msj,
      ...guardado,
      e2ee_destinatarios: undefined,
      user_id: Number(this.currentUserId),
      avatar: undefined,
      imagen: undefined,
      texto: plaintext,
      // Recién enviado: está en el servidor pero aún no ha llegado a su móvil
      // (sin ✓). El ✓ y el doble ✓ azul llegan con updateVistoStatusForMessages.
      visto: (guardado.visto ?? 0) as any,
      entregado: (guardado.entregado ?? 0) as any
    });

    // El refresco periódico puede haberlo traído ya (sin texto, porque es propio).
    const yaListado = this.messages.find(m => Number(m.id) === idMensaje);
    if (yaListado) {
      Object.assign(yaListado, nuevo);
    } else {
      this.messages.push(nuevo);
    }

    this.guardarSnapshot();
    setTimeout(() => this.scrollToBottom(), 100);

    return nuevo;
  }

  // Un mensaje cifrado puede llevar dentro una nota de voz o una foto (JSON) en vez de texto.
  private aplicarContenido(m: Mensaje): Mensaje {
    if (!m?.e2ee) {
      return m;
    }

    if (typeof m.texto === 'string' && m.texto.startsWith('{"bcv":')) {
      try {
        const contenido = JSON.parse(m.texto);
        if (contenido?.k && contenido.iv && contenido.h) {
          if (contenido.tipo === 'audio') {
            return { ...m, notaVoz: contenido, texto: '', full_url_audio: undefined };
          }
          if (contenido.tipo === 'imagen') {
            return { ...m, imagenCifrada: contenido, texto: '', full_url_audio: undefined };
          }
          if (contenido.tipo === 'video') {
            return { ...m, videoCifrado: contenido, texto: '', full_url_audio: undefined };
          }
        }
      } catch (error) {
        // No es un adjunto: se muestra como texto.
      }
    }

    // En los mensajes cifrados, el archivo del servidor también está cifrado.
    return { ...m, full_url_audio: undefined };
  }

  public trackMensaje(index: number, m: Mensaje): any {
    return m?.id ?? index;
  }

  // Nombre de quien envía, encima de la burbuja (solo en grupos y en mensajes recibidos).
  public remitente(m: Mensaje): string | null {
    if (!this.esGrupo || !this.esMensajeRecibido(m)) {
      return null;
    }
    const miembro = this.miembrosGrupo.find(x => Number(x.id) === Number(m.user_id));
    return miembro?.name || m.user_name || null;
  }

  /*
   * Cifra un texto para el dispositivo actual de un usuario (Olm).
   * Se comprueba en cada envío: puede haber cambiado de dispositivo.
   */
  private async cifrarParaUsuario(usuarioId: number, plaintext: string): Promise<any> {
    const clave = this.claveSesion(usuarioId);

    await this.validarSesionUsuario(usuarioId);

    const guardada = await this.e2eeNative.getChatSession(clave);

    if (guardada) {
      try {
        return await this.e2eeNative.encryptWithSession({
          sessionId: guardada.sessionId,
          plaintext
        });
      } catch (sessionError) {
        // La sesión ya no existe en este dispositivo: se abre una nueva.
        await this.e2eeNative.clearChatSession(clave, guardada.sessionId);
      }
    }

    const bundle = await this.apiService
      .getE2eeDeviceBundle(usuarioId)
      .toPromise();

    // Si se han agotado las one-time keys se usa la fallback key.
    const fallback = Array.isArray(bundle?.fallback_key)
      ? bundle.fallback_key[0]
      : bundle?.fallback_key;
    const claveDestino = bundle?.one_time_prekey?.publicKey || fallback?.publicKey;

    if (!bundle?.identity_key || !claveDestino) {
      throw new Error('No hay bundle E2EE disponible para el destinatario');
    }

    const e2eeResult = await this.e2eeNative.createOutboundSession({
      remoteIdentityKey: bundle.identity_key,
      remoteOneTimeKey: claveDestino,
      plaintext
    });

    await this.e2eeNative.saveChatSession(clave, e2eeResult.sessionId, bundle.identity_key);

    return e2eeResult;
  }

  private async cifrarParaDestinatario(plaintext: string): Promise<any> {
    await this.validacionSesion;
    return this.cifrarParaUsuario(this.e2eeDestinatarioId, plaintext);
  }

  /*
   * Una copia cifrada por miembro. Se hace de uno en uno: el plugin nativo
   * guarda todas las sesiones en un mismo archivo.
   */
  private async cifrarParaGrupo(plaintext: string): Promise<Mensaje['e2ee_destinatarios']> {
    const yo = Number(this.currentUserId);
    const otros = (await this.cargarMiembrosGrupo()).filter(m => Number(m.id) !== yo);

    if (otros.length === 0) {
      throw new Error(this.translate.instant('grupos-nadie-mas'));
    }

    const copias: Mensaje['e2ee_destinatarios'] = [];
    const sinCifrado: string[] = [];

    for (const miembro of otros) {
      try {
        const r = await this.cifrarParaUsuario(Number(miembro.id), plaintext);
        copias.push({
          user_id: Number(miembro.id),
          e2ee_session_id: r.sessionId,
          e2ee_message_type: r.messageType,
          e2ee_ciphertext: r.ciphertext
        });
      } catch (error) {
        console.warn('E2EE: no se pudo cifrar para un miembro del grupo', error);
        sinCifrado.push(miembro.name);
      }
    }

    if (copias.length === 0) {
      throw new Error(this.translate.instant('grupos-nadie-cifrado'));
    }

    if (sinCifrado.length > 0) {
      this.utilities.showToast(this.translate.instant('grupos-no-enviado-a', { nombres: sinCifrado.join(', ') }));
    }

    return copias;
  }

  private mensajeDeError(error: any, porDefecto: string): string {
    const texto = error instanceof Error ? error.message : '';
    const deGrupo = ['grupos-nadie-mas', 'grupos-nadie-cifrado'].map(k => this.translate.instant(k));
    return deGrupo.includes(texto) || /destinatario/i.test(texto) ? texto : porDefecto;
  }

  public enviandoMensaje = false;

  public async sendMessage(message: Mensaje): Promise<void> {
    const texto = (message.texto || '').trim();

    if (!texto && !message.imagen) {
      return;
    }

    this.enviandoMensaje = true;

    try {
      if (message.imagen) {
        await this.enviarFoto(message.imagen);
      }

      if (texto) {
        await this.enviarCifrado(texto);
      }

      this.lastMessage = Date.now();
    } catch (error) {
      console.error('Error al enviar el mensaje', error);
      this.utilities.showToast(this.mensajeDeError(error, 'No se ha podido enviar el mensaje'));
    } finally {
      this.enviandoMensaje = false;
    }
  }


  /*
   * =========================================================
   * MARCAR CHAT COMO VISTO
   * =========================================================
   */

  private markChatAsSeen(): void {

    console.log(
      this.idChat
    );


    this.apiService
      .addEntity(
        `marcar-visto/${this.idChat}`,
        {}
      )
      .subscribe(
        response => {

          console.log(
            'Chat marcado como visto:',
            response
          );


          this.updateVistoStatusForMessages();

        },

        error => {

          console.error(
            'Error al marcar el chat como visto',
            error
          );

        }

      );

  }


  /*
   * =========================================================
   * ACTUALIZAR ESTADO VISTO
   * =========================================================
   */

  // Doble tick azul en mis mensajes que la otra persona ya ha leído
  // (antes solo se veía al salir y volver a entrar en el chat).
  private updateVistoStatusForMessages(): void {
    this.apiService.getEntity(`obtener-visto/${this.idChat}`).subscribe(
      (response: any) => {
        const ultimoVisto = Number(response?.ultimo_visto_id) || 0;
        const ultimoEntregado = Math.max(ultimoVisto, Number(response?.ultimo_entregado_id) || 0);
        if (!ultimoEntregado) {
          return;
        }
        let cambios = false;
        for (const m of this.messages) {
          const id = Number(m.id);
          if (!Number.isFinite(id) || Number(m.user_id) !== Number(this.currentUserId)) {
            continue;
          }
          if (id <= ultimoEntregado && !Number(m.entregado)) {
            m.entregado = 1 as any;
            cambios = true;
          }
          if (id <= ultimoVisto && !Number(m.visto)) {
            m.visto = 1 as any;
            cambios = true;
          }
        }
        if (cambios) {
          this.guardarSnapshot();
        }
      },
      () => { /* se reintenta en el siguiente ciclo */ }
    );
  }


  /*
   * =========================================================
   * OPCIONES DEL CHAT
   * =========================================================
   */

  navigateToOpcionesChat(
    usuario
  ) {

    console.log(usuario);

    console.log(
      this.idChat
    );


    this.navCtrl.navigateForward(
      '/opciones-chat',
      {
        state: {

          chat_id:
            usuario.usuarioCorrespondiente
              ? usuario.usuarioCorrespondiente.id
              : this.idChat,

          usuario,

          destinatario_id: this.e2eeDestinatarioId

        }

      }

    );

  }


  /*
   * =========================================================
   * EDITAR CONTACTO
   * =========================================================
   */

  // Al tocar el nombre en la cabecera se abre la ficha del contacto.
  navigateToVerContacto(usuario) {
    if (!usuario?.usuarioCorrespondiente) {
      return;
    }

    this.navCtrl.navigateForward('/contacto2', {
      state: {
        chat_id: usuario.usuarioCorrespondiente.id,
        // El otro participante (usuario_id_1 a veces es uno mismo).
        idUsuario: this.e2eeDestinatarioId || usuario.usuarioCorrespondiente.usuario_id_1,
        destinatario_id: this.e2eeDestinatarioId,
        usuario
      }
    });
  }

  navigateToEditarContacto(
    usuario
  ) {

    console.log(usuario);


    this.navCtrl.navigateForward(
      '/editar-contacto2',
      {
        state: {

          chat_id:
            usuario.usuarioCorrespondiente.id,

          usuario

        }

      }

    );

  }


  /*
   * =========================================================
   * GRABAR AUDIO
   * =========================================================
   */

  async recordAudio() {

    this.placeholder =
      'Grabando audio ...';


    this.isRecording =
      true;


    this.recordingSeconds =
      0;


    this.recordingTimer =
      setInterval(() => {

        this.recordingSeconds++;

      }, 1000);


    console.log(
      'RUTA AUDIO ANDROID:',
      this.file.dataDirectory +
      'file.ogg'
    );


    if (
      this.utilities.getPlatform() ===
      'ios'
    ) {

      await this.file.createFile(
        this.file.tempDirectory,
        'file.m4a',
        true
      );


      this.audio =
        this.media.create(
          this.file.tempDirectory
            .replace(
              /^file:\/\//,
              ''
            ) +
          'file.m4a'
        );


      this.audio.startRecord();

    } else {

      this.audio =
        this.media.create(
          this.file.dataDirectory +
          'file.ogg'
        );


      this.audio.startRecord();

    }


    if (this.audio) {

      this.audio.onSuccess
        .subscribe(
          async () => {

            console.log(
              'audio success'
            );


            await this.utilities
              .showLoading();


            try {

              const responseFileTransfer =
                await this.sendAudio();


              await this.utilities
                .dismissLoading();


              const data =
                JSON.parse(
                  responseFileTransfer.response
                );


              this.messages.push(
                data
              );


              // Una sola vez (antes era un intervalo que nunca se paraba).
              setTimeout(() => {

                this.scrollToBottom();

              }, 200);

            } catch (err) {

              console.log(
                'err'
              );

              console.log(
                err
              );


              await this.utilities
                .dismissLoading();


              this.utilities.showToast(
                'Error al enviar audio'
              );

            }

          }
        );


      this.audio.onError
        .subscribe(
          error => {

            console.log(
              'audio error',
              error
            );

          }
        );

    }

  }


  /*
   * =========================================================
   * ENVIAR AUDIO
   * =========================================================
   */

  async sendAudio(): Promise<FileUploadResult> {

    return new Promise(
      async (
        resolve,
        reject
      ) => {

        const fileTransfer:
          FileTransferObject =
          this.transfer.create();


        const options:
          FileUploadOptions = {

          fileKey:
            'audio',

          fileName:
            'audio',

          chunkedMode:
            false,

          mimeType:
            'multipart/form-data',

          httpMethod:
            'POST',

          params: {

            chat_id:
              this.idChat

          },

          headers: {

            'Accept':
              'application/json',

            'Authorization':
              `Bearer ${this.apiService.token}`

          }

        };


        let audioPath =
          this.file.dataDirectory +
          'file.ogg';


        if (
          this.utilities.getPlatform() ===
          'ios'
        ) {

          audioPath =
            this.file.tempDirectory
              .replace(
                /^file:\/\//,
                ''
              ) +
            'file.m4a';

        }


        console.log(
          'Token de autorizaciÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¿ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â½n:',
          this.apiService.token
        );


        console.log(
          audioPath
        );


        try {

          const data =
            await fileTransfer.upload(
              audioPath,
              environment.apiUrl +
              'mandar-audio',
              options
            );


          console.log(
            data
          );


          resolve(
            data
          );

        } catch (err) {

          console.log(
            'catch, err = '
          );


          console.log(
            err
          );


          this.utilities
            .dismissLoading();


          reject({
            type: 'error',
            message: err
          });

        }

      }
    );

  }


  /*
   * =========================================================
   * PARAR GRABACIÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¿ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â½N
   * =========================================================
   */

  stopRecordAudio() {

    clearInterval(
      this.recordingTimer
    );


    this.recordingTimer =
      null;


    this.placeholder =
      'Escribe un mensaje...';


    console.log(
      'DETENIENDO GRABACION'
    );


    console.log(
      'AUDIO OBJECT:',
      this.audio
    );


    if (this.audio) {

      this.audio.stopRecord();

    }


    this.isRecording =
      false;

  }


  /*
   * =========================================================
   * DETENER RECARGA
   * =========================================================
   */

  stopMessagesReloading() {

    console.log(
      'stopMessagesReloading()'
    );


    if (this.interval) {

      clearInterval(
        this.interval
      );

    }

  }


  /*
   * =========================================================
   * REANUDAR RECARGA
   * =========================================================
   */

  resumeMessagesReloading() {

    console.log(
      'resumeMessagesReloading()'
    );


    this.getMensajes();

  }


  /*
   * =========================================================
   * SCROLL AL FINAL
   * =========================================================
   */

  scrollToBottomToFocus() {

    setTimeout(() => {

      const chatWrapper =
        document.getElementById(
          'chat-wrapper'
        );


      if (chatWrapper) {

        chatWrapper.scrollTop =
          chatWrapper.scrollHeight;

      }

    }, 100);

  }


  scrollToBottom() {
    this.pegadoAbajo = true;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const chatWrapper = document.getElementById('chat-wrapper');
        if (chatWrapper) {
          chatWrapper.scrollTop = chatWrapper.scrollHeight;
        }
      });
    });
  }

}

















































