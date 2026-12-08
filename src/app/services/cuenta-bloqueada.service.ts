import { Injectable, Injector } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { AuthenticationService } from './authentication.service';

export interface AvisoBloqueo {
  permanente: boolean;
  fecha: string;
}

// Aviso rojo de cuenta bloqueada. Salta en cualquier pantalla: al banear desde
// el panel llega un aviso push invisible y, si no llega, la siguiente petición
// a la API responde 403 "bloqueado". Se cierra la sesión al momento.
@Injectable({ providedIn: 'root' })
export class CuentaBloqueadaService {

  public readonly aviso = new BehaviorSubject<AvisoBloqueo | null>(null);
  private cerrando = false;

  // Injector: TranslateService usa HttpClient y el interceptor que nos llama también.
  constructor(private injector: Injector) { }

  public async mostrar(datos: any, cerrarSesion = true): Promise<void> {
    const permanente = datos?.permanente === true || datos?.permanente === '1' || !datos?.bloqueado_hasta;
    this.aviso.next({ permanente, fecha: permanente ? '' : this.formatear(datos.bloqueado_hasta) });

    if (!cerrarSesion || this.cerrando) {
      return;
    }
    const auth = this.injector.get(AuthenticationService);
    const token = auth.isAuthenticated();
    if (!token || token === 'logout') {
      return;
    }
    this.cerrando = true;
    try {
      await auth.logout();
    } finally {
      this.cerrando = false;
    }
  }

  public cerrar(): void {
    this.aviso.next(null);
  }

  private formatear(iso: string): string {
    const fecha = new Date(iso);
    if (isNaN(fecha.getTime())) {
      return '';
    }
    let idioma = 'es';
    try {
      const translate = this.injector.get(TranslateService);
      idioma = translate.currentLang || translate.getDefaultLang() || 'es';
    } catch { /* idioma por defecto */ }
    try {
      return new Intl.DateTimeFormat(idioma, {
        day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
      }).format(fecha);
    } catch {
      return fecha.toLocaleString();
    }
  }
}
