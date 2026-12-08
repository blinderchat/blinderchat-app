import { TranslateService } from '@ngx-translate/core';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { NavController } from '@ionic/angular';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

interface PersonaGrupo {
  id: number;
  nombre: string;
  original: string | null;
}

/*
 * Editar grupo (solo el creador): nombre, descripción y miembros.
 * Se puede añadir o quitar a cualquiera de tus contactos; los miembros
 * actuales aparecen marcados aunque no estén entre tus contactos.
 */
@Component({
  selector: 'app-editar-grupo',
  templateUrl: './editar-grupo.page.html',
  styleUrls: ['./editar-grupo.page.scss'],
})
export class EditarGrupoPage implements OnInit {
  public form: FormGroup;
  public grupo: any;
  public idChat: number;
  public personas: PersonaGrupo[] = [];
  public seleccionados = new Set<number>();
  public busqueda = '';
  public cargando = true;
  public guardando = false;
  private creadorId: number = null;

  constructor(
    public apiService: ApiService,
    private formBuilder: FormBuilder,
    public utilities: UtilitiesService,
    private navCtrl: NavController,
    private translate: TranslateService
  ) { }

  ngOnInit() {
    this.grupo = history.state.grupo || {};
    this.idChat = history.state.chat_id || this.grupo?.id;

    this.form = this.formBuilder.group({
      nombre: [this.grupo?.nombre || '', [Validators.required, Validators.maxLength(60)]],
      descripcion: [this.grupo?.descripcion || '', Validators.maxLength(255)],
    });

    this.cargarDatos();
  }

  private async cargarDatos(): Promise<void> {
    try {
      const [info, contactos]: any[] = await Promise.all([
        this.apiService.getEntity(`obtener-info-grupo/${this.idChat}`).toPromise(),
        this.apiService.getEntity('obtener-contactos').toPromise()
      ]);

      this.creadorId = Number(info?.creador_id);
      this.form.patchValue({ nombre: info?.nombre || '', descripcion: info?.descripcion || '' });

      const mapa = new Map<number, PersonaGrupo>();
      for (const c of contactos?.contactos || []) {
        const id = Number(c.id_usuario_editado);
        mapa.set(id, { id, nombre: c.nombre || c.nombre_original || this.translate.instant('grupos-contacto'), original: c.nombre_original || null });
      }
      for (const m of info?.miembros || []) {
        const id = Number(m.id);
        this.seleccionados.add(id);
        if (!mapa.has(id)) {
          mapa.set(id, { id, nombre: m.name, original: null });
        }
      }

      // El creador siempre sigue en el grupo: no se muestra en la lista.
      mapa.delete(this.creadorId);
      this.seleccionados.delete(this.creadorId);

      this.personas = Array.from(mapa.values()).sort((a, b) => a.nombre.localeCompare(b.nombre));
    } catch (error) {
      this.utilities.showToast(this.translate.instant('grupos-error-datos'));
    } finally {
      this.cargando = false;
    }
  }

  public get personasFiltradas(): PersonaGrupo[] {
    const q = this.busqueda.trim().toLowerCase();
    if (!q) {
      return this.personas;
    }
    return this.personas.filter(p =>
      p.nombre.toLowerCase().includes(q) || (p.original || '').toLowerCase().includes(q)
    );
  }

  public get elegidos(): PersonaGrupo[] {
    return this.personas.filter(p => this.seleccionados.has(p.id));
  }

  public alternar(persona: PersonaGrupo): void {
    if (this.seleccionados.has(persona.id)) {
      this.seleccionados.delete(persona.id);
    } else {
      this.seleccionados.add(persona.id);
    }
  }

  public get puedeGuardar(): boolean {
    return this.form?.valid && !this.guardando && !this.cargando;
  }

  public volver(): void {
    this.navCtrl.back();
  }

  public guardar(): void {
    if (!this.puedeGuardar) {
      return;
    }

    this.guardando = true;

    const datos = {
      nombre: String(this.form.value.nombre || '').trim(),
      descripcion: String(this.form.value.descripcion || '').trim(),
      integrantes: Array.from(this.seleccionados)
    };

    this.apiService.addEntity(`actualizar-grupo/${this.idChat}`, datos).subscribe({
      next: () => {
        this.guardando = false;
        this.utilities.showToast(this.translate.instant('grupos-actualizado'));

        const grupo = { ...this.grupo, id: this.idChat, nombre: datos.nombre, descripcion: datos.descripcion };
        this.navCtrl.navigateRoot('/grupos').then(() =>
          this.navCtrl.navigateForward('/detalle-chat', { state: { chat_id: this.idChat, grupo } })
        );
      },
      error: (error) => {
        this.guardando = false;
        const errores = error?.error?.errors;
        const primero = errores ? (Object.values(errores)[0] as string[])?.[0] : null;
        this.utilities.showToast(primero || error?.error?.error || this.translate.instant('grupos-error-actualizar'));
      }
    });
  }
}
