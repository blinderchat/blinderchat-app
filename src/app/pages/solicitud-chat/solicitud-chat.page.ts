import { Component, OnInit, AfterViewInit, ElementRef, QueryList, ViewChildren } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { NavController } from '@ionic/angular';
import { ApiService } from 'src/app/services/api.service';
import { NotificacionesNuevasService } from 'src/app/services/notificaciones-nuevas.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-solicitud-chat',
  templateUrl: './solicitud-chat.page.html',
  styleUrls: ['./solicitud-chat.page.scss'],
})
export class SolicitudChatPage implements OnInit, AfterViewInit {
  @ViewChildren('solicitudElements', { read: ElementRef }) solicitudElements: QueryList<ElementRef>;
  solicitudes: any;
  id_solicitud: any;
  usuario_envia:any;
  constructor(
    private apiService: ApiService,
    private utilities: UtilitiesService,
    private alertCtrl: AlertController,
    private navCtrl: NavController,
    private notificacionesService: NotificacionesNuevasService,
  ) { }

  ngOnInit() {

    this.solicitudes = history.state.solicitudes;
    this.id_solicitud = this.solicitudes[0].id_solicitud
    this.usuario_envia = this.solicitudes[0].usuario_envia
    console.log(this.solicitudes);
    console.log(this.id_solicitud);
    console.log(this.usuario_envia);

  }

  ionViewWillEnter(){
    this.solicitudes();
  }


  aceptarSolicitudChat() {
    this.apiService.addEntity(`aceptar-solicitud-chat/${this.id_solicitud}`, {}).subscribe(
      (response) => {
        console.log(response);
        console.log('Solicitud de chat aceptada correctamente:', response);
        this.navigateToDetalleChat(response.chat);
        // ... Puedes realizar acciones adicionales después de aceptar la solicitud
      },
      (error) => {
        console.error('Error al aceptar la solicitud de chat:', error);
      }
    );
  }

  navigateToDetalleChat(chat) {
    console.log(chat);
    this.navCtrl.navigateForward('/detalle-chat', {
      state: {
        chat_id: chat.id,
        usuario_envia: this.usuario_envia,
        chat
      }
    });
  }

  async rechazarSolicitudChat() {
    await this.utilities.showLoading();
    this.apiService.addEntity(`rechazar-solicitud-chat/${this.id_solicitud}`, {}).subscribe(
      (response) => {
        console.log(response);
        console.log('Solicitud de chat rechazada correctamente:', response);
        this.navCtrl.navigateForward('/chats');
        // ... Puedes realizar acciones adicionales después de rechazar la solicitud
        this.utilities.dismissLoading();
      },
      (error) => {
        console.error('Error al rechazar la solicitud de chat:', error);
      }
    );
  }

  ngAfterViewInit() {
    this.addFocusOnClick();
  }

  addFocusOnClick() {
    this.solicitudElements.forEach((solicitud: ElementRef) => {
      solicitud.nativeElement.addEventListener('click', () => {
        solicitud.nativeElement.focus();
      });
    });
  }
}
