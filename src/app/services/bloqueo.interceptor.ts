import { Injectable } from '@angular/core';
import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { CuentaBloqueadaService } from './cuenta-bloqueada.service';

// Cualquier respuesta 403 "bloqueado" de la API: aviso rojo y fuera de la sesión.
// (El login lo gestiona su propia pantalla.)
@Injectable()
export class BloqueoInterceptor implements HttpInterceptor {

  constructor(private bloqueo: CuentaBloqueadaService) { }

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    return next.handle(req).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error?.status === 403 && error?.error?.error === 'bloqueado' && !/\/auth\/login$/.test(req.url)) {
          this.bloqueo.mostrar(error.error);
        }
        return throwError(error);
      })
    );
  }
}
