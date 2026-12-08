import { Component } from '@angular/core';
import { AlertController, NavController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

// Crear (o cambiar) las 3 palabras secretas para recuperar la cuenta.
@Component({
  selector: 'app-palabras-recuperacion',
  templateUrl: './palabras-recuperacion.page.html',
  styleUrls: ['./palabras-recuperacion.page.scss'],
})
export class PalabrasRecuperacionPage {

  public cargando = true;
  public tiene = false;
  public pass = '';
  public verPass = false;
  public enviando = false;
  public palabras: string[] | null = null;
  public apuntadas = false;

  constructor(
    private api: ApiService,
    public utilities: UtilitiesService,
    private translate: TranslateService,
    private alertCtrl: AlertController,
    private navCtrl: NavController
  ) { }

  ionViewWillEnter() {
    this.palabras = null;
    this.apuntadas = false;
    this.pass = '';
    this.cargando = true;
    this.api.getEntity('palabras-recuperacion').subscribe(
      (r: any) => { this.tiene = !!r?.tiene; this.cargando = false; },
      () => { this.cargando = false; }
    );
  }

  ionViewWillLeave() {
    // Las palabras no se quedan en memoria al salir.
    this.palabras = null;
    this.pass = '';
  }

  public async generar(): Promise<void> {
    if (!this.pass || this.enviando) {
      return;
    }

    if (this.tiene) {
      const alerta = await this.alertCtrl.create({
        header: this.translate.instant('pr-nuevas-titulo'),
        message: this.translate.instant('pr-nuevas-texto'),
        buttons: [
          { text: this.translate.instant('grupos-cancelar'), role: 'cancel' },
          { text: this.translate.instant('pr-generar'), role: 'confirm' },
        ],
      });
      await alerta.present();
      if ((await alerta.onDidDismiss()).role !== 'confirm') {
        return;
      }
    }

    this.enviando = true;
    this.api.addEntity('palabras-recuperacion', { password: this.pass, idioma: this.translate.currentLang || 'es' }).subscribe(
      (r: any) => {
        this.enviando = false;
        this.pass = '';
        this.palabras = r?.palabras || null;
        this.tiene = true;
      },
      (error) => {
        this.enviando = false;
        this.utilities.showToast(this.translate.instant(error?.error?.error === 'password' ? 'nt-error-clave-actual' : 'nt-error-conexion'));
      }
    );
  }

  public async terminar(): Promise<void> {
    const alerta = await this.alertCtrl.create({
      header: this.translate.instant('pr-seguro-titulo'),
      message: this.translate.instant('pr-seguro-texto'),
      buttons: [
        { text: this.translate.instant('pr-ver-otra-vez'), role: 'cancel' },
        { text: this.translate.instant('pr-si-guardadas'), role: 'confirm' },
      ],
    });
    await alerta.present();
    if ((await alerta.onDidDismiss()).role !== 'confirm') {
      return;
    }
    this.palabras = null;
    this.navCtrl.back();
  }
}
