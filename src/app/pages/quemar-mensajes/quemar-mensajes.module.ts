import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { QuemarMensajesPageRoutingModule } from './quemar-mensajes-routing.module';

import { QuemarMensajesPage } from './quemar-mensajes.page';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    QuemarMensajesPageRoutingModule,
    TranslateModule.forChild()
  ],
  declarations: [QuemarMensajesPage]
})
export class QuemarMensajesPageModule {}
