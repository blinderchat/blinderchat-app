import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { PalabrasRecuperacionPageRoutingModule } from './palabras-recuperacion-routing.module';

import { PalabrasRecuperacionPage } from './palabras-recuperacion.page';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    PalabrasRecuperacionPageRoutingModule,
    TranslateModule.forChild()
  ],
  declarations: [PalabrasRecuperacionPage]
})
export class PalabrasRecuperacionPageModule {}
