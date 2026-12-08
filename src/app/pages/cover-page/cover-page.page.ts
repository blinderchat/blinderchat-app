import { Component, OnInit } from '@angular/core';
import { NavController } from '@ionic/angular';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-cover-page',
  templateUrl: './cover-page.page.html',
  styleUrls: ['./cover-page.page.scss'],
})
export class CoverPagePage implements OnInit {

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
