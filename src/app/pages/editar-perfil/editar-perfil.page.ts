import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators, AbstractControl } from '@angular/forms';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { AuthenticationService } from 'src/app/services/authentication.service';
import { NavController, AlertController } from '@ionic/angular';
import { codeErrors } from 'src/app/utils/utils';
import { User } from 'src/app/models/User';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-editar-perfil',
  templateUrl: './editar-perfil.page.html',
  styleUrls: ['./editar-perfil.page.scss'],
})
export class EditarPerfilPage implements OnInit {
  public form: FormGroup;
  public user: User;
  usuario: any;
  nombreUsuario: any;
  public isLoading: boolean = true;
  public verPass0 = false;
  public verPass = false;
  public verPass2 = false;
  public guardando = false;

  constructor(
    private formBuilder: FormBuilder,
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private auth: AuthenticationService,
    private navCtrl: NavController,
    private alertCtrl: AlertController,
    private translate: TranslateService
  ) { }

  ngOnInit() {
    this.usuario = history.state.usuario;
    this.nombreUsuario = history.state.nombre_usuario;

    this.form = this.formBuilder.group({
      nombre_usuario: [this.user?.nombre_usuario || '', Validators.required],
      // El servidor comprueba la contraseña actual antes de cambiar nada.
      password_actual: ['', Validators.required],
      password: ['', Validators.required],
      confirm_password: ['', Validators.required]
    }, { validators: this.passwordsMatchValidator });
    this.apiService.getEntity('user').subscribe((user: User) => {
      this.user = user;
      console.log(user)
      this.form.patchValue({ nombre_usuario: this.user.nombre_usuario });
      this.isLoading = false;
    }, error => {
      this.utilities.showToast(this.translate.instant('ep-error-usuario'));
      this.isLoading = false;
    });
  }

  passwordsMatchValidator(group: FormGroup): { [key: string]: any } | null {
    const password = group.get('password').value;
    const confirmPassword = group.get('confirm_password').value;

    return password === confirmPassword ? null : { mismatch: true };
  }

  public submitForm(): void {
    if (this.form.invalid || this.guardando) {
      return;
    }
    this.guardando = true;
    this.form.patchValue({ nombre_usuario: String(this.form.value.nombre_usuario || '').trim() });
    this.apiService.updateUser(this.form.value).subscribe((user: User) => {
      this.guardando = false;
      this.utilities.showToast(this.translate.instant('ep-guardado'));
      this.apiService.userChanges.next(user);
      this.apiService.user = user;
      console.log(user);
      this.navCtrl.navigateRoot('chats');
    }, (error) => {
      this.guardando = false;
      this.utilities.showToast(codeErrors(error));
    });
  }
}