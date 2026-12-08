import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges } from '@angular/core';
import { ApiService } from 'src/app/services/api.service';
import { E2eeNativeService } from 'src/app/services/e2ee-native.service';
import { ImagenCifrada, Mensaje, NotaVoz, VideoCifrado } from 'src/app/models/Mensaje';
import { NavController } from '@ionic/angular';
import { FiltroOfensivoService } from 'src/app/services/filtro-ofensivo.service';

@Component({
  selector: 'app-chat-item',
  templateUrl: './app-chat-item.component.html',
  styleUrls: ['./app-chat-item.component.scss'],
})
export class AppChatItemComponent implements OnInit, OnChanges, OnDestroy {
  @Input() messages: Mensaje[] = [];
  @Input() text: string;
  @Input() date: string;
  @Input() image: string;
  @Input() icon: string;
  @Input() visto: number;
  @Input() entregado: number;
  // Foto o vídeo que se está enviando: porcentaje (0-100) encima; null si no.
  @Input() enviando: number | null = null;
  @Input() audio: string;
  @Input() notaVoz: NotaVoz;
  @Input() mensajeId: number;
  @Input() imagenCifrada: ImagenCifrada;
  @Input() videoCifrado: VideoCifrado;
  // En los grupos, nombre de quien envía el mensaje.
  @Input() remitente: string;
  @Output() playAudio = new EventEmitter<void>();
  // Mantener pulsado el mensaje (menú: eliminar para todos).
  @Output() mantener = new EventEmitter<void>();
  private temporizadorPulsar: any = null;
  private inicioPulsar: { x: number; y: number } | null = null;
  // Al soltar tras mantener pulsado no se abre la foto o el vídeo.
  private ultimoMantener = 0;
  private get acabaDeMantener(): boolean {
    return Date.now() - this.ultimoMantener < 900;
  }

  public empezarPulsar(evento: PointerEvent): void {
    this.cancelarPulsar();
    this.inicioPulsar = { x: evento.clientX, y: evento.clientY };
    this.temporizadorPulsar = setTimeout(() => {
      this.temporizadorPulsar = null;
      if (navigator.vibrate) {
        navigator.vibrate(20);
      }
      this.ultimoMantener = Date.now();
      this.mantener.emit();
    }, 550);
  }

  public moverPulsar(evento: PointerEvent): void {
    if (this.inicioPulsar && (Math.abs(evento.clientX - this.inicioPulsar.x) > 10 || Math.abs(evento.clientY - this.inicioPulsar.y) > 10)) {
      this.cancelarPulsar();
    }
  }

  public cancelarPulsar(): void {
    if (this.temporizadorPulsar) {
      clearTimeout(this.temporizadorPulsar);
      this.temporizadorPulsar = null;
    }
    this.inicioPulsar = null;
  }
  @Output() audioEnded = new EventEmitter<void>();
  currentUserId: any;
  imageBlurred = true;

  /*
   * NOTA DE VOZ CIFRADA
   */

  // Solo suena una nota de voz a la vez en todo el chat.
  private static sonando: AppChatItemComponent | null = null;

  private reproductor: HTMLAudioElement | null = null;
  public reproduciendo = false;
  public cargandoAudio = false;
  public errorAudio = false;
  public progreso = 0;
  public segundoActual = 0;

  constructor(private apiService: ApiService,
    private navCtrl: NavController,
    private e2eeNative: E2eeNativeService,
    private filtro: FiltroOfensivoService,
  ) { }

  // Texto que se enseña: en iOS, con las palabras ofensivas tapadas (si el filtro está activo).
  private textoOrigen: string;
  private textoFiltrado: string;
  get textoVisible(): string {
    if (this.text !== this.textoOrigen) {
      this.textoOrigen = this.text;
      this.textoFiltrado = this.filtro.filtrar(this.text);
    }
    return this.textoFiltrado;
  }

  ngOnInit() {
    //console.log('Imagen:', this.image);
  }

  /*
   * FOTO CIFRADA: se descarga cifrada y se descifra en el dispositivo.
   */
  public urlImagenCifrada: string | null = null;
  public cargandoImagen = false;
  public errorImagen = false;

  ngOnChanges(cambios: SimpleChanges) {
    if (cambios['imagenCifrada'] && this.imagenCifrada && !this.urlImagenCifrada) {
      this.cargarImagenCifrada();
    }
  }

  /*
   * VÍDEO CIFRADO: se muestra la miniatura; al tocarlo se descarga y se descifra.
   */
  public urlVideo: string | null = null;
  public cargandoVideo = false;
  public errorVideo = false;

  public get proporcionVideo(): string | null {
    const v = this.videoCifrado;
    return v?.an && v?.al ? `${v.an} / ${v.al}` : '16 / 9';
  }

