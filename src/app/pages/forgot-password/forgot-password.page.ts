import { Component } from '@angular/core';
import { NavController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

// Recuperar la cuenta sin email: usuario + las 3 palabras secretas + nueva contraseña.
@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.page.html',
  styleUrls: ['./forgot-password.page.scss'],
})
export class ForgotPasswordPage {

  public usuario = '';
  public palabras: string[] = ['', '', ''];
  public pass = '';
  public pass2 = '';
  public verPass = false;
  public enviando = false;

  constructor(
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private navCtrl: NavController,
    private translate: TranslateService
  ) { }

  public get valido(): boolean {
    return !!this.usuario.trim()
      && this.palabras.every(p => !!p.trim())
      && this.pass.length >= 8
      && this.pass === this.pass2;
  }

  public recuperar(): void {
    if (!this.valido || this.enviando) {
      return;
    }

    this.enviando = true;
    this.apiService.recuperarCuenta({
      nombre_usuario: this.usuario.trim(),
      palabras: this.palabras.map(p => p.trim()),
      password: this.pass,
      password_confirmation: this.pass2,
    }).subscribe(
      () => {
        this.enviando = false;
        this.utilities.showToast(this.translate.instant('rc-ok'));
        this.navCtrl.navigateRoot('/login');
      },
      (error) => {
        this.enviando = false;
        const codigo = error?.error?.error;
        if (error?.status === 429 || codigo === 'bloqueado') {
          this.utilities.showToast(this.translate.instant('rc-bloqueado'));
        } else if (codigo === 'incorrecto') {
          const quedan = error?.error?.intentos_restantes;
          this.utilities.showToast(this.translate.instant('rc-incorrecto', { n: quedan ?? '' }));
        } else if (error?.status === 422) {
          this.utilities.showToast(this.translate.instant('rg-ayuda-pass'));
        } else {
          this.utilities.showToast(this.translate.instant('nt-error-conexion'));
        }
      }
    );
  }
}
