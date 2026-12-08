import { Injectable } from '@angular/core';
import { ApiService } from './api.service';

/*
 * "Entregado": cuando este móvil tiene la app abierta (o la abre, o vuelve a
 * primer plano, o le llega un mensaje con la app abierta), avisa al servidor
 * de que los mensajes que le esperaban ya han llegado. Así quien los envió ve
 * un ✓; el doble ✓ azul sigue llegando al leerlos.
 */
@Injectable({ providedIn: 'root' })
export class EntregaService {

  private ultimoAviso = 0;
  private enCurso = false;

  constructor(private apiService: ApiService) {}

  public avisar(forzar = false): void {
    if (document.hidden || this.enCurso || !this.apiService.token) {
      return;
    }
    const ahora = Date.now();
    if (!forzar && ahora - this.ultimoAviso < 10000) {
      return;
    }
    this.ultimoAviso = ahora;
    this.enCurso = true;
    this.apiService.addEntity('marcar-entregados', {}).subscribe({
      next: () => { this.enCurso = false; },
      error: () => { this.enCurso = false; },
    });
  }
}
