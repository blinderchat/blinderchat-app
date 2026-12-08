import { NotificacionesSistemaService } from 'src/app/services/notificaciones-sistema.service';
import { Component, NgZone, OnInit } from '@angular/core';
import { NavController } from '@ionic/angular';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-grupos',
  templateUrl: './grupos.page.html',
  styleUrls: ['./grupos.page.scss'],
})
export class GruposPage implements OnInit {

  grupos: any[] = [];
  isLoading = true;

  // La lista (y el número rojo de mensajes sin leer) se pone al día sola:
  // al llegar un mensaje, cada 10 s y al volver a la app.
  private static readonly REFRESCO_MS = 5000;
  private intervalo: any = null;
  private alLlegarMensaje = () => this.obtenerGrupos();
  private alLeerMensajes = (evento: any) => {
    const id = Number(evento?.detail);
    this.ngZone.run(() => {
      for (const g of this.grupos) {
        if (Number(g.id) === id) {
          g.mensajes_nuevos = 0;
        }
      }
    });
    this.obtenerGrupos();
  };
  private alCambiarVisibilidad = () => {
    if (!document.hidden) {
      this.obtenerGrupos();
    }
  };

  constructor(
    private apiService: ApiService,
    private navCtrl: NavController,
    public utilities: UtilitiesService,
    private notifSistema: NotificacionesSistemaService,
    private ngZone: NgZone
  ) {}

  ngOnInit() {
  }

  ionViewWillEnter() {
    this.ionViewWillLeave();
    this.notifSistema.limpiar();
    this.obtenerGrupos();
    this.intervalo = setInterval(() => this.obtenerGrupos(), GruposPage.REFRESCO_MS);
    window.addEventListener('mensaje-nuevo', this.alLlegarMensaje);
    window.addEventListener('mensajes-leidos', this.alLeerMensajes);
    document.addEventListener('visibilitychange', this.alCambiarVisibilidad);
  }

  ionViewWillLeave() {
    if (this.intervalo) {
      clearInterval(this.intervalo);
      this.intervalo = null;
    }
    window.removeEventListener('mensaje-nuevo', this.alLlegarMensaje);
    window.removeEventListener('mensajes-leidos', this.alLeerMensajes);
    document.removeEventListener('visibilitychange', this.alCambiarVisibilidad);
  }

  obtenerGrupos() {
    if (document.hidden) {
      return;
    }
    this.isLoading = true;

    this.apiService.getEntity('obtener-nombre-grupo')
      .subscribe(
        (response: any[]) => this.ngZone.run(() => {
          this.grupos = response || [];
          this.isLoading = false;
        }),
        (error) => this.ngZone.run(() => {
          // Un fallo puntual de red no vacía la lista que ya se ve.
          console.log('Error al obtener grupos:', error);
          this.isLoading = false;
        })
      );
  }

  marcarNotificacionesGrupoComoVistas() {

    this.apiService.deleteEntity('eliminar-notificaciones-grupo', 0)
      .subscribe(
        () => {

          console.log(
            'Notificaciones de grupos marcadas como vistas'
          );

        },
        (error) => {

          console.log(
            'Error al marcar notificaciones de grupos:',
            error
          );

        }
      );
  }

  abrirGrupo(grupo: any) {

    // El chat de grupo usa la misma pantalla cifrada que los chats individuales.
    this.navCtrl.navigateForward('/detalle-chat', {
      state: {
        chat_id: grupo.id,
        grupo: grupo
      }
    });

  }

}
