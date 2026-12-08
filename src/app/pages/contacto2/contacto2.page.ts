import { Component, NgZone, OnInit, ViewChild } from '@angular/core';
import { Mensaje } from 'src/app/models/Mensaje';
import { ApiService } from 'src/app/services/api.service';
import { NotificacionesNuevasService } from 'src/app/services/notificaciones-nuevas.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { AuthenticationService } from 'src/app/services/authentication.service';
//import { IonContent } from '@ionic/angular';
//import { Console } from 'console';
import { IonInput, AlertController, NavController } from '@ionic/angular';
import { ModalReporteUsuarioPage } from '../modal-reporte-usuario/modal-reporte-usuario.page';
import { ModalController } from '@ionic/angular';
import { ModeracionService } from 'src/app/services/moderacion.service';

@Component({
  selector: 'app-contacto2',
  templateUrl: './contacto2.page.html',
  styleUrls: ['./contacto2.page.scss'],
})
export class Contacto2Page implements OnInit {
  check: any;
  usuario: any;
  usuarioEnvia: any;
  idUsuario: any;
  chat: any;
  public messages: Mensaje[] = [];  // Inicializamos messages como un arreglo vacío
  public lastMessage;
  public idChat: number;
  public isLoading: boolean = true;
  public interval: any;
  constructor(
    private apiService: ApiService,
    private utilities: UtilitiesService,
    public auth: AuthenticationService,
    private ngZone: NgZone,
    private notificacionesService: NotificacionesNuevasService,
    private navCtrl: NavController,
    private modal: ModalController,
    private modalCtrl: ModalController,
    public moderacion: ModeracionService
  ) { }

  volver() {
    this.navCtrl.back();
  }

  ngOnInit() {
    this.usuario = history.state.usuario || history.state.chat;
    this.idChat = history.state.chat_id
    this.usuarioEnvia = history.state.usuario_envia;
    this.idUsuario = Number(history.state.destinatario_id) || history.state.idUsuario
    console.log("Este es el id del usuario que se recoge en opciones-chat: ", this.idUsuario)
    console.log(this.usuarioEnvia);
    console.log(this.usuario);
    console.log('Estoy en la página del contacto con id: ', this.idChat)
  }


  dismissAndLogOut() {
    this.modal.dismiss();
    this.auth.logout();
  }

  dismissModal() {
    const modal = document.querySelector('ion-modal');
    modal?.dismiss();
  }

  async showProfileModal() {
    const modal = await this.modalCtrl.create({
      component: ModalReporteUsuarioPage,  // Componente del modal que has creado
      cssClass: 'modal-reporte',
      // Hoja oscura desde abajo, del alto justo de su contenido (ver global.scss).
      componentProps: {
        idUsuario: this.idUsuario         // Pasamos el idUsuario al modal
      }
    });

    modal.onDidDismiss().then((modalData) => {
      if (modalData.role === 'confirm') {
        // Lógica después de cerrar el modal, si es necesario
        console.log('Modal data:', modalData.data);
      }
    });

    return await modal.present();
  }

  navigateToEditarContacto(usuario) {
    console.log(usuario);
    console.log(this.idChat);
    this.navCtrl.navigateForward('/editar-contacto2', {
      state: {
        //usuario_id_2: usuario.usuarioCorrespondiente.,
        chat_id: usuario.usuarioCorrespondiente ? usuario.usuarioCorrespondiente.id : this.idChat,
        usuario
      }
    });
  }

  bloquearUsuario(idUsuario: number) {
    this.apiService.addEntity(`bloquear-usuario/${idUsuario}`, {}).subscribe({
      next: response => {
        console.log(response.mensaje); // Ejemplo: "Usuario bloqueado exitosamente."
        this.utilities.showToast('Usuario bloqueado exitosamente');
        this.navCtrl.navigateRoot('/chats');
      },
      error: error => {
        console.error(error.error.mensaje); // Ejemplo de error: "El usuario ya está bloqueado."
      }
    });
  }

}
