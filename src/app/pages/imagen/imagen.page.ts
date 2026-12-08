import { Component, OnInit } from '@angular/core';
import { NavController, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { ApiService } from 'src/app/services/api.service';
import { GaleriaService } from 'src/app/services/galeria.service';
import { ReenvioService } from 'src/app/services/reenvio.service';

/*
 * Visor de fotos y vídeos del chat: pantalla completa, zoom (pellizcar o
 * doble toque), guardar en la galería y reenviar a un contacto.
 */
@Component({
  selector: 'app-imagen',
  templateUrl: './imagen.page.html',
  styleUrls: ['./imagen.page.scss'],
})
export class ImagenPage implements OnInit {
  imagen: string;
  tipo: 'imagen' | 'video' = 'imagen';
  mime = 'image/jpeg';
  contenido: any = null;
  enviandoA: number | null = null;

  barrasVisibles = true;
  guardando = false;

  reenviando = false;
  cargandoContactos = false;
  contactos: any[] = [];
  filtro = '';

  // Zoom y desplazamiento de la foto.
  escala = 1;
  x = 0;
  y = 0;
  animar = false;
  private punteros = new Map<number, { x: number; y: number }>();
  private distanciaInicial = 0;
  private escalaInicial = 1;
  private ultimoToque = 0;
  private movido = false;

  constructor(
    private navCtrl: NavController,
    private api: ApiService,
    private galeria: GaleriaService,
    private toast: ToastController,
    private translate: TranslateService,
    private reenvio: ReenvioService
  ) {}

  ngOnInit() {
    const state = history.state || {};
    if (state.imagen) {
      this.imagen = state.imagen;
    }
    this.tipo = state.tipo === 'video' ? 'video' : 'imagen';
    this.mime = state.mime || (this.tipo === 'video' ? 'video/mp4' : 'image/jpeg');
    this.contenido = state.contenido || null;
  }

  get transformacion(): string {
    return `translate(${this.x}px, ${this.y}px) scale(${this.escala})`;
  }

  get contactosFiltrados(): any[] {
    const f = this.filtro.trim().toLowerCase();
    return this.contactos.filter(c => !f || String(c?.contacto || '').toLowerCase().includes(f));
  }

  close() {
    this.navCtrl.back();
  }

  /* ---------------- Guardar ---------------- */

  async guardar() {
    if (this.guardando || !this.imagen) {
      return;
    }
    this.guardando = true;
    try {
      await this.galeria.guardar(this.imagen, this.mime);
      this.aviso(this.translate.instant(this.tipo === 'video' ? 'vi-video-guardado' : 'vi-foto-guardada'));
    } catch (error) {
      console.error('No se pudo guardar en la galería', error);
      this.aviso(this.translate.instant('vi-error-guardar'));
    } finally {
      this.guardando = false;
    }
  }

  /* ---------------- Reenviar ---------------- */

  async abrirReenviar() {
    this.reenviando = true;
    this.filtro = '';
    if (this.contactos.length) {
      return;
    }
    this.cargandoContactos = true;
    try {
      const lista: any = await this.api.getEntity('obtener-usuario-y-contacto').toPromise();
      this.contactos = (Array.isArray(lista) ? lista : [])
        .filter(c => c?.usuarioCorrespondiente?.id && !c?.is_blocked);
    } catch (error) {
      console.error('No se pudieron cargar los contactos', error);
    } finally {
      this.cargandoContactos = false;
    }
  }

  cerrarReenviar() {
    this.reenviando = false;
  }

  // Se cifra de nuevo (con claves nuevas) y se envía sin salir del visor.
  async reenviarA(contacto: any) {
    if (this.enviandoA !== null) {
      return;
    }
    this.enviandoA = Number(contacto?.usuarioCorrespondiente?.id);
    try {
      await this.reenvio.reenviar(contacto, this.imagen, this.contenido, this.tipo, this.mime);
      this.reenviando = false;
      this.aviso(this.translate.instant('vi-reenviado', { nombre: contacto?.contacto || '' }));
    } catch (error) {
      console.error('No se pudo reenviar', error);
      this.aviso(this.translate.instant('vi-error-reenviar'));
    } finally {
      this.enviandoA = null;
    }
  }

  /* ---------------- Zoom ---------------- */

  tocarInicio(e: PointerEvent) {
    if (this.tipo !== 'imagen') {
      return;
    }
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.movido = false;
    this.animar = false;
    if (this.punteros.size === 2) {
      this.distanciaInicial = this.distancia();
      this.escalaInicial = this.escala;
    }
  }

  tocarMover(e: PointerEvent) {
    const previo = this.punteros.get(e.pointerId);
    if (!previo) {
      return;
    }
    const actual = { x: e.clientX, y: e.clientY };
    if (Math.abs(actual.x - previo.x) + Math.abs(actual.y - previo.y) > 3) {
      this.movido = true;
    }
    this.punteros.set(e.pointerId, actual);

    if (this.punteros.size === 2 && this.distanciaInicial > 0) {
      this.escala = Math.min(5, Math.max(1, this.escalaInicial * this.distancia() / this.distanciaInicial));
    } else if (this.punteros.size === 1 && this.escala > 1) {
      this.x += actual.x - previo.x;
      this.y += actual.y - previo.y;
    }
  }

  tocarFin(e: PointerEvent) {
    if (!this.punteros.has(e.pointerId)) {
      return;
    }
    this.punteros.delete(e.pointerId);
    if (this.punteros.size > 0) {
      return;
    }

    if (this.escala <= 1.02) {
      this.reiniciarZoom();
    }

    if (!this.movido) {
      const ahora = Date.now();
      if (ahora - this.ultimoToque < 300) {
        // Doble toque: acercar donde se tocó, o volver a tamaño normal.
        this.animar = true;
        if (this.escala > 1) {
          this.reiniciarZoom();
        } else {
          this.escala = 2.5;
          this.x = (window.innerWidth / 2 - e.clientX) * 1.5;
          this.y = (window.innerHeight / 2 - e.clientY) * 1.5;
        }
        this.ultimoToque = 0;
      } else {
        this.ultimoToque = ahora;
        // Toque simple: mostrar/ocultar las barras.
        setTimeout(() => {
          if (this.ultimoToque === ahora) {
            this.barrasVisibles = !this.barrasVisibles;
          }
        }, 300);
      }
    }
  }

  private reiniciarZoom() {
    this.escala = 1;
    this.x = 0;
    this.y = 0;
  }

  private distancia(): number {
    const [a, b] = Array.from(this.punteros.values());
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private async aviso(texto: string) {
    const t = await this.toast.create({ message: texto, duration: 2200, position: 'bottom', cssClass: 'toast-visor' });
    t.present();
  }
}
