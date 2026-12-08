import { Component } from '@angular/core';
import { NavController, Platform } from '@ionic/angular';

// Términos de uso (EULA). Se abren desde el registro, el login y Opciones.
@Component({
  selector: 'app-algunos-puntos',
  templateUrl: './algunos-puntos.page.html',
  styleUrls: ['./algunos-puntos.page.scss'],
})
export class AlgunosPuntosPage {
  readonly puntos = ['tu-p1', 'tu-p2', 'tu-p3', 'tu-p4', 'tu-p5'];
  readonly ios: boolean;

  constructor(private navCtrl: NavController, platform: Platform) {
    this.ios = platform.is('ios');
  }

  volver() {
    this.navCtrl.back();
  }
}
