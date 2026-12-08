import { EntregaService } from 'src/app/services/entrega.service';
import { NotificacionesSistemaService } from 'src/app/services/notificaciones-sistema.service';

import { Component, NgZone, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { AlertController, NavController } from '@ionic/angular';
import { Chat } from 'src/app/models/Chat';
import { Mensaje } from 'src/app/models/Mensaje';
import { ApiService } from 'src/app/services/api.service';
import { NotificacionesNuevasService } from 'src/app/services/notificaciones-nuevas.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-chats',
  templateUrl: './chats.page.html',
  styleUrls: ['./chats.page.scss'],
})
export class ChatsPage implements OnInit {

  usuarios: any;
  solicitudes = [];
  tieneSolicitud: boolean = false;
  mensajesNuevos: any[] = [];
  conteoMensajesNuevos: any;

  public chats: Chat[] = [];
  public isLoading: boolean = true;

  tieneNotificacionGrupo: boolean = false;
  // Respuesta del equipo de soporte sin leer (punto en el icono de opciones).
  soporteSinLeer = 0;

  // Refresco de la lista: una sola petición cada 10 s y solo con esta pantalla
  // a la vista y la app en primer plano (antes eran 4 peticiones cada 5 s siempre).
  private static readonly REFRESCO_MS = 10000;
  private intervalo: any = null;
  private subNotificaciones: Subscription | null = null;
  private alCambiarVisibilidad = () => {
    if (!document.hidden) {
      this.notifSistema.limpiar();
      this.refrescar();
    }
  };

  constructor(
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private alertCtrl: AlertController,
    private navCtrl: NavController,
    private notificacionesService: NotificacionesNuevasService,
    private ngZone: NgZone,
    private notifSistema: NotificacionesSistemaService,
    private entrega: EntregaService,
  ) {
    this.usuarios = [];
  }

  ngOnInit() {
  }

  ionViewWillLeave() {
    if (this.intervalo) {
      clearInterval(this.intervalo);
      this.intervalo = null;
    }
    document.removeEventListener('visibilitychange', this.alCambiarVisibilidad);
    window.removeEventListener('mensaje-nuevo', this.alLlegarMensaje);
    window.removeEventListener('mensajes-leidos', this.alLlegarMensaje);
    this.subNotificaciones?.unsubscribe();
    this.subNotificaciones = null;
  }

  // Ha llegado un aviso de mensaje: la lista se pone al día ya (no a los 10 s).
  private alLlegarMensaje = () => this.refrescar();

  // Lista de chats, solicitudes y avisos de grupos y soporte en una sola petición.
  refrescar() {
    if (document.hidden) {
      return;
    }

    this.apiService.getEntity('estado-chats').subscribe(
      (r: any) => this.ngZone.run(() => {
        this.usuarios = r?.chats || [];
        this.solicitudes = r?.solicitudes || [];
        this.tieneSolicitud = this.solicitudes.length > 0;
        this.tieneNotificacionGrupo = Number(r?.grupos_sin_leer) > 0;
        this.soporteSinLeer = Number(r?.soporte_sin_leer) || 0;
        this.isLoading = false;
      }),
      (error) => {
        console.error('Error al actualizar los chats:', error);
        this.isLoading = false;
      }
    );
  }

  ionViewWillEnter() {
    this.ionViewWillLeave();
    this.intervalo = setInterval(() => this.refrescar(), ChatsPage.REFRESCO_MS);
    this.notifSistema.limpiar();
    document.addEventListener('visibilitychange', this.alCambiarVisibilidad);
    window.addEventListener('mensaje-nuevo', this.alLlegarMensaje);
    // Al volver de un chat, cuando el servidor ya ha quitado sus avisos.
    window.addEventListener('mensajes-leidos', this.alLlegarMensaje);

    this.subNotificaciones = this.notificacionesService.getObservable().subscribe((mensaje) => {
      console.log('NOTIFICACION RECIBIDA:', mensaje);
      console.log('USUARIOS ACTUALES:', this.usuarios);

      this.ngZone.run(() => {
        if (!mensaje || !mensaje.chat_id) {
          return;
        }

        const indiceUsuario = this.usuarios.findIndex(
          (usuario: any) =>
            Number(usuario?.usuarioCorrespondiente?.id) ===
            Number(mensaje.chat_id)
        );

        console.log('INDICE EN USUARIOS:', indiceUsuario);

        if (indiceUsuario !== -1) {
          const usuarioActual = this.usuarios[indiceUsuario];

          console.log('USUARIO ENCONTRADO:', usuarioActual);

          const usuario = {
            ...usuarioActual,
            usuarioCorrespondiente: {
              ...usuarioActual.usuarioCorrespondiente,
              cantidad_mensajes_nuevos:
                Number(
                  usuarioActual?.usuarioCorrespondiente
                    ?.cantidad_mensajes_nuevos || 0
                ) + 1
            },
            descripcion: mensaje.texto
          };

          this.usuarios.splice(indiceUsuario, 1);
          this.usuarios.unshift(usuario);

          console.log('USUARIOS DESPUES DE MOVER:', this.usuarios);
        } else {
          this.refrescar();
        }

        const indiceChat = this.chats.findIndex(
          (chat: Chat) =>
            Number(chat.id) === Number(mensaje.chat_id)
        );

        if (indiceChat !== -1) {
          const chat = {
            ...this.chats[indiceChat],
            mensajes_nuevos:
              Number(this.chats[indiceChat].mensajes_nuevos || 0) + 1,
            descripcion: mensaje.texto
          };

          this.chats.splice(indiceChat, 1);
          this.chats.unshift(chat);
        }
      });
    });

    this.refrescar();
  }

