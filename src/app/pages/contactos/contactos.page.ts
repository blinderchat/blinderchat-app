import { Component, NgZone, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { NavController } from '@ionic/angular';
import { Chat } from 'src/app/models/Chat';
import { Mensaje } from 'src/app/models/Mensaje';
import { ApiService } from 'src/app/services/api.service';
import { NotificacionesNuevasService } from 'src/app/services/notificaciones-nuevas.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-contactos',
  templateUrl: './contactos.page.html',
  styleUrls: ['./contactos.page.scss'],
})
export class ContactosPage implements OnInit {
  usuario:any;
  usuarios: any;
  contactos: any[] = [];
  busqueda = '';
  cargado = false;

  get filtrados(): any[] {
    const q = this.busqueda.trim().toLowerCase();
    if (!q) {
      return this.contactos;
    }
    return this.contactos.filter(c =>
      String(c.nombre || '').toLowerCase().includes(q) ||
      String(c.nombre_original || '').toLowerCase().includes(q));
  }
  constructor(
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private alertCtrl: AlertController,
    private navCtrl: NavController,
    private notificacionesService: NotificacionesNuevasService,
    private ngZone: NgZone,
    private translate: TranslateService,
  ) { }

  ngOnInit() {

    this.obtenerContactos();
  }

  ionViewWillEnter(){
    this.obtenerContactos();
  }

  async obtenerContactos() {
    this.apiService.getEntity('obtener-contactos').subscribe(
      (response: any) => {
        // Actualiza la propiedad contactos con los datos obtenidos
        this.contactos = (response.contactos || [])
          .slice()
          .sort((a: any, b: any) => String(a.nombre || '').localeCompare(String(b.nombre || '')));
        this.cargado = true;
      },
      (error: any) => {
        console.error('Error al obtener los contactos:', error);
        this.cargado = true;
      }
    );
  }
  async confirmarEliminarContacto(idUsuarioEditado: number) {
    // Crear la alerta de confirmación
    const alert = await this.alertCtrl.create({
      header: this.translate.instant('ct-eliminar-titulo'),
      message: this.translate.instant('ct-eliminar-pregunta'),
      buttons: [
        {
          text: this.translate.instant('grupos-cancelar'),
          role: 'cancel',
          handler: () => {
            console.log('Eliminación cancelada');
          }
        },
        {
          text: this.translate.instant('grupos-eliminar'),
          role: 'destructive',
          handler: () => {
            this.eliminarContacto(idUsuarioEditado);
          }
        }
      ]
    });

    // Mostrar la alerta
    await alert.present();
  }

  // Método para eliminar un contacto
  async eliminarContacto(idUsuarioEditado: number) {
    this.apiService.addEntity(`eliminar-contacto?idUsuarioEditado=${idUsuarioEditado}`, {}).subscribe(
      (response: any) => {
        console.log('Contacto eliminado exitosamente:', response);

        // Filtra el contacto eliminado de la lista local de contactos
        this.contactos = this.contactos.filter(contacto => contacto.id_usuario_editado !== idUsuarioEditado);
      },
      (error: any) => {
        console.error('Error al eliminar el contacto:', error);
      }
    );
  }
   navigateToContacto(contacto) {
    this.navCtrl.navigateForward('/contacto', {
      state: {
        contacto: contacto 
      }
    });
  } 
 
}
