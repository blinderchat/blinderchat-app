import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { NavController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

// Cambiar el apodo de un contacto (desde Ver contacto, dentro de un chat).
@Component({
  selector: 'app-editar-contacto2',
  templateUrl: './editar-contacto2.page.html',
  styleUrls: ['./editar-contacto2.page.scss'],
})
export class EditarContacto2Page implements OnInit {
  usuario: any;
  public form: FormGroup;
  public idChat: number;
  public idContacto: any;
  public guardando = false;
  private inicial = '';

  constructor(
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private navCtrl: NavController,
    private formBuilder: FormBuilder,
    private translate: TranslateService
  ) {}

  public get original(): string {
    return this.usuario?.nombre_original || '';
  }

  public get hayCambios(): boolean {
    return String(this.form?.get('name')?.value ?? '').trim() !== this.inicial;
  }

  ngOnInit(): void {
    this.usuario = history.state.usuario || history.state.chat;
    this.idChat = history.state.chat_id;
    this.inicial = String(this.usuario?.contacto || '').trim();

    const chat = this.usuario?.usuarioCorrespondiente;

    this.form = this.formBuilder.group({
      name: [this.usuario?.contacto || ''],
    });

    this.apiService.getEntity('user').subscribe({
      next: (user: any) => {
        if (chat) {
          this.idContacto = chat.usuario_id_1 == user.id ? chat.usuario_id_2 : chat.usuario_id_1;
        }
      },
      error: (error) => console.error('Error al obtener el usuario actual:', error?.status),
    });
  }

  public volver(): void {
    this.navCtrl.back();
  }

  public submitForm(): void {
    if (!this.form || !this.idContacto || this.guardando) {
      if (!this.idContacto) {
        this.utilities.showToast(this.translate.instant('ap-error'));
      }
      return;
    }

    // Vacío = volver al nombre original.
    const nuevoNombre = String(this.form.get('name')?.value ?? '').trim() || this.original;

    this.guardando = true;
    this.apiService.addEntity(`actualizar-nombre-contacto/${this.idContacto}`, { nombre: nuevoNombre }).subscribe({
      next: () => {
        this.guardando = false;
        this.utilities.showToast(this.translate.instant('ap-guardado'));
        this.navCtrl.navigateRoot('/chats');
      },
      error: () => {
        this.guardando = false;
        this.utilities.showToast(this.translate.instant('ap-error'));
      },
    });
  }
}
