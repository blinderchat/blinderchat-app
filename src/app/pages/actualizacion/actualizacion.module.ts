import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { ActualizacionPageRoutingModule } from './actualizacion-routing.module';

import { ActualizacionPage } from './actualizacion.page';

import { TranslateModule } from '@ngx-translate/core';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    TranslateModule,
    ActualizacionPageRoutingModule
  ],
  declarations: [ActualizacionPage]
})
export class ActualizacionPageModule {}
