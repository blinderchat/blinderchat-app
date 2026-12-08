import { Injectable } from '@angular/core';
import { registerPlugin } from '@capacitor/core';
import { Storage } from '@ionic/storage-angular';

export interface E2eeAccountKeys {
  identityKey: string;
  signingKey: string;
  oneTimeKeys: Array<{
    keyId: string;
    publicKey: string;
  }>;
  fallbackKey: Array<{
    keyId: string;
    publicKey: string;
  }>;
}

export interface E2eeDeviceRegistration {
  device_id: string;
  identity_key: string;
  signing_key: string;
  one_time_prekeys: Array<{
    keyId: string;
    publicKey: string;
  }>;
  fallback_key: Array<{
    keyId: string;
    publicKey: string;
  }>;
}
export interface E2eeNativePlugin {
  version(): Promise<{ version: string }>;
  createIdentity(): Promise<{ identityKey: string }>;
  createAccount(): Promise<{ identityKey: string; keys: E2eeAccountKeys }>;
  restoreAccount(): Promise<{ identityKey: string; keys: E2eeAccountKeys }>;
  ensurePreKeys(): Promise<{ identityKey: string; keys: E2eeAccountKeys }>
  generateOneTimeKeys(count: number): Promise<{ keys: E2eeAccountKeys }>;
  ensureAccount(): Promise<{ identityKey: string; keys: E2eeAccountKeys }>
    encryptWithSession(options: { sessionId: string; plaintext: string }): Promise<{
    sessionId: string;
    messageType: number;
    ciphertext: string;
    sessionPickle: string;
  }>;
  decryptWithSession(options: { sessionId: string; messageType: number; ciphertext: string }): Promise<{
    plaintext: string;
    sessionPickle: string;
  }>;
markKeysAsPublished(): Promise<void>;
  createInboundSession(params: { theirIdentityKey: string; messageType: number; ciphertext: string }): Promise<{ sessionId: string; messageType: number; plaintext: string; sessionPickle: string; accountPickle: string; }>;
  createOutboundSession(params: { remoteIdentityKey: string; remoteOneTimeKey: string; plaintext: string }): Promise<{ sessionId: string; messageType: number; ciphertext: string; sessionPickle: string; }>;
}

const E2eeNative = registerPlugin<E2eeNativePlugin>('E2eeNative');
const DEVICE_ID_KEY = 'e2ee-device-id';
const E2EE_CHAT_SESSIONS_KEY = 'e2ee-chat-sessions';
const E2EE_DECRYPTED_MESSAGES_KEY = 'e2ee-decrypted-messages';
const E2EE_CHAT_CACHE_PREFIX = 'e2ee-decrypted-messages:';
const CHAT_SNAPSHOT_PREFIX = 'chat-snapshot:';

function aBase64(datos: ArrayBuffer | Uint8Array): string {
  const bytes = datos instanceof Uint8Array ? datos : new Uint8Array(datos);
  let binario = '';
  for (let i = 0; i < bytes.length; i++) {
    binario += String.fromCharCode(bytes[i]);
  }
  return btoa(binario);
}

function deBase64(texto: string): Uint8Array {
  const binario = atob(texto);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) {
    bytes[i] = binario.charCodeAt(i);
  }
  return bytes;
}

// Base64 -> texto UTF-8. Si no lo es (versiones nativas antiguas que ya
// devolvían el texto), se deja tal cual.
function textoDeBase64(valor: string): string {
  if (typeof valor !== 'string' || !valor || valor.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(valor)) {
    return valor;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(deBase64(valor));
  } catch {
    return valor;
  }
}

export interface E2eeChatSession {
  sessionId: string;
  // Clave de identidad del destinatario con la que se creó la sesión.
  // null en sesiones guardadas por versiones anteriores de la app.
  remoteIdentityKey: string | null;
}

@Injectable({ providedIn: 'root' })
export class E2eeNativeService {
  private storageReady: Promise<any> | null = null;
  private chatCaches = new Map<number, Record<string, string>>();
  // "chatId:mensajeId" de mensajes que no se pudieron descifrar (no se reintentan).
  public readonly noDescifrables = new Set<string>();

  constructor(private storage: Storage) {}

  // storage.create() reabre la base de datos cada vez; basta con hacerlo una.
  private ensureStorage(): Promise<any> {
    if (!this.storageReady) {
      this.storageReady = this.storage.create();
    }
    return this.storageReady;
  }

