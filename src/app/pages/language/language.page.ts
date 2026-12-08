import { Component, OnInit } from '@angular/core';
import { TraduccionService } from '../../traduccion.service';
import { NavController } from '@ionic/angular';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-language',
  templateUrl: './language.page.html',
  styleUrls: ['./language.page.scss'],
})
export class LanguagePage implements OnInit {

  idioma = '';

  // Cada idioma con su nombre propio y en inglés debajo.
  public readonly idiomas = [
    { codigo: 'es', nombre: 'Español', ingles: 'Spanish', bandera: 'assets/imgs/espania.png' },
    { codigo: 'en', nombre: 'English', ingles: 'English', bandera: 'assets/imgs/ingles.png' },
    { codigo: 'fr', nombre: 'Français', ingles: 'French', bandera: 'assets/imgs/frances.png' },
    { codigo: 'de', nombre: 'Deutsch', ingles: 'German', bandera: 'assets/imgs/aleman.png' },
    { codigo: 'it', nombre: 'Italiano', ingles: 'Italian', bandera: 'assets/imgs/italiano.png' },
  ];

  constructor(
    private traduccionService: TraduccionService,
    private navCtrl: NavController,
    public utilities: UtilitiesService,
  ) { }

  ngOnInit() {
    this.idioma = this.traduccionService.getTranslateService().currentLang || '';
  }

  seleccionarIdioma(idiomaSeleccionado: string) {
    // Siempre queda uno elegido (antes se podía desmarcar y quedarse sin idioma).
    this.idioma = idiomaSeleccionado;
    this.traduccionService.cambiarIdioma(idiomaSeleccionado);
  }

  redirect() {
    if (this.idioma) {
      this.navCtrl.navigateForward('/bienvenida');
    }
  }
}
