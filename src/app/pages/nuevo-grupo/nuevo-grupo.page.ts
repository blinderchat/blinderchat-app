import { TranslateService } from '@ngx-translate/core';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { NavController } from '@ionic/angular';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

interface ContactoGrupo {
  id: number;
  nombre: string;
  original: string | null;
}

/*
 * Crear grupo: nombre, descripción opcional y miembros elegidos de entre
 * los contactos. Los mensajes del grupo se cifran para cada miembro.
 */
@Component({
  selector: 'app-nuevo-grupo',
  templateUrl: './nuevo-grupo.page.html',
  styleUrls: ['./nuevo-grupo.page.scss'],
})
export class NuevoGrupoPage implements OnInit {
  public form: FormGroup;
  public contactos: ContactoGrupo[] = [];
  public seleccionados = new Set<number>();
  public busqueda = '';
  public cargando = true;
  public creando = false;

  constructor(
    public apiService: ApiService,
    private formBuilder: FormBuilder,
    public utilities: UtilitiesService,
    private navCtrl: NavController,
    private translate: TranslateService
  ) { }

  ngOnInit() {
    this.form = this.formBuilder.group({
      nombre: ['', [Validators.required, Validators.maxLength(60)]],
      descripcion: ['', Validators.maxLength(255)],
    });

    this.apiService.getEntity('obtener-contactos').subscribe({
      next: (respuesta: any) => {
        this.contactos = (respuesta?.contactos || [])
          .map((c: any) => ({
            id: Number(c.id_usuario_editado),
            nombre: c.nombre || c.nombre_original || this.translate.instant('grupos-contacto'),
            original: c.nombre_original || null
          }))
          .filter((c: ContactoGrupo) => Number.isFinite(c.id))
          .sort((a: ContactoGrupo, b: ContactoGrupo) => a.nombre.localeCompare(b.nombre));
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.utilities.showToast(this.translate.instant('grupos-error-contactos'));
      }
    });
  }

  public get contactosFiltrados(): ContactoGrupo[] {
    const q = this.busqueda.trim().toLowerCase();
    if (!q) {
      return this.contactos;
    }
    return this.contactos.filter(c =>
      c.nombre.toLowerCase().includes(q) || (c.original || '').toLowerCase().includes(q)
    );
  }

  public get elegidos(): ContactoGrupo[] {
    return this.contactos.filter(c => this.seleccionados.has(c.id));
  }

  public alternar(contacto: ContactoGrupo): void {
    if (this.seleccionados.has(contacto.id)) {
      this.seleccionados.delete(contacto.id);
    } else {
      this.seleccionados.add(contacto.id);
    }
  }

  public get puedeCrear(): boolean {
    return this.form?.valid && this.seleccionados.size > 0 && !this.creando;
  }

  public volver(): void {
    this.navCtrl.back();
  }

  public crearGrupo(): void {
    if (!this.puedeCrear) {
      if (this.seleccionados.size === 0) {
        this.utilities.showToast(this.translate.instant('grupos-elige-miembro'));
      }
      return;
    }

    this.creando = true;

    const datos = {
      nombre: String(this.form.value.nombre || '').trim(),
      descripcion: String(this.form.value.descripcion || '').trim(),
      integrantes: Array.from(this.seleccionados)
    };

    this.apiService.addEntity('crear-grupo', datos).subscribe({
      next: (respuesta: any) => {
        this.creando = false;
        this.utilities.showToast(this.translate.instant('grupos-creado'));

        // Directamente al chat del grupo nuevo
        const grupo = { id: respuesta?.grupo_id, nombre: datos.nombre, descripcion: datos.descripcion };
        this.navCtrl.navigateRoot('/grupos').then(() =>
          this.navCtrl.navigateForward('/detalle-chat', { state: { chat_id: grupo.id, grupo } })
        );
      },
      error: (error) => {
        this.creando = false;
        const errores = error?.error?.errors;
        const primero = errores ? (Object.values(errores)[0] as string[])?.[0] : null;
        this.utilities.showToast(primero || this.translate.instant('grupos-error-crear'));
      }
    });
  }
}
