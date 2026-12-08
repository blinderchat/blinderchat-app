import { TranslateService } from '@ngx-translate/core';
import { Component, OnInit } from '@angular/core';
import { AuthenticationService } from 'src/app/services/authentication.service';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { NavController, ModalController, AlertController } from '@ionic/angular';
import { ModalReporteChatPage } from '../modal-reporte-chat/modal-reporte-chat.page';
import { E2eeNativeService } from 'src/app/services/e2ee-native.service';

@Component({
  selector: 'app-opciones-grupo',
  templateUrl: './opciones-grupo.page.html',
  styleUrls: ['./opciones-grupo.page.scss'],
})
export class OpcionesGrupoPage implements OnInit {

  grupo: any;
  public idChat: number;
  public esCreador: boolean = false;
  public miembros: Array<{ id: number; name: string; es_creador?: boolean }> = [];
  public miId: number = null;
  public silenciado = false;
  public cambiandoSilencio = false;

  constructor(
    public auth: AuthenticationService,
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private navCtrl: NavController,
    private modalCtrl: ModalController,
    private alertCtrl: AlertController,
    private e2eeNative: E2eeNativeService,
    private translate: TranslateService
  ) {}

  public cambiarSilencio(silenciar: boolean): void {
    if (silenciar === this.silenciado) {
      return;
    }

    this.cambiandoSilencio = true;

    this.apiService.addEntity(`silenciar-grupo/${this.idChat}`, { silenciado: silenciar }).subscribe({
      next: (r: any) => {
        this.silenciado = r?.silenciado === true;
        this.cambiandoSilencio = false;
        this.utilities.showToast(this.silenciado ? this.translate.instant('grupos-silenciado') : this.translate.instant('grupos-activado'));
      },
      error: () => {
        this.cambiandoSilencio = false;
        this.utilities.showToast(this.translate.instant('grupos-error-silenciar'));
      }
    });
  }

  public volver(): void {
    this.navCtrl.back();
  }

  // Al salir o eliminar, lo guardado del grupo en este móvil también se borra.
  private async purgarDatosLocales(): Promise<void> {
    try {
      await this.e2eeNative.purgarChat(this.idChat);
    } catch (error) {
      console.error('No se pudieron borrar los datos locales del grupo', error);
    }
  }

  ngOnInit() {

    this.grupo = history.state.grupo;
    this.idChat = history.state.chat_id;

    this.apiService.getEntity('user').subscribe({
      next: (usuario: any) => (this.miId = Number(usuario?.id)),
      error: () => {}
    });

    console.log('Grupo:', this.grupo);
    console.log('ID del grupo:', this.idChat);

    this.obtenerInformacionGrupo();
  }

  obtenerInformacionGrupo() {

    this.apiService.getEntity(`usuarios-grupo/${this.idChat}`)
      .subscribe(
        (response: any) => {

          console.log('Información del grupo:', response);

          this.esCreador = response?.es_creador === true;
          this.miembros = Array.isArray(response?.miembros) ? response.miembros : [];
          this.silenciado = response?.silenciado === true;

          console.log(
            'ES CREADOR RECIBIDO:',
            response?.es_creador
          );

          console.log(
            '¿Es creador del grupo?',
            this.esCreador
          );

        },
        (error) => {

          console.error(
            'Error al obtener información del grupo:',
            error
          );

          this.esCreador = false;
        }
      );
  }

  navigateToEditarGrupo(grupo: any) {

    if (!this.esCreador) {
      this.utilities.showToast(
        this.translate.instant('grupos-sin-permiso-editar')
      );
      return;
    }

    this.navCtrl.navigateForward('/editar-grupo', {
      state: {
        chat_id: grupo.id,
        grupo: grupo
      }
    });
  }

  async salirDelGrupo() {

    const alert = await this.alertCtrl.create({
      header: this.translate.instant('salir-grupo'),
      message: this.translate.instant('grupos-salir-pregunta'),
      buttons: [
        {
          text: this.translate.instant('grupos-cancelar'),
          role: 'cancel'
        },
        {
          text: this.translate.instant('grupos-salir'),
          role: 'destructive',
          handler: () => {

            this.apiService
              .addEntity(`salir-del-grupo/${this.idChat}`, {})
              .subscribe(
                (response) => {

                  console.log(
                    'Respuesta al salir del grupo:',
                    response
                  );

                  this.utilities.showToast(
                    this.translate.instant('grupos-has-salido')
                  );

                  this.purgarDatosLocales().then(() => this.navCtrl.navigateRoot('/grupos'));

                },
                (error) => {

                  console.error(
                    'Error al salir del grupo:',
                    error
                  );

                  this.utilities.showToast(
                    this.translate.instant('grupos-error-salir')
                  );
                }
              );
          }
        }
      ]
    });

    await alert.present();
  }

  async eliminarGrupo() {

    if (!this.esCreador) {
      this.utilities.showToast(
        this.translate.instant('grupos-sin-permiso-eliminar')
      );
      return;
    }

    const alert = await this.alertCtrl.create({
      header: this.translate.instant('eliminar-grupo'),
      message: this.translate.instant('grupos-eliminar-pregunta'),
      buttons: [
        {
          text: this.translate.instant('grupos-cancelar'),
          role: 'cancel'
        },
        {
          text: this.translate.instant('grupos-eliminar'),
          role: 'destructive',
          handler: () => {

            this.apiService
              .addEntity(`eliminar-grupo/${this.idChat}`, {})
              .subscribe(
                (response) => {

                  console.log(
                    'Grupo eliminado:',
                    response
                  );

                  this.utilities.showToast(
                    this.translate.instant('grupos-eliminado')
                  );

                  this.purgarDatosLocales().then(() => this.navCtrl.navigateRoot('/grupos'));

                },
                (error) => {

                  console.error(
                    'Error al eliminar el grupo:',
                    error
                  );

                  this.utilities.showToast(
                    error?.error?.error || this.translate.instant('grupos-error-eliminar')
                  );
                }
              );
          }
        }
      ]
    });

    await alert.present();
  }

  async showProfileModal() {

    const modal = await this.modalCtrl.create({
      component: ModalReporteChatPage,
      cssClass: 'modal-reporte',
      // Hoja oscura desde abajo, del alto justo de su contenido (ver global.scss).
      componentProps: {
        idChat: this.idChat
      }
    });

    modal.onDidDismiss().then((modalData) => {

      if (modalData.role === 'confirm') {

        console.log(
          'Modal data:',
          modalData.data
        );

      }
    });

    return await modal.present();
  }

}