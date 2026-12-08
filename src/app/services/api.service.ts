import { HttpClient, HttpEvent, HttpEventType, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { environment } from 'src/environments/environment';
import { User } from '../models/User';
import { UtilitiesService } from './utilities.service';
import { E2eeDeviceRegistration } from './e2ee-native.service';

@Injectable({
  providedIn: 'root'
})
export class ApiService {

  public userChanges = new Subject<User>();
  public httpOptions: any;
  public user: User
  public token: string;

  constructor(
    private http: HttpClient,
    private utilitiesService: UtilitiesService,
  ) { }

  /**
   * MÃ©todo para iniciar sesiÃ³n
   * @param user
   */
  public login(user: User) {
    return this.http.post<User>(environment.apiUrl + 'login', user);
  }

  /**
   * MÃ©todo para el registro bÃ¡sico
   * @param user
   */
  public register(user: User) {
    return this.http.post<User>(environment.apiUrl + 'signup', user);
  }

  // Recuperar la cuenta con las 3 palabras secretas (sin sesión).
  public recuperarCuenta(datos: { nombre_usuario: string; palabras: string[]; password: string; password_confirmation: string }) {
    return this.http.post<any>(environment.apiUrl + 'recuperar-cuenta', datos);
  }

  /**
   * MÃ©todo para recuperar contraseÃ±a
   * @param email
   */
  public forgotPassword(email: string) {
    return this.http.post(environment.apiUrl + 'forgot-password', email);
  }

  /**
   * MÃ©todo para aÃ±adir el bearer token a las cabeceras
   */
  public setTokenToHeaders(token: string): void {
    this.token = token;

    // Asignar token a las siguientes peticiones
    this.httpOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`
      })
    };
  }

  public removeTokenToHeaders(): void {
    this.httpOptions = null;
  }

  /**
   * MÃ©todo para actualizar los datos del usuario
   * @param user
   */
  public updateUser(user: User): any {
    this.userChanges.next(user);

    return this.http.post<User>(
      environment.apiUrl + 'update-user',
      user,
      this.httpOptions
    );
  }

  /**
   * Guardar el token del dispositivo en el servidor firebase
   * @param tokenRegistro
   */
  public guardarTokenDeRegistro(tokenRegistro) {
    return this.http.post(
      environment.apiUrl + 'guardar-token',
      {
        registerToken: tokenRegistro,
        platform: this.utilitiesService.getPlatform()
      },
      this.httpOptions
    );
  }

  /**
   * MÃ©todo para procesar el pago Stripe
   */
  public procesarPago(params: { precio: number, stripeToken?: any }): any {

    return this.http.post(
      environment.apiUrl + 'pago',
      params,
      this.httpOptions
    );
  }

  // ====================== MÃ©todos API RESTFUL ==========================

  // ====================== Obtener entidades ================================

  public getEntity(entity: string, id?: number): any {
    if (id) {
      return this.http.get(
        environment.apiUrl + entity + '/' + id,
        this.httpOptions
      );
    } else {
      return this.http.get(
        environment.apiUrl + entity,
        this.httpOptions
      );
    }
  }

  public getSubEntity(
    entity: string,
    idEntity: number,
    subEntity: string,
    idSubEntity?: number
  ): any {

    if (idSubEntity) {
      return this.http.get(
        environment.apiUrl +
        entity + '/' +
        idEntity + '/' +
        subEntity + '/' +
        idSubEntity,
        this.httpOptions
      );
    } else {
      return this.http.get(
        environment.apiUrl +
        entity + '/' +
        idEntity + '/' +
        subEntity,
        this.httpOptions
      );
    }
  }

  public getSubSubEntity(
    entity: string,
    idEntity: number,
    subEntity: string,
    idSubEntity: number,
    idSubEntity2?: number
  ): any {

    if (idSubEntity2) {
      return this.http.get(
        environment.apiUrl +
        entity + '/' +
        idEntity + '/' +
        subEntity + '/' +
        idSubEntity + '/' +
        subEntity + '/' +
        idSubEntity2,
        this.httpOptions
      );
    } else {
      return this.http.get(
        environment.apiUrl +
        entity + '/' +
        idEntity + '/' +
        subEntity + '/' +
        idSubEntity + '/' +
        subEntity,
        this.httpOptions
      );
    }
  }

  // ====================== AÃ±adir entidades ================================

  // enPantalla: la conversación está a la vista, el servidor no manda push de ella.
  public getMensajesChat(chatId: number, afterId?: number, enPantalla = false): any {
    const params: string[] = [];
    if (afterId) {
      params.push('after_id=' + afterId);
    }
    if (enPantalla) {
      params.push('en_pantalla=1');
    }
    const query = params.length ? '?' + params.join('&') : '';
    return this.http.get(environment.apiUrl + 'chats/' + chatId + '/mensajes' + query, this.httpOptions);
  }

  // "Eliminar para todos" un mensaje propio.
  public borrarMensaje(chatId: number, mensajeId: number): any {
    return this.http.delete(environment.apiUrl + 'chats/' + chatId + '/mensajes/' + mensajeId, this.httpOptions);
  }

  // Ya no se está viendo la conversación: vuelven sus push.
  public salirDePantallaChat(chatId: number): any {
    return this.http.post(environment.apiUrl + 'chat-pantalla/' + chatId + '/salir', {}, this.httpOptions);
  }

  // Sube una nota de voz ya cifrada; devuelve { adjunto: id }.
  public subirAdjuntoE2ee(cifrado: Blob): any {
    const form = new FormData();
    form.append('archivo', cifrado, 'nota.bin');

    // Sin Content-Type: el navegador pone el boundary del multipart.
    return this.http.post(environment.apiUrl + 'e2ee/adjuntos', form, {
      headers: new HttpHeaders({
        'Accept': 'application/json',
        'Authorization': this.httpOptions?.headers?.get('Authorization') || ''
      })
    });
  }

  // Igual que subirAdjuntoE2ee, pero avisando del porcentaje subido (0-1).
  public subirAdjuntoE2eeConProgreso(cifrado: Blob, alProgreso: (fraccion: number) => void): Promise<any> {
    const form = new FormData();
    form.append('archivo', cifrado, 'nota.bin');

    return new Promise((resolve, reject) => {
      this.http.post(environment.apiUrl + 'e2ee/adjuntos', form, {
        headers: new HttpHeaders({
          'Accept': 'application/json',
          'Authorization': this.httpOptions?.headers?.get('Authorization') || ''
        }),
        reportProgress: true,
        observe: 'events'
      }).subscribe({
        next: (evento: HttpEvent<any>) => {
          if (evento.type === HttpEventType.UploadProgress && evento.total) {
            alProgreso(evento.loaded / evento.total);
          } else if (evento.type === HttpEventType.Response) {
            resolve(evento.body);
          }
        },
        error: reject,
      });
    });
  }

  public descargarAdjuntoE2ee(mensajeId: number): any {
    return this.http.get(environment.apiUrl + 'e2ee/adjuntos/' + mensajeId, {
      headers: new HttpHeaders({
        'Authorization': this.httpOptions?.headers?.get('Authorization') || ''
      }),
      responseType: 'arraybuffer'
    });
  }

  // Solo los ids de los mensajes que siguen existiendo (para detectar borrados).
  public getIdsMensajesChat(chatId: number): any {
    return this.http.get(environment.apiUrl + 'chats/' + chatId + '/mensajes?ids_only=1', this.httpOptions);
  }

  public getE2eeDeviceBundle(userId: number): any {
    return this.http.get(environment.apiUrl + 'e2ee/devices/' + userId, this.httpOptions);
  }

  public getE2eeDeviceBundles(userId: number): any {
    return this.http.get(environment.apiUrl + 'e2ee/devices/' + userId + '/bundles', this.httpOptions);
  }

  public registerE2eeDevice(device: E2eeDeviceRegistration): any {
    return this.http.post(
      environment.apiUrl + 'e2ee/devices',
      device,
      this.httpOptions
    );
  }

  public appendE2eePreKeys(deviceId: string, oneTimePrekeys: Array<{keyId: string; publicKey: string}>): any {
    return this.http.post(
      environment.apiUrl + 'e2ee/devices/' + deviceId + '/prekeys',
      { one_time_prekeys: oneTimePrekeys },
      this.httpOptions
    );
  }

  public addEntity(entity: string, params: any): any {
    return this.http.post(
      environment.apiUrl + entity,
      params,
      this.httpOptions
    );
  }

  public addSubEntity(
    entity: string,
    idEntity: number,
    subEntity: string,
    params?: any
  ): any {

    return this.http.post(
      environment.apiUrl +
      entity + '/' +
      idEntity + '/' +
      subEntity,
      params,
      this.httpOptions
    );
  }

  public addSubSubEntity(
    entity: string,
    idEntity: number,
    subEntity: string,
    idSubEntity: number,
    params?: any
  ): any {

    return this.http.post(
      environment.apiUrl +
      entity + '/' +
      idEntity + '/' +
      subEntity + '/' +
      idSubEntity,
      params,
      this.httpOptions
    );
  }

  // ====================== Borrar cuenta ================================

  public eliminarMiCuenta(): any {
    return this.http.delete(
      environment.apiUrl + 'eliminar-mi-cuenta',
      this.httpOptions
    );
  }

  // ====================== Borrar entidades ================================

  public deleteEntity(entity: string, id: number): any {
    return this.http.delete(
      environment.apiUrl + entity + '/' + id,
      this.httpOptions
    );
  }

  public deleteSubEntity(
    entity: string,
    idEntity: number,
    subEntity: string,
    idSubEntity: number
  ): any {

    return this.http.delete(
      environment.apiUrl +
      entity + '/' +
      idEntity + '/' +
      subEntity + '/' +
      idSubEntity,
      this.httpOptions
    );
  }

  public deleteSubSubEntity(
    entity: string,
    idEntity: number,
    subEntity: string,
    idSubEntity: number,
    subSubEntity: string,
    idSubEntity2: number
  ): any {

    return this.http.delete(
      environment.apiUrl +
      entity + '/' +
      idEntity + '/' +
      subEntity + '/' +
      idSubEntity + '/' +
      subEntity + '/' +
      idSubEntity2,
      this.httpOptions
    );
  }

  // ====================== Actualizar entidades ================================

  public updateEntity(
    entity: string,
    id: number,
    params: any
  ): any {

    return this.http.put(
      environment.apiUrl + entity + '/' + id,
      params,
      this.httpOptions
    );
  }

  public updateSubEntity(
    entity: string,
    idEntity: number,
    subEntity: string,
    idSubEntity: number,
    params: any
  ): any {

    return this.http.put(
      environment.apiUrl +
      entity + '/' +
      idEntity + '/' +
      subEntity + '/' +
      idSubEntity,
      params,
      this.httpOptions
    );
  }

  public updateSubSubEntity(
    entity: string,
    idEntity: number,
    subEntity: string,
    idSubEntity: number,
    idSubEntity2: number,
    params: any
  ): any {

    return this.http.put(
      environment.apiUrl +
      entity + '/' +
      idEntity + '/' +
      subEntity + '/' +
      idSubEntity + '/' +
      subEntity + '/' +
      idSubEntity2,
      params,
      this.httpOptions
    );
  }

}