  public async getDeviceId(): Promise<string> {
    await this.ensureStorage();

    let deviceId = await this.storage.get(DEVICE_ID_KEY);

    if (!deviceId) {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;

      const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0'));
      deviceId = [
        hex.slice(0, 4).join(''),
        hex.slice(4, 6).join(''),
        hex.slice(6, 8).join(''),
        hex.slice(8, 10).join(''),
        hex.slice(10, 16).join(''),
      ].join('-');

      await this.storage.set(DEVICE_ID_KEY, deviceId);
    }

    return deviceId;
  }

  public native = E2eeNative;
  public async getChatSession(chatId: number | string): Promise<E2eeChatSession | null> {
    await this.ensureStorage();

    const sessions = await this.storage.get(E2EE_CHAT_SESSIONS_KEY) || {};
    const value = sessions[String(chatId)];

    if (typeof value === 'string' && value) {
      return { sessionId: value, remoteIdentityKey: null };
    }
    if (value && typeof value.sessionId === 'string') {
      return { sessionId: value.sessionId, remoteIdentityKey: value.remoteIdentityKey || null };
    }
    return null;
  }

  public async saveChatSession(chatId: number | string, sessionId: string, remoteIdentityKey: string): Promise<void> {
    await this.ensureStorage();

    const sessions = await this.storage.get(E2EE_CHAT_SESSIONS_KEY) || {};
    sessions[String(chatId)] = { sessionId, remoteIdentityKey };

    await this.storage.set(E2EE_CHAT_SESSIONS_KEY, sessions);
  }

  // Con sessionId solo se borra si sigue siendo la sesión guardada (puede
  // haberla sustituido otra mientras tanto).
  public async clearChatSession(chatId: number | string, sessionId?: string): Promise<void> {
    await this.ensureStorage();

    const sessions = await this.storage.get(E2EE_CHAT_SESSIONS_KEY) || {};
    const actual = sessions[String(chatId)];
    const idActual = typeof actual === 'string' ? actual : actual?.sessionId;
    if (sessionId && idActual !== sessionId) {
      return;
    }
    delete sessions[String(chatId)];

    await this.storage.set(E2EE_CHAT_SESSIONS_KEY, sessions);
  }



  public async ensurePreKeys(): Promise<{ identityKey: string; keys: E2eeAccountKeys }> {
    return this.native.ensurePreKeys();
  }


  public async ensureAccount(): Promise<{ identityKey: string; keys: E2eeAccountKeys }> {
    return this.native.ensureAccount();
  }

  public async restoreAccount(): Promise<{ identityKey: string; keys: E2eeAccountKeys }> {
    return this.native.restoreAccount();
  }
  public async createInboundSession(
    params: {
      theirIdentityKey: string;
      messageType: number;
      ciphertext: string;
    }
): Promise<{
    sessionId: string;
    messageType: number;
    plaintext: string;
    sessionPickle: string;
    accountPickle: string;
  }> {
    const r = await this.native.createInboundSession(params);
    // La librería nativa (Android e iOS) devuelve el texto del primer mensaje
    // de una sesión nueva en base64: sin esto se veían letras y números.
    return { ...r, plaintext: textoDeBase64(r.plaintext) };
  }

  public async createOutboundSession(
    params: {
      remoteIdentityKey: string;
      remoteOneTimeKey: string;
      plaintext: string;
    }
  ): Promise<{
    sessionId: string;
    messageType: number;
    ciphertext: string;
    sessionPickle: string;
  }> {
    return this.native.createOutboundSession(params);
  }
  public async encryptWithSession(options: { sessionId: string; plaintext: string }): Promise<{
    sessionId: string;
    messageType: number;
    ciphertext: string;
    sessionPickle: string;
  }> {
    const result = await this.native.encryptWithSession({
      sessionId: options.sessionId,
      plaintext: options.plaintext
    });
    console.debug('E2EE TS AFTER NATIVE ENCRYPT', { messageType: result.messageType, hasCiphertext: !!result.ciphertext });
    return result;
  }
  public async decryptWithSession(options: { sessionId: string; messageType: number; ciphertext: string }): Promise<{
    plaintext: string;
    sessionPickle: string;
  }> {
    return this.native.decryptWithSession({ sessionId: options.sessionId, messageType: options.messageType, ciphertext: options.ciphertext });
  }
  public async generateOneTimeKeys(count: number = 10): Promise<{ keys: E2eeAccountKeys }> {
    return this.native.generateOneTimeKeys(count);
  }
  public async rotateOneTimeKeys(count: number = 10): Promise<E2eeAccountKeys> {
    const result = await this.generateOneTimeKeys(count);
    return result.keys;
  }
  public async publishNewOneTimeKeys(
    apiService: any,
    count: number = 10
  ): Promise<void> {
    const deviceId = await this.getDeviceId();
    const keys = await this.rotateOneTimeKeys(count);
    await apiService.appendE2eePreKeys(deviceId, keys.oneTimeKeys).toPromise();
    await this.markKeysAsPublished();
  }
  public async markKeysAsPublished(): Promise<void> {
    return this.native.markKeysAsPublished();
  }


