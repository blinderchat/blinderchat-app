import { TranslateService } from '@ngx-translate/core';
import { Component, NgZone, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { NavController } from '@ionic/angular';
import { Chat } from 'src/app/models/Chat';
import { Mensaje } from 'src/app/models/Mensaje';
import { ApiService } from 'src/app/services/api.service';
import { NotificacionesNuevasService } from 'src/app/services/notificaciones-nuevas.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-usuarios-bloqueados',
  templateUrl: './usuarios-bloqueados.page.html',
  styleUrls: ['./usuarios-bloqueados.page.scss'],
})
export class UsuariosBloqueadosPage implements OnInit {
  usuarios: any;
  usuarioId: any;
  constructor(
    private translate: TranslateService,
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private alertCtrl: AlertController,
    private navCtrl: NavController,
    private notificacionesService: NotificacionesNuevasService,
    private ngZone: NgZone,
  ) { }

  ngOnInit() {
    this.obtenerUsuariosBloqueados();
  }

  async obtenerUsuariosBloqueados() {
    //await this.utilities.showLoading();
    this.apiService.getEntity('obtener-usuarios-bloqueados').subscribe(
      (resultados: any) => {
        console.log('Usuarios bloqueados obtenidos:', resultados);
        this.usuarios = resultados;
        //this.utilities.dismissLoading();
      }
    );
  }

  desbloquearUsuario(usuarioId: number) {
    // Mostrar una alerta para confirmar el desbloqueo
    this.alertCtrl.create({
      header: this.translate.instant('desb-titulo'),
      message: this.translate.instant('desb-texto'),
      buttons: [
        {
          text: this.translate.instant('mod-cancelar'),
          role: 'cancel',
          handler: () => {
            console.log('Desbloqueo cancelado');
          }
        },
        {
          text: this.translate.instant('desbloquear'),
          handler: () => {
            // Realizar la solicitud para desbloquear al usuario
            this.apiService.addEntity(`desbloquear-usuario/${usuarioId}`, {}).subscribe(
              (resultados: any) => {
                console.log('Usuario desbloqueado:', resultados);

                // Eliminar el usuario desbloqueado de la lista
                this.usuarios = this.usuarios.filter((usuario: any) => usuario.id !== usuarioId);
                this.navCtrl.navigateForward('/chats');
                // Mostrar un mensaje de éxito
                this.utilities.showToast(this.translate.instant('desb-hecho'));
              },
              (error) => {
                console.error('Error al desbloquear usuario', error);
                this.utilities.showToast(this.translate.instant('mod-error'));
              }
            );
          }
        }
      ]
    }).then(alert => alert.present());
  }
}