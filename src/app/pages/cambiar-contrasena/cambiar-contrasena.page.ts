import { Component, OnInit } from '@angular/core';
import { ApiService } from 'src/app/services/api.service';
import { User } from 'src/app/models/User';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { AuthenticationService } from 'src/app/services/authentication.service';
import { AlertController, NavController } from '@ionic/angular';
import { codeErrors } from 'src/app/utils/utils';



@Component({
  selector: 'app-cambiar-contrasena',
  templateUrl: './cambiar-contrasena.page.html',
  styleUrls: ['./cambiar-contrasena.page.scss'],
})
export class CambiarContrasenaPage implements OnInit {
  public form: FormGroup;
  public isLoading: boolean = true;
  public user: User

  constructor(

    public apiService: ApiService,
    private formBuilder: FormBuilder,
    public utilities: UtilitiesService,
    private auth: AuthenticationService,
    private navCtrl:NavController,

  ) { }

  async ngOnInit() {
    this.form = this.formBuilder.group({
      password: ['', Validators.required],
      password_confirm: ['', Validators.required],
    });

    this.apiService.getEntity('user').subscribe((user: User) => {
      this.apiService.user = user;
      this.form.patchValue({
        password: this.apiService.user.password
      });
      this.isLoading = false;
    }, error => {
      this.utilities.showToast("Error obteniendo el usuario");
      this.isLoading = false;
    });
  }

  public submitForm(): void {
    this.apiService.updateUser(this.form.value).subscribe((user: User) => {
      this.utilities.showToast('Usuario actualizado correctamente');
      this.apiService.userChanges.next(user);
      this.apiService.user = user;
      this.navCtrl.back();
    }, (error) => {
      this.utilities.showToast(codeErrors(error));
    });
  }

  passwordVisibility() {
		let input = document.getElementById('pass');
		let icon = document.getElementById('eye');

		if (input.getAttribute('type') == 'password') {
			input.setAttribute('type', 'text');
			icon.setAttribute('src', 'assets/icon/eye.svg');
		} else {
			input.setAttribute('type', 'password');
			icon.setAttribute('src', 'assets/icon/eye-close.svg');
		}
	}

  repeatPasswordVisibility() {
		let input = document.getElementById('repeat-pass');
		let icon = document.getElementById('repeat-eye');

		if (input.getAttribute('type') == 'password') {
			input.setAttribute('type', 'text');
			icon.setAttribute('src', 'assets/icon/eye.svg');
		} else {
			input.setAttribute('type', 'password');
			icon.setAttribute('src', 'assets/icon/eye-close.svg');
		}
	}

}