  /*
   * Textos ya descifrados, guardados por chat (id de mensaje -> texto).
   * Un mensaje Olm solo se puede descifrar una vez, así que esta caché es la
   * única forma de volver a mostrarlo. Se mantiene en memoria para que abrir
   * de nuevo un chat no tenga que leer el almacenamiento.
   */
  public async getChatDecryptedMessages(chatId: number): Promise<Record<string, string>> {
    const enMemoria = this.chatCaches.get(chatId);
    if (enMemoria) {
      return enMemoria;
    }

    await this.ensureStorage();
    let cache: Record<string, string> = await this.storage.get(E2EE_CHAT_CACHE_PREFIX + chatId);

    if (!cache) {
      // Migración desde la caché global de versiones anteriores ("chatId:mensajeId").
      cache = {};
      const legacy = await this.storage.get(E2EE_DECRYPTED_MESSAGES_KEY) || {};
      const prefijo = `${chatId}:`;
      for (const clave of Object.keys(legacy)) {
        if (clave.startsWith(prefijo) && typeof legacy[clave] === 'string') {
          cache[clave.slice(prefijo.length)] = legacy[clave];
        }
      }
      await this.storage.set(E2EE_CHAT_CACHE_PREFIX + chatId, cache);
    }

    this.chatCaches.set(chatId, cache);
    return cache;
  }

  public async cacheDecryptedMessages(chatId: number, entries: Array<[number, string]>): Promise<void> {
    if (!Number.isFinite(chatId) || entries.length === 0) {
      return;
    }
    const cache = await this.getChatDecryptedMessages(chatId);
    for (const [messageId, plaintext] of entries) {
      if (Number.isFinite(messageId) && typeof plaintext === 'string') {
        cache[String(messageId)] = plaintext;
      }
    }
    await this.storage.set(E2EE_CHAT_CACHE_PREFIX + chatId, cache);
  }

  public async getCachedDecryptedMessage(chatId: number, messageId: number): Promise<string | null> {
    const cache = await this.getChatDecryptedMessages(chatId);
    const value = cache[String(messageId)];
    return typeof value === 'string' ? value : null;
  }

  public async cacheDecryptedMessage(chatId: number, messageId: number, plaintext: string): Promise<void> {
    await this.cacheDecryptedMessages(chatId, [[messageId, plaintext]]);
  }

  /*
   * Borra de este dispositivo todo lo que quede de un chat: textos descifrados,
   * instantánea y sesión. Se usa al eliminar registros o borrar el chat.
   */
  public async purgarChat(chatId: number): Promise<void> {
    if (!Number.isFinite(chatId)) {
      return;
    }
    await this.ensureStorage();

    this.chatCaches.delete(chatId);
    await this.storage.remove(E2EE_CHAT_CACHE_PREFIX + chatId);
    await this.storage.remove(CHAT_SNAPSHOT_PREFIX + chatId);
    await this.clearChatSession(chatId);

    const prefijo = `${chatId}:`;
    for (const clave of Array.from(this.noDescifrables)) {
      if (clave.startsWith(prefijo)) {
        this.noDescifrables.delete(clave);
      }
    }

    const legacy = await this.storage.get(E2EE_DECRYPTED_MESSAGES_KEY);
    if (legacy) {
      for (const clave of Object.keys(legacy)) {
        if (clave.startsWith(prefijo)) {
          delete legacy[clave];
        }
      }
      await this.storage.set(E2EE_DECRYPTED_MESSAGES_KEY, legacy);
    }
  }

  // Quita de la caché local los mensajes que ya no existen en el servidor
  // (por ejemplo, porque el otro usuario eliminó los registros del chat).
  public async podarChat(chatId: number, idsEnServidor: number[]): Promise<void> {
    if (!Number.isFinite(chatId)) {
      return;
    }
    const presentes = new Set(idsEnServidor.map(id => String(id)));
    const cache = await this.getChatDecryptedMessages(chatId);
    let cambiado = false;

    for (const id of Object.keys(cache)) {
      if (!presentes.has(id)) {
        delete cache[id];
        cambiado = true;
      }
    }

    if (cambiado) {
      await this.storage.set(E2EE_CHAT_CACHE_PREFIX + chatId, cache);
    }
  }

