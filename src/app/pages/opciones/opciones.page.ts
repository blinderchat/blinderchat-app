import { Component, OnInit } from '@angular/core';
import { CAMUFLAJE_DISPONIBLE, RUTA_ICONO } from 'src/app/funciones-camuflaje';
import { AuthenticationService } from 'src/app/services/authentication.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { ApiService } from 'src/app/services/api.service';
import { NavController } from '@ionic/angular';
import { UpdateService } from 'src/app/services/update.service';
import { E2eeNativeService } from 'src/app/services/e2ee-native.service';
import { FiltroOfensivoService } from 'src/app/services/filtro-ofensivo.service';

@Component({
  selector: 'app-opciones',
  templateUrl: './opciones.page.html',
  styleUrls: ['./opciones.page.scss'],
})
export class OpcionesPage implements OnInit {

  // Icono de la app (camuflaje): solo en Android
  extrasAndroid = CAMUFLAJE_DISPONIBLE;
  rutaExtra = RUTA_ICONO;


  // Respuestas del equipo de soporte sin leer (se quita al abrir el soporte).
  public soporteSinLeer = 0;

  constructor(
    private e2eeNative: E2eeNativeService,
    public auth: AuthenticationService,
    public utilities: UtilitiesService,
    private apiService: ApiService,
    private navCtrl: NavController,
    private updateService: UpdateService,
    public filtro: FiltroOfensivoService
  ) {}

  // Interruptor del filtro de lenguaje ofensivo (solo iOS).
  cambiarFiltro(evento: any) {
    this.filtro.cambiar(!!evento?.detail?.checked);
  }

  ngOnInit() {
    console.log("Pantalla 'opciones'");
    console.log("Plataforma: ", this.utilities.getPlatform());
  }

  ionViewWillEnter() {
    this.apiService.getEntity('soporte-sin-leer').subscribe(
      (r: any) => this.soporteSinLeer = Number(r?.sin_leer) || 0,
      () => this.soporteSinLeer = 0
    );
  }

  comprobarActualizacion() {

    this.updateService.comprobarActualizacion().subscribe(

      (version: any) => {

        console.log(
          'Información de actualización:',
          version
        );

        if (version.hayActualizacion) {

          const actualizar = confirm(
            'Hay una nueva versión disponible.\n\n' +
            'Versión actual: ' +
            version.versionInstalada +
            '\n' +
            'Nueva versión: ' +
            version.versionName +
            ' (versión ' +
            version.versionCode +
            ')\n\n' +
            '¿Quieres actualizar la aplicación?'
          );

          if (actualizar) {

            // Las actualizaciones se hacen siempre desde Google Play
            // (la política de la tienda no permite instalar APK externos).
            window.open('https://play.google.com/store/apps/details?id=com.blinderchat.chat', '_system');

          }

        } else {

          alert(
            'La aplicación está actualizada.\n\n' +
            'Versión instalada: ' +
            version.versionName +
            ' (versión ' +
            version.versionCode +
            ')'
          );

        }

      },

      (error) => {

        console.error(
          'Error comprobando actualización:',
          error
        );

        alert(
          'No se ha podido comprobar si hay una actualización.'
        );

      }

    );

  }

  async eliminarMiCuenta() {

    const confirmar = confirm(
      '¿Estás seguro de que quieres borrar tu cuenta?\n\n' +
      'Esta acción eliminará tu cuenta y tus datos asociados y no se puede deshacer.'
    );

    if (!confirmar) return;

    try {

      await this.utilities.showLoading();

      this.apiService.eliminarMiCuenta().subscribe(

        async () => {

          await this.utilities.dismissLoading();

          try {
            await this.e2eeNative.purgarTodo();
          } catch (error) {
            console.error('No se pudieron borrar los mensajes locales', error);
          }

          await this.auth.logout();

          alert(
            'Tu cuenta ha sido eliminada correctamente.'
          );

          this.navCtrl.navigateRoot('/login');

        },

        async (error) => {

          console.error(
            'Estado HTTP:',
            error?.status
          );

          console.error(
            'Respuesta servidor:',
            error?.error
          );

          console.error(
            'URL:',
            error?.url
          );

          await this.utilities.dismissLoading();

          alert(
            'No se ha podido eliminar la cuenta. Por favor, inténtalo de nuevo.'
          );

        }

      );

    } catch (error) {

      console.error(
        'Error al preparar la eliminación:',
        error
      );

      await this.utilities.dismissLoading();

      alert(
        'No se ha podido eliminar la cuenta.'
      );

    }

  }

}