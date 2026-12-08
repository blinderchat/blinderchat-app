import { Component } from '@angular/core';
import { registerPlugin } from '@capacitor/core';
import { AlertController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { CamuflajeService } from 'src/app/services/camuflaje.service';
import { AuthenticationService } from 'src/app/services/authentication.service';

interface IconoAppPlugin {
  actual(): Promise<{ icono: string }>;
  cambiar(opciones: { icono: string }): Promise<{ icono: string }>;
}

const IconoApp = registerPlugin<IconoAppPlugin>('IconoApp');

// Icono camuflado: cambia el icono y el nombre de la app en la pantalla de inicio.
@Component({
  selector: 'app-icono-app',
  templateUrl: './icono-app.page.html',
  styleUrls: ['./icono-app.page.scss'],
})
export class IconoAppPage {

  public readonly iconos = ['original', 'calculadora', 'navegador', 'tiempo', 'notas'];
  public actual = 'original';
  public disponible = true;
  public cambiando = false;
  // En iPhone solo cambia el icono (no el nombre) y el sistema avisa del cambio.
  public esIos = false;

  constructor(
    public utilities: UtilitiesService,
    private alertCtrl: AlertController,
    private translate: TranslateService,
    private camuflaje: CamuflajeService,
    private auth: AuthenticationService
  ) { }

  async ionViewWillEnter() {
    const plataforma = this.utilities.getPlatform();
    this.esIos = plataforma === 'ios';
    if (plataforma !== 'android' && plataforma !== 'ios') {
      this.disponible = false;
      return;
    }
    try {
      this.actual = (await IconoApp.actual()).icono || 'original';
    } catch (e) {
      this.disponible = false;
    }
  }

  public async elegir(icono: string): Promise<void> {
    if (icono === this.actual || this.cambiando || !this.disponible) {
      return;
    }

    const alerta = await this.alertCtrl.create({
      header: this.translate.instant('ia-confirmar-titulo', { nombre: this.translate.instant('ia-' + icono) }),
      message: this.translate.instant(this.esIos ? 'ia-confirmar-texto-ios' : 'ia-confirmar-texto'),
      buttons: [
        { text: this.translate.instant('grupos-cancelar'), role: 'cancel' },
        { text: this.translate.instant('ia-cambiar'), role: 'confirm' },
      ],
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    if (role !== 'confirm') {
      return;
    }

    // La calculadora necesita un código para entrar a Blinder Chat.
    if (icono === 'calculadora' && !(await this.pedirCodigo())) {
      return;
    }

    this.cambiando = true;
    try {
      await IconoApp.cambiar({ icono });
      if (icono !== 'calculadora') {
        await this.camuflaje.desactivar();
      }
      this.actual = icono;
      this.utilities.showToast(this.translate.instant(icono === 'calculadora' ? 'ia-calc-activada' : (this.esIos ? 'ia-cambiado-ios' : 'ia-cambiado')));
    } catch (e) {
      if (icono === 'calculadora') {
        await this.camuflaje.desactivar();
      }
      this.utilities.showToast(this.translate.instant('ia-error'));
    }
    this.cambiando = false;
  }

  // Crea (o cambia) el código: 4 a 8 números, escrito dos veces.
  public async pedirCodigo(): Promise<boolean> {
    const t = (k: string) => this.translate.instant(k);
    let guardado = false;

    const alerta = await this.alertCtrl.create({
      header: t('ia-codigo-titulo'),
      message: t('ia-codigo-texto'),
      backdropDismiss: false,
      inputs: [
        { name: 'codigo', type: 'password', placeholder: t('ia-codigo'), attributes: { inputmode: 'numeric', maxlength: 8 } },
        { name: 'repetir', type: 'password', placeholder: t('ia-codigo-repetir'), attributes: { inputmode: 'numeric', maxlength: 8 } },
      ],
      buttons: [
        { text: t('grupos-cancelar'), role: 'cancel' },
        {
          text: t('ia-codigo-guardar'),
          handler: (datos: any) => {
            const codigo = String(datos?.codigo || '').trim();
            if (!/^\d{4,8}$/.test(codigo)) {
              this.utilities.showToast(t('ia-codigo-error'));
              return false;
            }
            if (codigo !== String(datos?.repetir || '').trim()) {
              this.utilities.showToast(t('ia-codigo-no-coincide'));
              return false;
            }
            return this.auth.verifyPanicPin(codigo).then(async esPanico => {
              if (esPanico) {
                this.utilities.showToast(t('ia-codigo-es-panico'));
                return false;
              }
              await this.camuflaje.activar(codigo);
              guardado = true;
              return true;
            });
          },
        },
      ],
    });
    await alerta.present();
    await alerta.onDidDismiss();
    return guardado;
  }

  public async cambiarCodigo(): Promise<void> {
    if (await this.pedirCodigo()) {
      this.utilities.showToast(this.translate.instant('ia-codigo-cambiado'));
    }
  }
}
