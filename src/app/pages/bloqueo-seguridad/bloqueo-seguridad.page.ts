import { Component, OnInit } from '@angular/core';
import { NavController } from '@ionic/angular';
import { AuthenticationService } from 'src/app/services/authentication.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { ApiService } from 'src/app/services/api.service';
import { E2eeNativeService } from 'src/app/services/e2ee-native.service';

@Component({
  selector: 'app-bloqueo-seguridad',
  templateUrl: './bloqueo-seguridad.page.html',
  styleUrls: ['./bloqueo-seguridad.page.scss'],
})
export class BloqueoSeguridadPage implements OnInit {

  clave = '';

  constructor(
    private auth: AuthenticationService,
    private navCtrl: NavController,
    public utilities: UtilitiesService,
    private apiService: ApiService,
    private e2eeNative: E2eeNativeService
  ) {}

  ngOnInit() {}

  async desbloquear() {

    // Comprobar que sean exactamente 6 dígitos
    if (!/^\d{6}$/.test(this.clave)) {
      alert('Introduce una clave de 6 dígitos.');
      return;
    }

    // ============================================================
    // COMPROBAR PIN DE PÁNICO PRIMERO
    // ============================================================

    const panicActivado = await this.auth.isPanicPinEnabled();

    if (panicActivado) {

      const esPanic = await this.auth.verifyPanicPin(this.clave);

      if (esPanic) {

await this.ejecutarPanic();

        return;
      }
    }

    // ============================================================
    // COMPROBAR PIN NORMAL
    // ============================================================

    const correcta = await this.auth.verifySecurityPin(this.clave);

    if (!correcta) {
      alert('Clave incorrecta.');
      this.clave = '';
      return;
    }

    this.clave = '';

    this.navCtrl.navigateRoot('chats');

    window.dispatchEvent(new Event('seguridad-desbloqueada'));
  }

  // ============================================================
  // EJECUTAR PIN DE PÁNICO
  // ============================================================

  private async ejecutarPanic() {

    try {

      await this.utilities.showLoading();

      // Primero el dispositivo: los mensajes desaparecen aunque no haya conexión.
      try {
        await this.e2eeNative.purgarTodo();
      } catch (error) {
        console.error('No se pudieron borrar los mensajes locales', error);
      }

      this.apiService.eliminarMiCuenta().subscribe(
        async () => {

          await this.utilities.dismissLoading();

          // Limpiar sesión local
          await this.auth.logout();

          // Desactivar y eliminar el PIN de pánico local
          await this.auth.disablePanicPin();

          // Desactivar y eliminar el PIN normal local
          await this.auth.disableSecurityPin();

          this.clave = '';

          this.navCtrl.navigateRoot('/login');
        },

        async (error) => {

          console.error('Error PIN DE PÁNICO:', error?.status);
          console.error('Respuesta servidor:', error?.error);
          console.error('URL:', error?.url);

          await this.utilities.dismissLoading();

          this.clave = '';

          alert(
            'No se ha podido ejecutar el PIN de pánico. ' +
            'La cuenta no ha sido eliminada.'
          );
        }
      );

    } catch (error) {

      console.error('Error preparando PIN de pánico:', error);

      await this.utilities.dismissLoading();

      this.clave = '';

      alert('No se ha podido ejecutar el PIN de pánico.');
    }
  }
}

