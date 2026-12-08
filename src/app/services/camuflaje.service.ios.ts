import { Injectable } from '@angular/core';

// Versión para iOS: la app de iPhone no tiene modo calculadora (norma 2.5.19 de Apple).
// Mantiene la misma forma que camuflaje.service.ts para que el resto de la app compile igual.
@Injectable({ providedIn: 'root' })
export class CamuflajeService {

  public destino = 'chats';

  public async activo(): Promise<boolean> { return false; }

  public async activar(_codigo: string): Promise<void> { }

  public async desactivar(): Promise<void> { }

  public async comprobar(_codigo: string): Promise<boolean> { return false; }

  public mostrar(_destino: string): void { }

  public entrar(): void { }
}
