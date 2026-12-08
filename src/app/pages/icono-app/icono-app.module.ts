import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { IconoAppPageRoutingModule } from './icono-app-routing.module';

import { IconoAppPage } from './icono-app.page';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    IconoAppPageRoutingModule,
    TranslateModule.forChild()
  ],
  declarations: [IconoAppPage]
})
export class IconoAppPageModule {}