  public get infoVideo(): string {
    const v = this.videoCifrado;
    const s = Math.max(0, Math.floor(v?.d || 0));
    const mb = (v?.s || 0) / (1024 * 1024);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · ${mb < 1 ? '<1' : mb.toFixed(1)} MB`;
  }

  // Se descifra en el móvil y se abre en el visor (reproducir, guardar o reenviar).
  public async abrirVideo(): Promise<void> {
    if (this.cargandoVideo || this.acabaDeMantener) {
      return;
    }

    this.cargandoVideo = true;
    this.errorVideo = false;

    try {
      this.urlVideo = this.urlVideo || await this.obtenerAdjunto(this.videoCifrado);
      this.navCtrl.navigateForward('/imagen', {
        state: { imagen: this.urlVideo, tipo: 'video', mime: this.videoCifrado?.m || 'video/mp4', contenido: this.videoCifrado }
      });
    } catch (error) {
      console.error('No se ha podido abrir el vídeo', error);
      this.errorVideo = true;
    } finally {
      this.cargandoVideo = false;
    }
  }

  public get proporcionImagen(): string | null {
    const c = this.imagenCifrada;
    return c?.an && c?.al ? `${c.an} / ${c.al}` : null;
  }

  public async cargarImagenCifrada(): Promise<void> {
    this.cargandoImagen = true;
    this.errorImagen = false;

    try {
      this.urlImagenCifrada = await this.obtenerAdjunto(this.imagenCifrada);
    } catch (error) {
      console.error('No se ha podido abrir la foto', error);
      this.errorImagen = true;
    } finally {
      this.cargandoImagen = false;
    }
  }

  ngOnDestroy() {
    this.reproductor?.pause();
    if (AppChatItemComponent.sonando === this) {
      AppChatItemComponent.sonando = null;
    }
  }

  isMyMessage(message: Mensaje): boolean {
    return message.user_id === this.currentUserId;
  }

  orderMessagesByDate() {
    // Asegúrate de que 'messages' tenga un campo de fecha llamado 'created_at'
    this.messages.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  }

  onplayAudio() {
    this.playAudio.emit();
  }

  onAudioEnded() {
    this.audioEnded.emit(); // Emitir un evento cuando el audio ha terminado
  }

  toggleBlur() {
    this.imageBlurred = !this.imageBlurred;
  }

  navigateToImagen(image, mime?: string) {
    if (this.acabaDeMantener) {
      return;
    }
    this.navCtrl.navigateForward('/imagen', {
      state: {
        imagen: image,
        tipo: 'imagen',
        mime: mime || 'image/jpeg',
        contenido: this.imagenCifrada || null
      }
    });
  }

  public get tiempoNotaVoz(): string {
    const total = this.segundoActual > 0 ? this.segundoActual : (this.notaVoz?.d || 0);
    const s = Math.max(0, Math.floor(total));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  private get duracionNotaVoz(): number {
    const real = this.reproductor?.duration;
    return Number.isFinite(real) && real > 0 ? real : (this.notaVoz?.d || 0);
  }

  public async alternarReproduccion(): Promise<void> {
    if (this.reproduciendo) {
      this.reproductor?.pause();
      return;
    }

    if (!this.reproductor) {
      this.cargandoAudio = true;
      this.errorAudio = false;

      try {
        this.reproductor = this.crearReproductor(await this.obtenerAudio());
      } catch (error) {
        console.error('No se ha podido abrir la nota de voz', error);
        this.errorAudio = true;
        return;
      } finally {
        this.cargandoAudio = false;
      }
    }

    if (AppChatItemComponent.sonando && AppChatItemComponent.sonando !== this) {
      AppChatItemComponent.sonando.reproductor?.pause();
    }
    AppChatItemComponent.sonando = this;

    try {
      await this.reproductor.play();
    } catch (error) {
      console.error('No se ha podido reproducir la nota de voz', error);
      this.errorAudio = true;
    }
  }

  // Tocar la barra salta a ese punto del audio.
  public buscar(evento: MouseEvent): void {
    const barra = evento.currentTarget as HTMLElement;
    const duracion = this.duracionNotaVoz;

    if (!this.reproductor || !barra || duracion <= 0) {
      return;
    }

    const fraccion = Math.min(1, Math.max(0, evento.offsetX / barra.clientWidth));
    this.reproductor.currentTime = fraccion * duracion;
  }

  // Descarga el archivo cifrado y lo descifra en el dispositivo (solo en memoria).
  private obtenerAudio(): Promise<string> {
    return this.obtenerAdjunto(this.notaVoz);
  }

  // Descarga un adjunto cifrado y lo descifra en el dispositivo (solo en memoria).
  private async obtenerAdjunto(contenido: { k: string; iv: string; h: string; m: string }): Promise<string> {
    const id = Number(this.mensajeId);
    const enMemoria = this.e2eeNative.audiosDescifrados.get(id);

    if (enMemoria) {
      return enMemoria;
    }

    const cifrado: ArrayBuffer = await this.apiService.descargarAdjuntoE2ee(id).toPromise();
    const datos = await this.e2eeNative.descifrarAdjunto(cifrado, contenido.k, contenido.iv, contenido.h);
    const url = URL.createObjectURL(new Blob([datos], { type: contenido.m || 'application/octet-stream' }));

    this.e2eeNative.audiosDescifrados.set(id, url);
    return url;
  }

  private crearReproductor(url: string): HTMLAudioElement {
    const reproductor = new Audio(url);
    reproductor.preload = 'auto';

    reproductor.addEventListener('play', () => {
      this.reproduciendo = true;
      this.playAudio.emit();
    });

    reproductor.addEventListener('pause', () => {
      this.reproduciendo = false;
    });

    reproductor.addEventListener('timeupdate', () => {
      const duracion = this.duracionNotaVoz;
      this.segundoActual = reproductor.currentTime;
      this.progreso = duracion > 0 ? Math.min(1, reproductor.currentTime / duracion) : 0;
    });

    reproductor.addEventListener('ended', () => {
      this.reproduciendo = false;
      this.progreso = 0;
      this.segundoActual = 0;
      this.audioEnded.emit();
    });

    reproductor.addEventListener('error', () => {
      this.reproduciendo = false;
      this.errorAudio = true;
    });

    return reproductor;
  }
}
