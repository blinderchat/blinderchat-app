import { Injectable } from '@angular/core';

// Cifrado de las notas privadas, todo en el móvil (WebCrypto):
//  - Cada usuario tiene una "clave de notas" aleatoria (AES-256-GCM).
//  - Esa clave se guarda en el servidor envuelta (cifrada) con otra clave que sale
//    de la contraseña de notas del usuario (PBKDF2-SHA256, 310.000 vueltas).
//  - La contraseña nunca sale del móvil: el servidor no puede leer las notas.
//  - Cambiar la contraseña solo vuelve a envolver la misma clave de notas.

export interface ClaveNotasServidor {
  salt: string;
  iteraciones: number;
  iv_clave: string;
  clave_envuelta: string;
}

export interface NotaCifrada {
  iv: string;
  contenido: string;
}

const ITERACIONES = 310000;

@Injectable({ providedIn: 'root' })
export class NotasCriptoService {

  // Solo en memoria mientras las notas están abiertas.
  private clave: CryptoKey | null = null;

  public get desbloqueado(): boolean {
    return !!this.clave;
  }

  public bloquear(): void {
    this.clave = null;
  }

  // Primera vez: crea la clave de notas y la devuelve envuelta para el servidor.
  public async crear(contrasena: string): Promise<ClaveNotasServidor> {
    const bruta = crypto.getRandomValues(new Uint8Array(32));
    const envuelta = await this.envolver(bruta, contrasena);
    this.clave = await this.importar(bruta);
    bruta.fill(0);
    return envuelta;
  }

  // Abre las notas. Lanza un error si la contraseña no es correcta.
  public async desbloquear(contrasena: string, datos: ClaveNotasServidor): Promise<void> {
    const bruta = await this.desenvolver(contrasena, datos);
    this.clave = await this.importar(bruta);
    bruta.fill(0);
  }

  // Cambia la contraseña sin tocar las notas (misma clave, nuevo envoltorio).
  public async cambiar(actual: string, nueva: string, datos: ClaveNotasServidor): Promise<ClaveNotasServidor> {
    const bruta = await this.desenvolver(actual, datos);
    const envuelta = await this.envolver(bruta, nueva);
    bruta.fill(0);
    return envuelta;
  }

  public async cifrar(objeto: any): Promise<NotaCifrada> {
    const clave = this.exigirClave();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const datos = new TextEncoder().encode(JSON.stringify(objeto));
    const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, datos);
    return { iv: this.aB64(iv), contenido: this.aB64(new Uint8Array(cifrado)) };
  }

  public async descifrar<T = any>(nota: NotaCifrada): Promise<T> {
    const clave = this.exigirClave();
    const claro = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: this.deB64(nota.iv) },
      clave,
      this.deB64(nota.contenido)
    );
    return JSON.parse(new TextDecoder().decode(claro));
  }

  // ---------------------------------------------------------------------------

  private exigirClave(): CryptoKey {
    if (!this.clave) {
      throw new Error('Notas bloqueadas');
    }
    return this.clave;
  }

  private importar(bruta: Uint8Array): Promise<CryptoKey> {
    return crypto.subtle.importKey('raw', bruta, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  }

  private async claveDeContrasena(contrasena: string, salt: Uint8Array, iteraciones: number): Promise<CryptoKey> {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(contrasena), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: iteraciones, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  private async envolver(bruta: Uint8Array, contrasena: string): Promise<ClaveNotasServidor> {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const kek = await this.claveDeContrasena(contrasena, salt, ITERACIONES);
    const envuelta = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kek, bruta);
    return {
      salt: this.aB64(salt),
      iteraciones: ITERACIONES,
      iv_clave: this.aB64(iv),
      clave_envuelta: this.aB64(new Uint8Array(envuelta)),
    };
  }

  private async desenvolver(contrasena: string, datos: ClaveNotasServidor): Promise<Uint8Array> {
    const kek = await this.claveDeContrasena(contrasena, this.deB64(datos.salt), Number(datos.iteraciones));
    // AES-GCM falla si la contraseña no es la correcta.
    const bruta = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: this.deB64(datos.iv_clave) }, kek, this.deB64(datos.clave_envuelta));
    return new Uint8Array(bruta);
  }

  private aB64(bytes: Uint8Array): string {
    let s = '';
    bytes.forEach(b => s += String.fromCharCode(b));
    return btoa(s);
  }

  private deB64(texto: string): Uint8Array {
    const s = atob(texto);
    const bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) {
      bytes[i] = s.charCodeAt(i);
    }
    return bytes;
  }
}
