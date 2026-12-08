import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { NavController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

// Cambiar el apodo de un contacto (desde Contactos).
@Component({
  selector: 'app-editar-contacto',
  templateUrl: './editar-contacto.page.html',
  styleUrls: ['./editar-contacto.page.scss'],
})
export class EditarContactoPage implements OnInit {
  contacto: any;
  public form: FormGroup;
  public guardando = false;
  private inicial = '';

  constructor(
    public apiService: ApiService,
    private formBuilder: FormBuilder,
    public utilities: UtilitiesService,
    private navCtrl: NavController,
    private translate: TranslateService
  ) { }

  public get original(): string {
    return this.contacto?.nombre_original || '';
  }

  public get hayCambios(): boolean {
    return String(this.form?.get('name')?.value ?? '').trim() !== this.inicial;
  }

  public ngOnInit(): void {
    this.contacto = history.state.contacto || {};
    this.inicial = String(this.contacto?.nombre || '').trim();
    this.form = this.formBuilder.group({ name: [this.contacto?.nombre || ''] });
  }

  public volver(): void {
    this.navCtrl.back();
  }

  public submitForm(): void {
    const contactoId = this.contacto?.id_usuario_editado;
    if (!contactoId || this.guardando) {
      return;
    }

    // Vacío = volver al nombre original.
    const nuevoNombre = String(this.form.get('name')?.value ?? '').trim() || this.original;

    this.guardando = true;
    this.apiService.addEntity(`actualizar-nombre-contacto/${contactoId}`, { nombre: nuevoNombre }).subscribe(
      () => {
        this.guardando = false;
        this.utilities.showToast(this.translate.instant('ap-guardado'));
        this.navCtrl.navigateRoot('/contactos');
      },
      () => {
        this.guardando = false;
        this.utilities.showToast(this.translate.instant('ap-error'));
      }
    );
  }
}
