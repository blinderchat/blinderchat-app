import { TranslateService } from '@ngx-translate/core';
import { Component, NgZone, OnInit, ViewChild } from '@angular/core';
import { Mensaje } from 'src/app/models/Mensaje';
import { ApiService } from 'src/app/services/api.service';
import { NotificacionesNuevasService } from 'src/app/services/notificaciones-nuevas.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
//import { IonContent } from '@ionic/angular';
//import { Console } from 'console';
import { NavController } from '@ionic/angular';
import { AlertController } from '@ionic/angular';
import { E2eeNativeService } from 'src/app/services/e2ee-native.service';
import { E2eeSesionesService } from 'src/app/services/e2ee-sesiones.service';
import { ModeracionService } from 'src/app/services/moderacion.service';


@Component({
  selector: 'app-opciones-chat',
  templateUrl: './opciones-chat.page.html',
  styleUrls: ['./opciones-chat.page.scss'],
})
export class OpcionesChatPage implements OnInit {
  check: any;
  usuario: any;
  usuarioEnvia: any;
  chat: any;
  public messages: Mensaje[] = [];  // Inicializamos messages como un arreglo vacío
  public lastMessage;
  public idChat: number;
  public isLoading: boolean = true;
  public interval: any;
  constructor(
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private ngZone: NgZone,
    private notificacionesService: NotificacionesNuevasService,
    private navCtrl: NavController,
    private alertCtrl: AlertController,
    private e2eeNative: E2eeNativeService,
    private translate: TranslateService,
    private e2eeSesiones: E2eeSesionesService,
    public moderacion: ModeracionService,
  ) { }

  public destinatarioId: number | null = null;

  // Código de seguridad: se compara con el del contacto para confirmar que nadie intercepta el chat.
  public async verCodigoSeguridad(): Promise<void> {
    if (!this.destinatarioId) {
      return;
    }
    await this.utilities.showLoading();
    let codigo;
    try {
      codigo = await this.e2eeSesiones.codigoSeguridad(this.destinatarioId);
    } catch (error) {
      this.utilities.dismissLoading();
      this.utilities.showToast(this.translate.instant('cs-error'));
      return;
    }
    this.utilities.dismissLoading();

    const filas = [0, 4, 8].map(i => codigo.grupos.slice(i, i + 4).join('&nbsp;&nbsp;')).join('<br>');
    const estado = codigo.estado === 'verificado' ? 'cs-estado-verificado'
      : codigo.estado === 'cambiado' ? 'cs-estado-cambiado' : 'cs-estado-sin';
    const alerta = await this.alertCtrl.create({
      cssClass: 'alerta-codigo-seguridad ' + codigo.estado,
      header: this.translate.instant('cs-titulo'),
      subHeader: this.translate.instant(estado),
      message: `<div class="cs-codigo">${filas}</div><p class="cs-explica">${this.translate.instant('cs-explica')}</p>`,
      buttons: codigo.estado === 'verificado'
        ? [
            { text: this.translate.instant('cs-quitar'), role: 'quitar' },
            { text: this.translate.instant('cs-cerrar'), role: 'cancel' },
          ]
        : [
            { text: this.translate.instant('cs-cerrar'), role: 'cancel' },
            { text: this.translate.instant('cs-marcar'), role: 'marcar' },
          ],
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    if (role === 'marcar' || role === 'quitar') {
      await this.e2eeSesiones.marcarVerificado(this.destinatarioId, codigo.huella, role === 'marcar');
      this.utilities.showToast(this.translate.instant(role === 'marcar' ? 'cs-marcado' : 'cs-quitado'));
    }
  }

  // Lo borrado en el servidor tampoco debe quedar en este dispositivo.
  private async purgarDatosLocales(idChat: number): Promise<void> {
    try {
      await this.e2eeNative.purgarChat(idChat);
    } catch (error) {
      console.error('No se pudieron borrar los datos locales del chat', error);
    }
  }

  ngOnInit() {
    this.usuario = history.state.usuario || history.state.chat;
    this.idChat = history.state.chat_id
    this.usuarioEnvia = history.state.usuario_envia;
    this.destinatarioId = Number(history.state.destinatario_id) || null;
    console.log(this.usuarioEnvia);
    console.log(this.usuario.usuarioCorrespondiente.usuario_id_1);
    console.log('Estoy en el editar perfil del contacto con id: ', this.idChat)
  }

  navigateToVerContacto(usuario) {
    console.log(usuario);
    console.log(this.idChat);
    this.navCtrl.navigateForward('/contacto2', {
      state: {
        chat_id: usuario.usuarioCorrespondiente ? usuario.usuarioCorrespondiente.id : this.idChat,
        // El otro participante (antes se pasaba usuario_id_1, que a veces era uno mismo).
        idUsuario: this.destinatarioId || this.usuario.usuarioCorrespondiente.usuario_id_1,
        destinatario_id: this.destinatarioId,
        usuario
      }
    });
  }

  

  async confirmarBorrarChat(idChat: number) {
    const alert = await this.alertCtrl.create({
      header: 'Confirmar borrado',
      message: '¿Estás seguro de que quieres borrar todos los mensajes de este chat?',
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel',
          handler: () => {
            this.utilities.showToast('Se ha cancelado el borrado de mensajes del chat');
          }
        },
        {
          text: 'Borrar',
          handler: () => {
            this.borrarChat(idChat);
          }
        }
      ]
    });

    await alert.present();
  }

  borrarChat(idChat: number) {
    if (!Number.isFinite(idChat) || idChat <= 0) {
      this.utilities.showToast('El identificador del chat no es válido');
      return;
    }

    this.utilities.showLoading('Borrando mensajes');

    this.apiService.addEntity(`borrar-chat/${idChat}`, {}).subscribe(
      async () => {
        await this.purgarDatosLocales(idChat);
        this.utilities.dismissLoading();
        this.utilities.showToast('El servidor ha confirmado el borrado de los mensajes');
        this.navCtrl.navigateForward('/chats');
      },
      error => {
        console.error('Error al borrar los mensajes del chat', error);
        this.utilities.dismissLoading();
        this.utilities.showToast('No se pudieron borrar los mensajes. Inténtalo de nuevo.');
      }
    );
  }

  async confirmarEliminarRegistros(idChat: number) {
    const alert = await this.alertCtrl.create({
      header: this.translate.instant('dc-pregunta'),
      message: this.translate.instant('dc-aviso'),
      cssClass: 'alerta-destruir',
      buttons: [
        {
          text: this.translate.instant('grupos-cancelar'),
          role: 'cancel'
        },
        {
          text: this.translate.instant('dc-boton'),
          role: 'destructive',
          handler: () => {
            this.eliminarRegistros(idChat);
          }
        }
      ]
    });

    await alert.present();
  }

  eliminarRegistros(idChat: number) {
    if (!Number.isFinite(idChat) || idChat <= 0) {
      this.utilities.showToast('El identificador del chat no es válido');
      return;
    }

    this.utilities.showLoading(this.translate.instant('dc-destruyendo'));

    this.apiService.addEntity(`eliminar-registros/${idChat}`, {}).subscribe(
      async () => {
        await this.purgarDatosLocales(idChat);
        this.utilities.dismissLoading();
        this.utilities.showToast(this.translate.instant('dc-hecho'));
        this.navCtrl.navigateForward('/chats');
      },
      error => {
        this.utilities.dismissLoading();
        console.error('Error al eliminar el chat', error);
        this.utilities.showToast(this.translate.instant('dc-error'));
      }
    );
  }
}
