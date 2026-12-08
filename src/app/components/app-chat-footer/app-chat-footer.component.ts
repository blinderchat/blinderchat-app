
import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { Keyboard, KeyboardResize } from '@capacitor/keyboard';

import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output,
  ViewChild
} from '@angular/core';

import { ActionSheetController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { elegirVideoParaEnviar, videoNativoDisponible } from 'src/app/services/galeria.service';

import {
  Camera,
  CameraResultType,
  CameraSource
} from '@capacitor/camera';

import { Mensaje } from 'src/app/models/Mensaje';

import { UtilitiesService } from 'src/app/services/utilities.service';

const Gallery = registerPlugin<{
  abrirGaleria(): Promise<{
    base64String: string;
    mimeType: string;
  }>;
}>('Gallery');

@Component({
  selector: 'app-chat-footer',
  templateUrl: './app-chat-footer.component.html',
  styleUrls: ['./app-chat-footer.component.scss'],
})
export class AppChatFooterComponent implements OnInit, OnDestroy {

  public message: Mensaje;

  @Input() placeholder: string;

  // Solo los chats individuales (cifrados de extremo a extremo) envían notas de voz.
  @Input() permitirNotaVoz = false;

  @Input() enviandoNotaVoz = false;

  @Output() sendText = new EventEmitter<Mensaje>();
  @ViewChild('entrada') entrada?: ElementRef<HTMLInputElement>;

  @Output() enviarNotaVoz = new EventEmitter<{ blob: Blob; duracion: number; mime: string }>();

  // Vídeo elegido o grabado (solo en chats cifrados).
  @Output() enviarVideo = new EventEmitter<Blob>();

  @Output() onFocus = new EventEmitter<void>();

  /*
   * GRABACIÓN DE NOTAS DE VOZ
   */

  // 5 minutos a 32 kbps caben de sobra en el límite de subida del servidor (2 MB).
  public readonly MAX_SEGUNDOS = 300;

  public grabando = false;

  public segundosGrabacion = 0;

  private recorder: MediaRecorder | null = null;

  private stream: MediaStream | null = null;

  private trozos: Blob[] = [];

  private inicioGrabacion = 0;

  private temporizador: any = null;

  private cancelada = false;

  /*
   * VISUAL VIEWPORT
   */

  // iPhone: el teclado se gestiona con los avisos nativos (ver iniciarTecladoIos).
  private readonly esIos = Capacitor.getPlatform() === 'ios';
  private tecladoIos: PluginListenerHandle[] = [];

  private visualViewportResizeHandler: any;

  private visualViewportScrollHandler: any;

  constructor(
    public utilities: UtilitiesService,
    private actionSheetController: ActionSheetController,
    private toastCtrl: ToastController,
    private translate: TranslateService
  ) {}

  /*
   * INIT
   */

  async ngOnInit() {
    this.initMessage();

    document.documentElement.style.setProperty(
      '--chat-footer-padding-bottom',
      '8px'
    );

    this.initKeyboardPosition();
  }

  /*
   * POSICIÓN DEL FOOTER
   */

  initKeyboardPosition(): void {
    if (this.esIos) {
      this.iniciarTecladoIos();
      return;
    }

    if (!window.visualViewport) {
      console.log('VISUAL VIEWPORT NO DISPONIBLE');
      return;
    }

    this.visualViewportResizeHandler = () => {
      this.updateFooterPosition();
    };

    this.visualViewportScrollHandler = () => {
      this.updateFooterPosition();
    };

    window.visualViewport.addEventListener(
      'resize',
      this.visualViewportResizeHandler
    );

    window.visualViewport.addEventListener(
      'scroll',
      this.visualViewportScrollHandler
    );

    // La barra cambia de alto al pintarse por primera vez y al escribir varias
    // líneas: se vuelve a calcular el hueco de abajo de la conversación.
    const barra = document.querySelector('app-chat-footer');
    if (barra && typeof ResizeObserver !== 'undefined') {
      this.observadorBarra = new ResizeObserver(() => this.ajustarHuecoAndroid());
      this.observadorBarra.observe(barra);
    }

    this.updateFooterPosition();
  }

  /*
   * ACTUALIZAR FOOTER
   */

  /*
   * iPhone: la pantalla no se encoge ni se desplaza al abrir el teclado
   * (eso descuadraba cabecera, conversación y barra). La barra se coloca
   * justo encima del teclado con la altura que da iOS y, sin teclado,
   * encima de la raya de inicio del iPhone.
   */
  private async iniciarTecladoIos(): Promise<void> {
    // Colocar ya la barra (antes de esperar a los ajustes del teclado), para
    // que la conversación tenga su alto correcto desde el primer momento.
    this.colocarBarraIos(0);
    try {
      await Keyboard.setResizeMode({ mode: KeyboardResize.None });
      await Keyboard.setScroll({ isDisabled: true });
    } catch (e) {
      console.warn('Teclado iOS', e);
    }

    this.tecladoIos.push(await Keyboard.addListener('keyboardWillShow', info => this.colocarBarraIos(info.keyboardHeight)));
    this.tecladoIos.push(await Keyboard.addListener('keyboardWillHide', () => this.colocarBarraIos(0)));
    this.colocarBarraIos(0);
  }

  /*
   * Android: la conversación llega hasta abajo de la pantalla y deja como hueco
   * final lo que tapan la barra (y el teclado), medido sobre la barra ya pintada.
   * Antes el hueco era fijo (110 px) y el alto de la barra se medía antes de
   * pintarse: el último mensaje quedaba lejos de la barra.
   */
  private observadorBarra: ResizeObserver | null = null;
  // Separación entre la barra y el borde de abajo (o el teclado) en Android.
  private subirBarraAndroid = 20;

  // Se calcula con la posición final de la barra (su alto + la separación), no
  // midiendo dónde está: al entrar al chat la barra aún se estaba colocando y el
  // hueco salía pequeño (el último mensaje quedaba tapado).
  private ajustarHuecoAndroid(): void {
    requestAnimationFrame(() => {
      const footer = document.querySelector('app-chat-footer') as HTMLElement;
      if (!footer || !window.visualViewport) {
        return;
      }
      const caja = document.getElementById('chat-wrapper');
      const estabaAbajo = !caja || caja.scrollHeight - caja.clientHeight - caja.scrollTop < 200;
      const tapado = this.subirBarraAndroid + footer.offsetHeight;
      const raiz = document.documentElement.style;
      raiz.setProperty('--chat-footer-top', `${Math.round(window.visualViewport.height) - tapado}px`);
      raiz.setProperty('--chat-espacio-abajo', `${tapado + 10}px`);
      if (caja && estabaAbajo) {
        requestAnimationFrame(() => caja.scrollTop = caja.scrollHeight);
      }
    });
  }

  private colocarBarraIos(alturaTeclado: number): void {
    const footer = document.querySelector('app-chat-footer') as HTMLElement;
    if (!footer) {
      return;
    }
    const raiz = document.documentElement.style;
    const teclado = Math.max(0, Math.round(alturaTeclado || 0));

    // La barra va pegada abajo (o pegada al teclado) con su propio fondo; sin
    // teclado deja debajo el hueco de la raya de inicio del iPhone.
    footer.style.transform = 'none';
    footer.style.webkitTransform = 'none';
    footer.style.bottom = `${teclado}px`;
    footer.style.paddingBottom = teclado > 0 ? '0px' : 'env(safe-area-inset-bottom, 0px)';
    raiz.setProperty('--chat-keyboard-height', `${teclado}px`);
    raiz.setProperty('--chat-viewport-offset-top', '0px');

    // La conversación llega hasta abajo y deja al final, como hueco, lo que
    // ocupan la barra y el teclado: el último mensaje queda justo encima de la
    // barra, sin depender de medir dónde empieza (eso fallaba en iPhone).
    requestAnimationFrame(() => {
      raiz.setProperty('--chat-espacio-abajo', `${teclado + footer.offsetHeight + 10}px`);
      requestAnimationFrame(() => {
        const caja = document.getElementById('chat-wrapper');
        if (caja) {
          caja.scrollTop = caja.scrollHeight;
        }
      });
    });
  }

  private updateFooterPosition(): void {
    if (!window.visualViewport) {
      return;
    }

    const footer = document.querySelector(
      'app-chat-footer'
    ) as HTMLElement;

    if (!footer) {
      console.log('NO SE ENCONTRÓ app-chat-footer');
      return;
    }

    const windowHeight = window.innerHeight;
    const visualHeight = window.visualViewport.height;

    document.documentElement.style.setProperty(
      '--chat-viewport-height',
      `${Math.round(visualHeight)}px`
    );

    /*
     * ALTURA DEL TECLADO
     */

    let keyboardHeight = windowHeight - visualHeight;

    if (keyboardHeight < 0) {
      keyboardHeight = 0;
    }

    keyboardHeight = Math.round(keyboardHeight);

    /*
     * ESPACIO INFERIOR DEL FOOTER
     */

    const footerPadding = keyboardHeight > 0 ? 0 : 8;

    document.documentElement.style.setProperty(
      '--chat-footer-padding-bottom',
      `${footerPadding}px`
    );

    /*
     * POSICIÓN DEL FOOTER
     *
     * Teclado abierto: 5 px adicionales.
     * Teclado cerrado: 20 px adicionales.
     *
     * Se mueve todo el conjunto de escritura:
     * campo de texto, micrófono, cámara y envío.
     */

    const subirBarra = keyboardHeight > 0 ? 5 : 20;
    this.subirBarraAndroid = subirBarra;

    footer.style.bottom = `${keyboardHeight + subirBarra}px`;

    const footerTop = footer.getBoundingClientRect().top;

    document.documentElement.style.setProperty(
      '--chat-footer-top',
      `${Math.round(footerTop)}px`
    );
    // Se repite ya pintada la barra (con el teclado cambia de sitio).
    this.ajustarHuecoAndroid();

    /*
     * Mantenemos la transformación sin desplazamiento.
     */

    footer.style.transform = 'translate3d(0, 0, 0)';
    footer.style.webkitTransform = 'translate3d(0, 0, 0)';

    /*
     * VARIABLE CSS DE LA ALTURA DEL TECLADO
     */

    document.documentElement.style.setProperty(
      '--chat-keyboard-height',
      `${keyboardHeight}px`
    );

    /*
     * LOGS
     */

    console.log('================================');
    console.log('FOOTER KEYBOARD');
    console.log('WINDOW HEIGHT:', windowHeight);
    console.log('VISUAL HEIGHT:', visualHeight);
    console.log('KEYBOARD HEIGHT:', keyboardHeight);
    console.log('FOOTER BOTTOM:', `${keyboardHeight + subirBarra}px`);
    console.log('FOOTER PADDING:', `${footerPadding}px`);
    console.log('================================');
  }

  /*
   * DESTROY
   */

  ngOnDestroy(): void {
    this.observadorBarra?.disconnect();
    this.observadorBarra = null;
    if (this.esIos) {
      this.tecladoIos.forEach(h => h.remove());
      this.tecladoIos = [];
      // El resto de pantallas (formularios) vuelven al comportamiento normal de iOS.
      Keyboard.setResizeMode({ mode: KeyboardResize.Body }).catch(() => {});
      Keyboard.setScroll({ isDisabled: false }).catch(() => {});
    }

    // Al salir del chat se descarta la grabación en curso y se suelta el micrófono.
    if (this.grabando) {
      this.cancelarGrabacion();
    }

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

    const footer = document.querySelector(
      'app-chat-footer'
    ) as HTMLElement;

    if (footer) {
      footer.style.bottom = '0px';
      footer.style.paddingBottom = '';
      footer.style.transform = 'translate3d(0, 0, 0)';
      footer.style.webkitTransform = 'translate3d(0, 0, 0)';
    }

    document.documentElement.style.setProperty(
      '--chat-footer-padding-bottom',
      '8px'
    );

    document.documentElement.style.setProperty(
      '--chat-keyboard-height',
      '0px'
    );
  }

  /*
   * FOCUS
   */

  handleFocus() {
    this.onFocus.emit();
  }

  onInputFocus() {
    console.log('onInputFocus');
    this.onFocus.emit();
  }

  /*
   * AUDIO
   */

  public get hayTexto(): boolean {
    return !!this.message?.texto && this.message.texto.trim() !== '';
  }

  public get tiempoGrabacion(): string {
    const s = Math.floor(this.segundosGrabacion);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  public async empezarGrabacion(): Promise<void> {
    if (this.grabando || this.enviandoNotaVoz) {
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.utilities.showToast('Este dispositivo no permite grabar notas de voz');
      return;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
    } catch (error) {
      this.utilities.showToast('Permite el acceso al micrófono para enviar notas de voz');
      return;
    }

    const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm']
      .find(tipo => MediaRecorder.isTypeSupported(tipo));

    try {
      this.recorder = new MediaRecorder(this.stream, {
        ...(mime ? { mimeType: mime } : {}),
        audioBitsPerSecond: 32000
      });
    } catch (error) {
      this.liberarMicrofono();
      this.utilities.showToast('No se ha podido iniciar la grabación');
      return;
    }

    this.trozos = [];
    this.cancelada = false;
    this.segundosGrabacion = 0;
    this.inicioGrabacion = Date.now();

    this.recorder.ondataavailable = evento => {
      if (evento.data && evento.data.size > 0) {
        this.trozos.push(evento.data);
      }
    };
    this.recorder.onstop = () => this.finalizarGrabacion();
    this.recorder.start(250);

    this.grabando = true;

    this.temporizador = setInterval(() => {
      this.segundosGrabacion = (Date.now() - this.inicioGrabacion) / 1000;
      if (this.segundosGrabacion >= this.MAX_SEGUNDOS) {
        this.enviarGrabacion();
      }
    }, 200);
  }

  public cancelarGrabacion(): void {
    this.cancelada = true;
    this.detenerGrabacion();
  }

  public enviarGrabacion(): void {
    this.cancelada = false;
    this.detenerGrabacion();
  }

  private detenerGrabacion(): void {
    if (this.temporizador) {
      clearInterval(this.temporizador);
      this.temporizador = null;
    }

    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.stop();
    } else {
      this.finalizarGrabacion();
    }
  }

  private finalizarGrabacion(): void {
    const duracion = Math.round((Date.now() - this.inicioGrabacion) / 1000);
    const mime = this.recorder?.mimeType || 'audio/webm';
    const trozos = this.trozos;

    this.grabando = false;
    this.segundosGrabacion = 0;
    this.recorder = null;
    this.trozos = [];
    this.liberarMicrofono();

    if (this.cancelada) {
      return;
    }

    if (duracion < 1 || trozos.length === 0) {
      this.utilities.showToast('La nota de voz es demasiado corta');
      return;
    }

    this.enviarNotaVoz.emit({
      blob: new Blob(trozos, { type: mime }),
      duracion,
      mime
    });
  }

  private liberarMicrofono(): void {
    this.stream?.getTracks().forEach(pista => pista.stop());
    this.stream = null;
  }

  /*
   * IMAGEN
   */

  /*
   * VÍDEO: selector de archivos del sistema (o la cámara, para grabar).
   */
  private async elegirVideo(grabar: boolean): Promise<void> {
    if (videoNativoDisponible()) {
      let aviso: HTMLIonToastElement | null = null;
      try {
        const video = await elegirVideoParaEnviar(grabar, async porcentaje => {
          const texto = this.translate.instant('vc-preparando') + ' ' + porcentaje + '%';
          if (!aviso) {
            aviso = await this.toastCtrl.create({ message: texto, position: 'top' });
            aviso.present();
          } else {
            aviso.message = texto;
          }
        });
        aviso?.dismiss();
        if (video) {
          this.enviarVideo.emit(video);
        }
        return;
      } catch (error) {
        aviso?.dismiss();
        console.warn('Vídeo nativo no disponible; se usa el selector normal', error);
      }
    }
    this.elegirVideoWeb(grabar);
  }

  private elegirVideoWeb(grabar: boolean): void {
    const selector = document.createElement('input');
    selector.type = 'file';
    selector.accept = 'video/*';
    if (grabar) {
      selector.setAttribute('capture', 'environment');
    }
    selector.onchange = () => {
      const archivo = selector.files && selector.files[0];
      if (archivo) {
        this.enviarVideo.emit(archivo);
      }
    };
    selector.click();
  }

  public async addImage() {
    console.log('addImage SE EJECUTA');

    const actionSheet = await this.actionSheetController.create({
      header: 'Seleccionar imagen',
      buttons: [
        {
          text: 'Cámara',
          icon: 'camera',
          handler: () => {
            this.abrirCamara();
          }
        },
        {
          text: 'Galería',
          icon: 'images',
          handler: () => {
            this.abrirGaleria();
          }
        },
        ...(this.permitirNotaVoz ? [
          {
            text: 'Grabar vídeo',
            icon: 'videocam',
            handler: () => {
              this.elegirVideo(true);
            }
          },
          {
            text: 'Vídeo de la galería',
            icon: 'film',
            handler: () => {
              this.elegirVideo(false);
            }
          }
        ] : []),
        {
          text: 'Cancelar',
          role: 'cancel'
        }
      ]
    });

    await actionSheet.present();
  }

  /*
   * CÁMARA
   */

  public async abrirCamara() {
    console.log('Abriendo cámara');

    try {
      // Solo la cámara: pedir también "photos" falla en Android 13+, donde los
      // permisos de almacenamiento ya no existen (y no hacen falta para la foto).
      const permisos = await Camera.requestPermissions({ permissions: ['camera'] });

      if (permisos.camera === 'denied') {
        this.utilities.showToast('Permite el acceso a la cámara para enviar fotos');
        return;
      }
    } catch (error) {
      console.error('ERROR AL PEDIR PERMISO DE CÁMARA:', error);
    }

    try {
      const image = await Camera.getPhoto({
        source: CameraSource.Camera,
        quality: 70,
        allowEditing: false,
        resultType: CameraResultType.Base64
      });

      console.log('=== FOTO CÁMARA ===');
      console.log('base64 existe:', !!image.base64String);
      console.log('base64 longitud:', image.base64String?.length);

      console.log(
        'tamaño aproximado MB:',
        image.base64String
          ? (
              (image.base64String.length * 3) /
              4 /
              1024 /
              1024
            ).toFixed(2)
          : '0'
      );

      console.log('formato:', image.format);

      this.message.imagen =
        'data:image/jpeg;base64,' + image.base64String;

      console.log('imagen ', this.message.imagen);

      this.onSendText();
    } catch (error) {
      console.error('ERROR AL ABRIR CÁMARA:', error);
    }
  }

  /*
   * GALERÍA
   */

  public async abrirGaleria() {
    console.log('Abriendo galería');

    try {
      const image = await Gallery.abrirGaleria();

      console.log('Imagen seleccionada de galería:', image);
      console.log(
        'TAMAÑO BASE64 GALERIA:',
        image.base64String ? image.base64String.length : 0
      );
      console.log('MIME TYPE GALERIA:', image.mimeType);

      this.message.imagen =
        'data:' + image.mimeType + ';base64,' + image.base64String;

      console.log('imagen ', this.message.imagen);

      this.onSendText();
    } catch (error) {
      console.error('ERROR AL ABRIR GALERÍA:', error);
    }
  }

  /*
   * BORRAR IMAGEN
   */

  public deleteImage(): void {
    console.log('Imagen borrada');

    this.message.imagen = null;
    this.message.urlImagen = null;
  }

  /*
   * ENVIAR MENSAJE
   */

  public onSendText(): void {
    const campo = this.entrada?.nativeElement;
    const teniaFoco = !!campo && document.activeElement === campo;

    this.sendText.emit(this.message);

    this.initMessage();

    // Tras enviar, el teclado sigue abierto para escribir el siguiente mensaje.
    if (teniaFoco) {
      setTimeout(() => campo.focus(), 0);
    }
  }

  /*
   * INICIALIZAR MENSAJE
   */

  public initMessage(): void {
    this.message = {
      texto: "",
      avatar: null,
      imagen: null,
      created_at: Date.now()
    };
  }
}
