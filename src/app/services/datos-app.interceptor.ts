import { Injectable } from '@angular/core';
import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { environment } from '../../environments/environment';

// Estadísticas del panel: en las llamadas a nuestra API se dice qué plataforma,
// versión de la app e idioma usa el móvil (nada más). Con el idioma, las
// notificaciones a todos del panel llegan en el idioma de cada usuario.
let version = '';
App.getInfo().then(info => version = info.version || '').catch(() => { /* web */ });

@Injectable()
export class DatosAppInterceptor implements HttpInterceptor {

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    if (!req.url.startsWith(environment.apiUrl)) {
      return next.handle(req);
    }

    const idioma = (localStorage.getItem('idiomaSeleccionado') || navigator.language || 'es').slice(0, 2);
    const cabeceras: { [nombre: string]: string } = {
      'X-App-Plataforma': Capacitor.getPlatform(),
      'X-App-Idioma': idioma,
    };
    if (version) {
      cabeceras['X-App-Version'] = version;
    }

    return next.handle(req.clone({ setHeaders: cabeceras }));
  }
}
