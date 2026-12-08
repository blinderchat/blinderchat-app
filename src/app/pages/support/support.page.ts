import { chatActivo } from 'src/app/services/chat-activo';
import { NotificacionesSistemaService } from 'src/app/services/notificaciones-sistema.service';
import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { Mensaje } from 'src/app/models/Mensaje';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

// Chat de soporte con el equipo de Blinder Chat. No va cifrado de extremo a extremo:
// lo atiende el equipo desde el panel de administración.
@Component({
  selector: 'app-support',
  templateUrl: './support.page.html',
  styleUrls: ['./support.page.scss'],
})
export class SupportPage implements OnInit {

  // La lista de mensajes es la que tiene scroll.
  @ViewChild('lista')
  lista: ElementRef<HTMLElement>;

  public messages: Mensaje[] = [];
  public idChat: number | null = null;

  private interval: any;
  private enviando = false;

  constructor(
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private translate: TranslateService,
    private notifSistema: NotificacionesSistemaService
  ) { }

  async ngOnInit() {
    await this.obtenerOCrearChat();
  }

  // Con la app en segundo plano no se refresca: así sí llega la notificación.
  private alCambiarVisibilidad = () => {
    if (document.hidden) {
      this.pararRefresco();
    } else if (this.idChat && this.enPantalla) {
      this.empezarRefresco();
    }
  };

  private enPantalla = false;

  ionViewDidEnter() {
    this.notifSistema.limpiar();
    this.enPantalla = true;
    chatActivo.soporte = true;
    document.addEventListener('visibilitychange', this.alCambiarVisibilidad);
    if (this.idChat) {
      this.empezarRefresco();
    }
  }

  // Sin esto el refresco seguía funcionando (y acumulándose) al salir de la pantalla.
  ionViewWillLeave() {
    this.enPantalla = false;
    chatActivo.soporte = false;
    document.removeEventListener('visibilitychange', this.alCambiarVisibilidad);
    this.pararRefresco();
  }

  private empezarRefresco(): void {
    this.pararRefresco();
    this.cargarMensajes(true);
    this.interval = setInterval(() => this.cargarMensajes(false), 5000);
  }

  private pararRefresco(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  private cargarMensajes(bajar: boolean): void {
    if (!this.idChat) {
      return;
    }

    this.apiService
      // en_pantalla: mientras se ve esta conversación, el servidor no manda notificación.
      .getSubEntity('obtener-mensajes-admin', this.idChat, 'mensajesAgrupados?en_pantalla=' + (document.hidden ? 0 : 1))
      .subscribe(
        (mensajes: Mensaje[]) => {
          const habiaNuevos = (mensajes?.length || 0) !== this.messages.length;
          this.messages = mensajes || [];

          if (bajar || habiaNuevos) {
            setTimeout(() => {
              const el = this.lista?.nativeElement;
              el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
            }, 100);
          }
        },
        error => console.log('Error al cargar los mensajes de soporte:', error)
      );
  }

  public sendMessage(message: Mensaje): void {
    const texto = (message?.texto || '').trim();

    if ((!texto && !message?.imagen) || this.enviando) {
      return;
    }

    if (!this.idChat) {
      this.utilities.showToast(this.translate.instant('soporte-no-disponible'));
      return;
    }

    this.enviando = true;

    const msj: Mensaje = {
      texto,
      imagen: message.imagen,
      chat_id: this.idChat,
      created_at: Date.now(),
      visto: false,
    };

    this.apiService
      .addSubEntity('chats-mensajes-admin', this.idChat, 'mensajes', msj)
      .subscribe(
        () => {
          this.enviando = false;
          this.cargarMensajes(true);
        },
        error => {
          this.enviando = false;
          console.log('Error al enviar el mensaje de soporte:', error);
          this.utilities.showToast(this.translate.instant('soporte-error-enviar'));
        }
      );
  }

  private async obtenerOCrearChat(): Promise<void> {
    await this.utilities.showLoading();

    try {
      const chats: any = await this.apiService.addEntity('obtener-o-crear-chat', {}).toPromise();
      this.idChat = Array.isArray(chats) && chats.length ? Number(chats[0].id) : null;
    } catch (error) {
      console.error('Error al abrir el soporte:', error);
    }

    await this.utilities.dismissLoading();

    if (this.idChat) {
      if (this.enPantalla && !document.hidden) {
        this.empezarRefresco();
      }
    } else {
      this.utilities.showToast(this.translate.instant('soporte-no-disponible'));
    }
  }
}