  // Un mensaje eliminado para todos: fuera de la caché descifrada y de la instantánea.
  public async olvidarMensaje(chatId: number, mensajeId: number): Promise<void> {
    if (!Number.isFinite(chatId) || !Number.isFinite(mensajeId)) {
      return;
    }
    const cache = await this.getChatDecryptedMessages(chatId);
    if (cache[String(mensajeId)] !== undefined) {
      delete cache[String(mensajeId)];
      await this.storage.set(E2EE_CHAT_CACHE_PREFIX + chatId, cache);
    }
    const snapshot = await this.getChatSnapshot(chatId);
    if (snapshot && snapshot.some(m => Number(m?.id) === mensajeId)) {
      await this.storage.set(CHAT_SNAPSHOT_PREFIX + chatId, snapshot.filter(m => Number(m?.id) !== mensajeId));
    }
  }

  // Al eliminar la cuenta: no debe quedar ningún mensaje en el dispositivo.
  public async purgarTodo(): Promise<void> {
    await this.ensureStorage();
    this.chatCaches.clear();
    this.noDescifrables.clear();

    const claves: string[] = await this.storage.keys();
    for (const clave of claves) {
      if (
        clave.startsWith(E2EE_CHAT_CACHE_PREFIX) ||
        clave.startsWith(CHAT_SNAPSHOT_PREFIX) ||
        clave === E2EE_DECRYPTED_MESSAGES_KEY ||
        clave === E2EE_CHAT_SESSIONS_KEY
      ) {
        await this.storage.remove(clave);
      }
    }
  }

  /*
   * ADJUNTOS (notas de voz)
   *
   * Cada archivo se cifra con una clave AES-256-GCM nueva. La clave viaja
   * dentro del mensaje Olm, así que el servidor solo ve bytes cifrados.
   */
  public async cifrarAdjunto(datos: ArrayBuffer): Promise<{ cifrado: ArrayBuffer; k: string; iv: string; h: string }> {
    const clave = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, datos);
    const claveRaw = await crypto.subtle.exportKey('raw', clave);
    const hash = await crypto.subtle.digest('SHA-256', cifrado);

    return {
      cifrado,
      k: aBase64(claveRaw),
      iv: aBase64(iv),
      h: aBase64(hash)
    };
  }

  public async descifrarAdjunto(cifrado: ArrayBuffer, k: string, iv: string, h: string): Promise<ArrayBuffer> {
    const hash = aBase64(await crypto.subtle.digest('SHA-256', cifrado));
    if (hash !== h) {
      throw new Error('El archivo no coincide con el que se envió');
    }

    const clave = await crypto.subtle.importKey('raw', deBase64(k), { name: 'AES-GCM' }, false, ['decrypt']);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: deBase64(iv) }, clave, cifrado);
  }

  // Audios ya descifrados en esta sesión (solo en memoria, nunca en disco).
  public readonly audiosDescifrados = new Map<number, string>();

  // Última lista de mensajes ya procesada, para pintar el chat al instante al abrirlo.
  public async getChatSnapshot(chatId: number): Promise<any[] | null> {
    await this.ensureStorage();
    const snapshot = await this.storage.get(CHAT_SNAPSHOT_PREFIX + chatId);
    return Array.isArray(snapshot) ? snapshot : null;
  }

  public async saveChatSnapshot(chatId: number, messages: any[]): Promise<void> {
    await this.ensureStorage();
    // Sin imágenes en base64 para que la instantánea sea ligera.
    const ligeros = messages.slice(-100).map(m => ({ ...m, imagen: undefined, e2ee_ciphertext: undefined }));
    await this.storage.set(CHAT_SNAPSHOT_PREFIX + chatId, ligeros);
  }
  public async buildDeviceRegistration(): Promise<E2eeDeviceRegistration> {
    const deviceId = await this.getDeviceId();
    await this.ensureAccount();
    const account = await this.ensurePreKeys();

    return {
      device_id: deviceId,
      identity_key: account.identityKey,
      signing_key: account.keys.signingKey,
      one_time_prekeys: account.keys.oneTimeKeys,
      fallback_key: account.keys.fallbackKey,
    };
  }
}

export default E2eeNative;





















