import { Component, OnInit } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { TraduccionService } from '../../traduccion.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-idiomas',
  templateUrl: './idiomas.page.html',
  styleUrls: ['./idiomas.page.scss'],
})
export class IdiomasPage implements OnInit {

  idiomas = [
    {
      imagen: 'assets/imgs/espania.png',
      codigoIdioma: 'es',
      nombre: 'Español',
      checked: false
    },
    {
      imagen: 'assets/imgs/ingles.png',
      codigoIdioma: 'en',
      nombre: 'English',
      checked: false
    },
    {
      imagen: 'assets/imgs/italiano.png',
      codigoIdioma: 'it',
      nombre: 'Italiano',
      checked: false
    },
    {
      imagen: 'assets/imgs/aleman.png',
      codigoIdioma: 'de',
      nombre: 'Deutsch',
      checked: false
    },
    {
      imagen: 'assets/imgs/frances.png',
      codigoIdioma: 'fr',
      nombre: 'Français',
      checked: false
    },
  ];

  idiomaSeleccionado: any; // Variable para almacenar el idioma seleccionado

  constructor(
    private translateService: TranslateService,
    public traduccionService: TraduccionService,
    public utilities: UtilitiesService,
  ) { }

  idioma: string;

  ngOnInit() {
    console.log("Pantalla 'idiomas'")
    this.idioma = this.traduccionService.getTranslateService().currentLang;
    this.idiomaSeleccionado = this.idiomas.find(idioma => idioma.codigoIdioma === this.idioma);

    // Itera a través de los idiomas
    for (let idioma of this.idiomas) {
      // Compara si el idioma actual de la app es igual al iterado
      if (this.idioma === idioma.codigoIdioma) {
        // Si son iguales, establece la propiedad 'checked' en true
        idioma.checked = true;
      } else {
        // Si no son iguales, establece la propiedad 'checked' en false
        idioma.checked = false;
      }
    }

    console.log(this.idiomas);
  }
  
  seleccionarIdioma(idiomaSeleccionado: string) {
    // Deselecciona todos los idiomas
    for (let idioma of this.idiomas) {
      idioma.checked = false;
    }
  
    if (this.idioma === idiomaSeleccionado) {
      this.idioma = ''; // Deselecciona el idioma si ya está seleccionado
    } else {
      // Establece el idioma seleccionado y marca su casilla como seleccionada
      this.idioma = idiomaSeleccionado;
      const idiomaSeleccionadoObj = this.idiomas.find(idioma => idioma.codigoIdioma === idiomaSeleccionado);
      if (idiomaSeleccionadoObj) {
        idiomaSeleccionadoObj.checked = true;
      }
      
      console.log(this.idioma);
  
      // Actualiza el idioma en el servicio de traducción
      this.traduccionService.cambiarIdioma(idiomaSeleccionado);
    }
  }
   /* seleccionarIdioma(idiomaSeleccionado: string) {
    if (this.idioma === idiomaSeleccionado) {
      this.idioma = ''; // Deselecciona el idioma si ya está seleccionado
    } else {
      this.idioma = idiomaSeleccionado; // Establece el idioma seleccionado
      console.log(this.idioma);

      // Actualiza el idioma en el servicio de traducción
      this.traduccionService.cambiarIdioma(idiomaSeleccionado);
    }
  } */
}