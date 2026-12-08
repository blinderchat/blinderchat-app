import { Component } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { ApiService } from 'src/app/services/api.service';
import { ClaveNotasServidor, NotasCriptoService } from 'src/app/services/notas-cripto.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

interface Nota {
  id: number | null;
  titulo: string;
  texto: string;
  actualizada: string;
}

type Modo = 'cargando' | 'crear' | 'desbloquear' | 'lista' | 'editor' | 'cambiar';

// Notas privadas: cifradas en el móvil con una contraseña propia de las notas.
// Se bloquean al salir de la pantalla o al dejar la app en segundo plano.
@Component({
  selector: 'app-notas',
  templateUrl: './notas.page.html',
  styleUrls: ['./notas.page.scss'],
})
export class NotasPage {

  public modo: Modo = 'cargando';
  public ocupado = false;

  // Contraseña (crear / desbloquear / cambiar)
  public pass = '';
  public pass2 = '';
  public passActual = '';
  public verPass = false;

  // Notas
  public notas: Nota[] = [];
  public busqueda = '';
  public editando: Nota | null = null;
  private original = '';

  private datosClave: ClaveNotasServidor | null = null;

  private alCambiarVisibilidad = () => {
    if (document.hidden) {
      this.bloquear();
    }
  };

  constructor(
    private api: ApiService,
    private cripto: NotasCriptoService,
    public utilities: UtilitiesService,
    private alertCtrl: AlertController,
    private translate: TranslateService
  ) { }

  ionViewWillEnter() {
    document.addEventListener('visibilitychange', this.alCambiarVisibilidad);
    this.cargarEstado();
  }

  ionViewWillLeave() {
    document.removeEventListener('visibilitychange', this.alCambiarVisibilidad);
    this.guardarSiCambio();
    this.cripto.bloquear();
    this.notas = [];
    this.limpiarPass();
  }

  private t(clave: string, params?: any): string {
    return this.translate.instant(clave, params);
  }

  private limpiarPass(): void {
    this.pass = '';
    this.pass2 = '';
    this.passActual = '';
    this.verPass = false;
  }

  public get titulo(): string {
    if (this.modo === 'editor') {
      return this.editando?.id ? this.t('nt-editar') : this.t('nt-nueva');
    }
    return this.t('nt-titulo');
  }

  public volver(): void {
    if (this.modo === 'editor') {
      this.cerrarEditor();
    } else if (this.modo === 'cambiar') {
      this.limpiarPass();
      this.modo = 'lista';
    } else {
      history.back();
    }
  }

  private bloquear(): void {
    if (this.modo === 'lista' || this.modo === 'editor' || this.modo === 'cambiar') {
      this.guardarSiCambio();
      this.cripto.bloquear();
      this.notas = [];
      this.editando = null;
      this.limpiarPass();
      this.modo = 'desbloquear';
    }
  }

  // ---------------------------------------------------------------- clave

  private async cargarEstado(): Promise<void> {
    this.modo = 'cargando';
    try {
      const r: any = await this.api.getEntity('notas/estado').toPromise();
      this.datosClave = r?.configurada ? {
        salt: r.salt, iteraciones: r.iteraciones, iv_clave: r.iv_clave, clave_envuelta: r.clave_envuelta,
      } : null;
      this.modo = this.datosClave ? 'desbloquear' : 'crear';
    } catch (e) {
      this.utilities.showToast(this.t('nt-error-conexion'));
      history.back();
    }
  }

  public async crearClave(): Promise<void> {
    if (this.pass.length < 6) {
      this.utilities.showToast(this.t('nt-error-corta'));
      return;
    }
    if (this.pass !== this.pass2) {
      this.utilities.showToast(this.t('nt-error-coinciden'));
      return;
    }

    this.ocupado = true;
    try {
      const datos = await this.cripto.crear(this.pass);
      await this.api.addEntity('notas/clave', datos).toPromise();
      this.datosClave = datos;
      this.limpiarPass();
      this.notas = [];
      this.modo = 'lista';
      this.utilities.showToast(this.t('nt-clave-creada'));
    } catch (e) {
      this.cripto.bloquear();
      this.utilities.showToast(this.t('nt-error-conexion'));
    }
    this.ocupado = false;
  }

  public async desbloquear(): Promise<void> {
    if (!this.pass || !this.datosClave) {
      return;
    }

    this.ocupado = true;
    try {
      await this.cripto.desbloquear(this.pass, this.datosClave);
    } catch (e) {
      this.ocupado = false;
      this.pass = '';
      this.utilities.showToast(this.t('nt-error-clave'));
      return;
    }

    this.limpiarPass();
    await this.cargarNotas();
    this.ocupado = false;
    this.modo = 'lista';
  }

  public async cambiarClave(): Promise<void> {
    if (!this.datosClave) {
      return;
    }
    if (this.pass.length < 6) {
      this.utilities.showToast(this.t('nt-error-corta'));
      return;
    }
    if (this.pass !== this.pass2) {
      this.utilities.showToast(this.t('nt-error-coinciden'));
      return;
    }

    this.ocupado = true;
    try {
      const nuevos = await this.cripto.cambiar(this.passActual, this.pass, this.datosClave);
      await this.api.addEntity('notas/clave', nuevos).toPromise();
      this.datosClave = nuevos;
      this.limpiarPass();
      this.modo = 'lista';
      this.utilities.showToast(this.t('nt-clave-cambiada'));
    } catch (e) {
      this.passActual = '';
      this.utilities.showToast(this.t('nt-error-clave-actual'));
    }
    this.ocupado = false;
  }

