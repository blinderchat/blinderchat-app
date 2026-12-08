import { Component, OnInit } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Platform } from '@ionic/angular';
import { User } from 'src/app/models/User';
import { ApiService } from 'src/app/services/api.service';
import { AuthenticationService } from 'src/app/services/authentication.service';
import { CuentaBloqueadaService } from 'src/app/services/cuenta-bloqueada.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { codeErrors } from 'src/app/utils/utils';
import { guardarTerminosAceptados, terminosAceptados } from 'src/app/utils/terminos';

// Inicio de sesión: solo usuario y contraseña (sin Google ni Facebook).
@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
})
export class LoginPage implements OnInit {

  public form: FormGroup;
  public verPass = false;
  // Términos de uso: se piden antes de entrar si no se aceptaron ya en este dispositivo.
  public readonly yaAceptados = terminosAceptados();
  public aceptaTerminos = this.yaAceptados;

  constructor(
    private apiService: ApiService,
    private utilitiesService: UtilitiesService,
    private auth: AuthenticationService,
    private bloqueoAviso: CuentaBloqueadaService,
    public platform: Platform
  ) { }

  ngOnInit() {
    this.form = new FormGroup({
      nombre_usuario: new FormControl('', {
        validators: [Validators.required]
      }),
      password: new FormControl('', {
        validators: [Validators.required, Validators.minLength(8)]
      }),
    });
  }

  public submitForm() {
    if (this.form.invalid || !this.aceptaTerminos) {
      return;
    }
    guardarTerminosAceptados();
    this.utilitiesService.showLoading('Entrando...');

    this.apiService.login(this.form.value).subscribe(
      (user: User) => {
        this.apiService.setTokenToHeaders(user.api_token);

        // El registro del dispositivo E2EE se gestiona en app.component.ts.
        this.auth.login(user.api_token);

        this.utilitiesService.dismissLoading();
      },
      (error) => {
        this.utilitiesService.dismissLoading();
        if (error?.status === 403 && error?.error?.error === 'bloqueado') {
          this.bloqueoAviso.mostrar(error.error, false);
          return;
        }
        this.utilitiesService.showToast(codeErrors(error));
      }
    );
  }
}
