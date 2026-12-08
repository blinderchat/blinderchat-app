import { Injectable } from '@angular/core';
import { Platform } from '@ionic/angular';
import { Storage } from '@ionic/storage-angular';
import { BehaviorSubject } from 'rxjs';

const TOKEN_KEY = 'auth-token';
const SECURITY_ENABLED = 'security-pin-enabled';
const SECURITY_HASH = 'security-pin-hash';

const PANIC_HASH = 'panic-pin-hash';
const PANIC_ENABLED = 'panic-pin-enabled';

@Injectable({
  providedIn: 'root'
})
export class AuthenticationService {

  public authenticationState = new BehaviorSubject('');

  // Indica cuÃ¡ndo se ha terminado de comprobar la sesiÃ³n guardada.
  public sessionChecked = false;

  constructor(
    private storage: Storage,
    private plt: Platform
  ) {
    this.checkToken();
  }

  public async checkToken() {
    console.log('[DIAG] checkToken: inicio');

    let token = '';

    try {
      console.log('[DIAG] storage.create: iniciando');
      await this.storage.create();
      console.log('[DIAG] storage.create: terminado');

      token = (await this.storage.get(TOKEN_KEY)) || '';
      console.log('[DIAG] token recuperado:', token ? 'EXISTE' : 'VACÍO');
    } catch (error) {
      console.error('[DIAG] Error en checkToken:', error);
      token = '';
    } finally {
      this.sessionChecked = true;
      console.log('[DIAG] checkToken: finalizado; sessionChecked = true');
    }

    console.log('[DIAG] Emitiendo authenticationState después de comprobar sesión');
    this.authenticationState.next(token);
  }
  public login(token): Promise<void> {
    return this.storage.set(TOKEN_KEY, token).then(() => {
      this.sessionChecked = true;
      this.authenticationState.next(token);
    });
  }

  public logout(): Promise<void> {
    return this.storage.remove(TOKEN_KEY).then(() => {
      this.sessionChecked = true;
      this.authenticationState.next('logout');
    });
  }

  public isAuthenticated(): string {
    return this.authenticationState.value;
  }

  // ============================================================
  // PIN DE SEGURIDAD NORMAL
  // ============================================================

  public async isSecurityPinEnabled(): Promise<boolean> {
    await this.storage.create();

    const enabled = await this.storage.get(SECURITY_ENABLED);

    return enabled === true;
  }

  public async saveSecurityPin(pin: string): Promise<void> {
    await this.storage.create();

    const hash = await this.hashPin(pin);

    await this.storage.set(SECURITY_HASH, hash);
    await this.storage.set(SECURITY_ENABLED, true);
  }

  public async verifySecurityPin(pin: string): Promise<boolean> {
    await this.storage.create();

    const savedHash = await this.storage.get(SECURITY_HASH);

    if (!savedHash) {
      return false;
    }

    const hash = await this.hashPin(pin);

    return hash === savedHash;
  }

  public async disableSecurityPin(): Promise<void> {
    await this.storage.create();

    await this.storage.set(SECURITY_ENABLED, false);
    await this.storage.remove(SECURITY_HASH);
  }

  // ============================================================
  // PIN DE PÃNICO
  // ============================================================

  public async isPanicPinEnabled(): Promise<boolean> {
    await this.storage.create();

    const enabled = await this.storage.get(PANIC_ENABLED);

    return enabled === true;
  }

  public async savePanicPin(pin: string): Promise<void> {
    await this.storage.create();

    const hash = await this.hashPin(pin);

    await this.storage.set(PANIC_HASH, hash);
    await this.storage.set(PANIC_ENABLED, true);
  }

  public async verifyPanicPin(pin: string): Promise<boolean> {
    await this.storage.create();

    const savedHash = await this.storage.get(PANIC_HASH);

    if (!savedHash) {
      return false;
    }

    const hash = await this.hashPin(pin);

    return hash === savedHash;
  }

  public async disablePanicPin(): Promise<void> {
    await this.storage.create();

    await this.storage.set(PANIC_ENABLED, false);
    await this.storage.remove(PANIC_HASH);
  }

  // ============================================================
  // CIFRADO HASH DE LOS PIN
  // ============================================================

  private async hashPin(pin: string): Promise<string> {
    const data = new TextEncoder().encode(pin);

    const hashBuffer = await crypto.subtle.digest('SHA-256', data);

    const hashArray = Array.from(new Uint8Array(hashBuffer));

    return hashArray
      .map(byte => byte.toString(16).padStart(2, '0'))
      .join('');
  }
}