  // Clave olvidada: no hay forma de recuperar las notas, solo empezar de cero.
  public async olvidada(): Promise<void> {
    const alerta = await this.alertCtrl.create({
      header: this.t('nt-olvidada-titulo'),
      message: this.t('nt-olvidada-texto'),
      buttons: [
        { text: this.t('grupos-cancelar'), role: 'cancel' },
        { text: this.t('nt-borrar-todo'), role: 'destructive' },
      ],
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    if (role !== 'destructive') {
      return;
    }

    try {
      await this.api.deleteEntity('notas', 'todo' as any).toPromise();
      this.cripto.bloquear();
      this.datosClave = null;
      this.notas = [];
      this.limpiarPass();
      this.modo = 'crear';
      this.utilities.showToast(this.t('nt-todo-borrado'));
    } catch (e) {
      this.utilities.showToast(this.t('nt-error-conexion'));
    }
  }

  // ---------------------------------------------------------------- notas

  private async cargarNotas(): Promise<void> {
    try {
      const filas: any[] = await this.api.getEntity('notas').toPromise();
      const notas: Nota[] = [];
      for (const fila of filas || []) {
        try {
          const claro: any = await this.cripto.descifrar(fila);
          notas.push({ id: fila.id, titulo: claro?.titulo || '', texto: claro?.texto || '', actualizada: fila.updated_at });
        } catch (e) {
          // Una nota dañada no impide ver las demás.
        }
      }
      this.notas = notas;
    } catch (e) {
      this.utilities.showToast(this.t('nt-error-conexion'));
    }
  }

  public get filtradas(): Nota[] {
    const q = this.busqueda.trim().toLowerCase();
    if (!q) {
      return this.notas;
    }
    return this.notas.filter(n => n.titulo.toLowerCase().includes(q) || n.texto.toLowerCase().includes(q));
  }

  public nueva(): void {
    this.abrir({ id: null, titulo: '', texto: '', actualizada: '' });
  }

  public abrir(nota: Nota): void {
    this.editando = { ...nota };
    this.original = JSON.stringify([nota.titulo, nota.texto]);
    this.modo = 'editor';
  }

  private get hayCambios(): boolean {
    return !!this.editando && JSON.stringify([this.editando.titulo, this.editando.texto]) !== this.original;
  }

  public async cerrarEditor(): Promise<void> {
    await this.guardarSiCambio();
    this.editando = null;
    this.modo = 'lista';
  }

  private async guardarSiCambio(): Promise<void> {
    if (this.modo === 'editor' && this.hayCambios) {
      await this.guardar(false);
    }
  }

  public async guardar(cerrar = true): Promise<void> {
    const nota = this.editando;
    if (!nota) {
      return;
    }

    nota.titulo = nota.titulo.trim();
    if (!nota.titulo && !nota.texto.trim()) {
      // Nota vacía: no se guarda.
      if (cerrar) {
        this.editando = null;
        this.modo = 'lista';
      }
      return;
    }

    this.ocupado = true;
    try {
      const cifrada = await this.cripto.cifrar({ titulo: nota.titulo, texto: nota.texto });
      const r: any = nota.id
        ? await this.api.updateEntity('notas', nota.id, cifrada).toPromise()
        : await this.api.addEntity('notas', cifrada).toPromise();

      const guardada: Nota = { id: r.id, titulo: nota.titulo, texto: nota.texto, actualizada: r.updated_at };
      this.notas = [guardada, ...this.notas.filter(n => n.id !== guardada.id)];
      this.original = JSON.stringify([nota.titulo, nota.texto]);
      nota.id = guardada.id;

      if (cerrar) {
        this.editando = null;
        this.modo = 'lista';
        this.utilities.showToast(this.t('nt-guardada'));
      }
    } catch (e) {
      this.utilities.showToast(this.t('nt-error-guardar'));
    }
    this.ocupado = false;
  }

  public async borrar(): Promise<void> {
    const nota = this.editando;
    if (!nota) {
      return;
    }

    if (!nota.id) {
      this.editando = null;
      this.modo = 'lista';
      return;
    }

    const alerta = await this.alertCtrl.create({
      header: this.t('nt-borrar-titulo'),
      message: this.t('nt-borrar-texto'),
      buttons: [
        { text: this.t('grupos-cancelar'), role: 'cancel' },
        { text: this.t('grupos-eliminar'), role: 'destructive' },
      ],
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    if (role !== 'destructive') {
      return;
    }

    try {
      await this.api.deleteEntity('notas', nota.id).toPromise();
      this.notas = this.notas.filter(n => n.id !== nota.id);
      this.editando = null;
      this.modo = 'lista';
      this.utilities.showToast(this.t('nt-borrada'));
    } catch (e) {
      this.utilities.showToast(this.t('nt-error-conexion'));
    }
  }

  public resumen(nota: Nota): string {
    return (nota.texto || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  }
}
