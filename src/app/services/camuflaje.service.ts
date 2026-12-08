import { Injectable } from '@angular/core';
import { NavController } from '@ionic/angular';
import { Storage } from '@ionic/storage-angular';

const ACTIVO = 'camuflaje_calculadora';
const HASH = 'camuflaje_hash';
const SAL = 'camuflaje_sal';

// Modo calculadora: con el icono "Calculadora", la app abre una calculadora real
// y solo entra en Blinder Chat al escribir el código secreto y pulsar "=".
@Injectable({ providedIn: 'root' })
export class CamuflajeService {

  // Pantalla a la que se va tras escribir el código (chats, PIN o idiomas).
  public destino = 'chats';

  constructor(private storage: Storage, private navCtrl: NavController) { }

  public async activo(): Promise<boolean> {
    await this.storage.create();
    return (await this.storage.get(ACTIVO)) === true && !!(await this.storage.get(HASH));
  }

  public async activar(codigo: string): Promise<void> {
    await this.storage.create();
    const sal = Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b => b.toString(16).padStart(2, '0')).join('');
    await this.storage.set(SAL, sal);
    await this.storage.set(HASH, await this.hash(sal + codigo));
    await this.storage.set(ACTIVO, true);
  }

  public async desactivar(): Promise<void> {
    await this.storage.create();
    await this.storage.remove(ACTIVO);
    await this.storage.remove(HASH);
    await this.storage.remove(SAL);
  }

  public async comprobar(codigo: string): Promise<boolean> {
    await this.storage.create();
    const sal = await this.storage.get(SAL);
    const guardado = await this.storage.get(HASH);
    if (!sal || !guardado || !/^\d{4,8}$/.test(codigo)) {
      return false;
    }
    return (await this.hash(sal + codigo)) === guardado;
  }

  // Muestra la calculadora; al acertar el código se irá a "destino".
  public mostrar(destino: string): void {
    this.destino = destino;
    this.navCtrl.navigateRoot('calculadora');
  }

  // El código de la calculadora ya hace de cerradura: no se pide además el PIN.
  public entrar(): void {
    const destino = this.destino === 'bloqueo-seguridad' ? 'chats' : this.destino;
    this.navCtrl.navigateRoot(destino);
    // Igual que al acertar el PIN: vuelve a contar la inactividad.
    window.dispatchEvent(new Event('seguridad-desbloqueada'));
  }

  private async hash(texto: string): Promise<string> {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
}
