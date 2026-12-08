import { Component, OnInit } from '@angular/core';
import { NavController } from '@ionic/angular';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-contacto',
  templateUrl: './contacto.page.html',
  styleUrls: ['./contacto.page.scss'],
})
export class ContactoPage implements OnInit {
  usuario: any;
  contacto: any;

  constructor(
    private navCtrl: NavController,
    private apiService: ApiService,
    public utilities: UtilitiesService
  ) { }

  public ngOnInit(): void {
    this.contacto = history.state.contacto;
    console.log(this.contacto.nombre);
  }

  abrirChat() {
    const usuarioId = this.contacto.id_usuario_editado;

    this.apiService.addEntity('crear-nuevo-chat', {
      usuario_id: usuarioId
    }).subscribe(
      (response: any) => {
        console.log('Chat creado/recuperado:', response);

        this.navCtrl.navigateForward('/detalle-chat', {
          state: {
            chat_id: response.chat_id,
            usuario: this.contacto
          }
        });
      },
      (error: any) => {
        console.error('Error al crear/recuperar el chat:', error);
      }
    );
  }

  navigateToEditarContacto() {
    this.navCtrl.navigateForward('/editar-contacto', {
      state: {
        contacto: this.contacto
      }
    });
  }
}
