import { Component, OnInit } from '@angular/core';
import { NavController } from '@ionic/angular';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-bienvenida',
  templateUrl: './bienvenida.page.html',
  styleUrls: ['./bienvenida.page.scss'],
})
export class BienvenidaPage implements OnInit {

  constructor(
    private navCtrl : NavController,
    public utilities: UtilitiesService,
  ) { }

  ngOnInit() {
  }

  redirect(){
    this.navCtrl.navigateForward('/login');
  }

}
