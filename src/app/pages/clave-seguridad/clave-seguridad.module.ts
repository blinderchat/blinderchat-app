import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';

import { IonicModule } from '@ionic/angular';

import { ClaveSeguridadPageRoutingModule } from './clave-seguridad-routing.module';

import { ClaveSeguridadPage } from './clave-seguridad.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    TranslateModule,
    ClaveSeguridadPageRoutingModule
  ],
  declarations: [ClaveSeguridadPage]
})
export class ClaveSeguridadPageModule {}