import { Component, OnInit } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { AlertController, NavController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { codeErrors, confirmPassword } from 'src/app/utils/utils';
import { guardarTerminosAceptados } from 'src/app/utils/terminos';

// Alta sin email: solo usuario y contraseña. Al terminar se enseñan las
// 3 palabras secretas, la única forma de recuperar la cuenta.
@Component({
  selector: 'app-register',
  templateUrl: './register.page.html',
  styleUrls: ['./register.page.scss'],
})
export class RegisterPage implements OnInit {

  form: FormGroup;
  // Términos de uso (EULA): obligatorio marcarlos para crear la cuenta.
  aceptaTerminos = false;
  public verPass = false;
  public enviando = false;

  public palabras: string[] | null = null;
  public apuntadas = false;

  constructor(
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private navCtrl: NavController,
    private translate: TranslateService,
    private alertCtrl: AlertController
  ) { }

  public ngOnInit(): void {
    this.form = new FormGroup({
      name: new FormControl('', { validators: [Validators.required, Validators.pattern(/^\S{3,40}$/)] }),
      password: new FormControl('', { validators: [Validators.required, Validators.minLength(8)] }),
      password_confirmation: new FormControl('', { validators: [Validators.required, Validators.minLength(8), confirmPassword] }),
    });

    // Si cambia la contraseña, se vuelve a comprobar la repetición.
    this.form.get('password').valueChanges.subscribe(() => this.form.get('password_confirmation').updateValueAndValidity());
  }

  // 0 a 4 según longitud y variedad de caracteres.
  public get fuerza(): number {
    const p: string = this.form?.get('password')?.value || '';
    if (!p) {
      return 0;
    }
    let n = p.length >= 8 ? 1 : 0;
    if (p.length >= 12) { n++; }
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) { n++; }
    if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) { n++; }
    return Math.max(1, Math.min(4, n));
  }

  public submitForm(): void {
    if (!this.form.valid || this.enviando || !this.aceptaTerminos) {
      return;
    }

    this.enviando = true;
    const datos: any = {
      ...this.form.value,
      name: String(this.form.value.name || '').trim(),
      idioma: this.translate.currentLang || 'es',
    };

    this.apiService.register(datos).subscribe((respuesta: any) => {
      this.enviando = false;
      guardarTerminosAceptados();
      if (Array.isArray(respuesta?.palabras) && respuesta.palabras.length) {
        this.palabras = respuesta.palabras;
      } else {
        this.utilities.showToast(this.translate.instant('rg-ok'));
        this.navCtrl.navigateRoot('/login');
      }
    }, (error) => {
      this.enviando = false;
      const errores = error?.error?.errors || {};
      if (errores.name) {
        this.utilities.showToast(this.translate.instant('rg-error-usuario-usado'));
      } else {
        this.utilities.showToast(codeErrors(error));
      }
    });
  }

  // Última advertencia antes de salir: sin las palabras no hay recuperación.
  public async finalizar(): Promise<void> {
    const alerta = await this.alertCtrl.create({
      header: this.translate.instant('pr-seguro-titulo'),
      message: this.translate.instant('pr-seguro-texto'),
      buttons: [
        { text: this.translate.instant('pr-ver-otra-vez'), role: 'cancel' },
        { text: this.translate.instant('pr-si-guardadas'), role: 'confirm' },
      ],
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    if (role !== 'confirm') {
      return;
    }

    this.palabras = null;
    this.utilities.showToast(this.translate.instant('rg-ok'));
    this.navCtrl.navigateRoot('/login');
  }
}
