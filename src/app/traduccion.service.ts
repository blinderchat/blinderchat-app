import { Injectable } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

@Injectable({
  providedIn: 'root'
})
export class TraduccionService {
  private idiomaSeleccionado = 'es';

  constructor(private translate: TranslateService) {
    this.inicializarTraducciones();
  }

  cambiarIdioma(idioma: string) {
    this.idiomaSeleccionado = idioma;
    localStorage.setItem('idiomaSeleccionado', idioma);
    this.translate.use(idioma);
  }

  private inicializarTraducciones() {
    this.translate.addLangs(['es', 'en', 'it', 'de', 'fr']);
    this.translate.setDefaultLang('es');

    const idiomaGuardado = localStorage.getItem('idiomaSeleccionado');

    if (
      idiomaGuardado &&
      ['es', 'en', 'it', 'de', 'fr'].includes(idiomaGuardado)
    ) {
      this.idiomaSeleccionado = idiomaGuardado;
      this.translate.use(idiomaGuardado);
      return;
    }

    const navegadorLang = this.translate.getBrowserLang();

    const idiomaUsuario =
      navegadorLang && ['es', 'en', 'it', 'de', 'fr'].includes(navegadorLang)
        ? navegadorLang
        : 'es';

    this.cambiarIdioma(idiomaUsuario);
  }

  cargarTraducciones(idioma: string) {
    return this.translate.getTranslation(idioma).toPromise();
  }

  getTranslateService() {
    return this.translate;
  }
}