  comprobarSoporte() {
    this.apiService.getEntity('soporte-sin-leer').subscribe(
      (r: any) => this.ngZone.run(() => this.soporteSinLeer = Number(r?.sin_leer) || 0),
      () => this.soporteSinLeer = 0
    );
  }

  comprobarNotificacionesGrupo() {
    this.comprobarSoporte();
    this.apiService.getEntity('contar-notificaciones-grupo').subscribe(
      (cantidad: number) => {
        this.ngZone.run(() => {
          this.tieneNotificacionGrupo = Number(cantidad) > 0;
        });
      },
      (error) => {
        console.log('Error al comprobar notificaciones de grupos:', error);
        this.tieneNotificacionGrupo = false;
      }
    );
  }

  obtenerChats() {
    this.entrega.avisar();
    this.apiService.getEntity('obtener-usuario-y-contacto').subscribe(
      (resultados: any) => {
        console.log('LISTA USUARIOS:', resultados);

        this.usuarios = resultados;

        // Diagnóstico temporal: comprobar si la API devuelve el nombre original.
        console.log(
          'DATOS COMPLETOS DE LOS CONTACTOS:',
          JSON.stringify(resultados, null, 2)
        );
      },
      (error) => {
        console.error('Error al obtener usuarios y contactos:', error);
      }
    );
  }

  navigateToDetalleChat(usuario: any) {
    const chatId = usuario.usuarioCorrespondiente.id;

    this.apiService.addEntity(
      `eliminar-mensajes-nuevos-por-chat/${chatId}`,
      {}
    ).subscribe(
      () => {
        usuario.usuarioCorrespondiente.cantidad_mensajes_nuevos = 0;

        console.log('Mensajes nuevos eliminados correctamente.');

        this.navCtrl.navigateForward('/detalle-chat', {
          state: {
            chat_id: chatId,
            usuario: usuario
          }
        });
      },
      (error) => {
        console.error('Error al eliminar mensajes nuevos:', error);

        this.navCtrl.navigateForward('/detalle-chat', {
          state: {
            chat_id: chatId,
            usuario: usuario
          }
        });
      }
    );
  }

  alertVisibility() {
    const alert = document.getElementById('alert');

    if (!alert) {
      return;
    }

    if (alert.getAttribute('style') === 'display: none;') {
      alert.setAttribute('style', 'display: flex;');
    } else {
      alert.setAttribute('style', 'display: none;');
    }
  }

  obtenerSolicitudes() {
    this.apiService.getEntity('obtener-solicitudes').subscribe(
      (response: any) => {
        console.log(response);

        this.solicitudes = response.solicitudes;

        this.tieneSolicitud = response.solicitudes.length > 0;
      },
      (error: any) => {
        console.error('Error al obtener las solicitudes:', error);
      }
    );
  }

  navigateToSolicitudesChat() {
    this.navCtrl.navigateForward('/solicitud-chat', {
      state: {
        solicitudes: this.solicitudes
      }
    });
  }

  public getChats(): void {
    this.isLoading = true;

    console.log('Esto muestra los chats');

    this.apiService.getSubEntity('chats', 1, 'mensajes').subscribe(
      (mensajes: Mensaje[]) => {
        console.log('Mensajes', mensajes);
      },
      (error) => {
        console.log(error);
      }
    );

    this.apiService.getEntity('chats').subscribe(
      (chats: Chat[]) => {
        this.isLoading = false;

        this.chats = chats.map((x: Chat) => {
          if (x.ultimo_mensaje) {
            x.descripcion = x.ultimo_mensaje.texto;
          } else {
            x.descripcion = 'Sin mensajes aún';
          }

          if (x.ultimo_mensaje) {
            x.ultimo_mensaje = x.ultimo_mensaje.created_at;
          } else {
            x.ultimo_mensaje = Date.now();
          }

          return x;
        });
      },
      (error) => {
        console.log(error);
        this.isLoading = false;
        this.utilities.showToast('No se pueden obtener los chats');
      }
    );
  }

  public async salirseChat(chat: Chat) {
    const alert = await this.alertCtrl.create({
      header: 'Borrar chat',
      message: '¿Quieres borrar el chat ' + chat.nombre + ' ?',
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel',
          handler: () => {}
        },
        {
          text: 'Aceptar',
          handler: () => {
            this.utilities.showLoading('Borrando chat');

            this.apiService.deleteSubEntity(
              'chats',
              chat.id,
              'unirse',
              1
            ).subscribe(
              (res) => {
                console.log(res);
                this.utilities.dismissLoading();
                this.getChats();
              },
              (error) => {
                console.log(error);
                this.utilities.dismissLoading();
                this.utilities.showToast('No se ha podido borrar el chat');
              }
            );
          }
        }
      ]
    });

    await alert.present();
  }
}
