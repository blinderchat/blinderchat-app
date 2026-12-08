import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';


import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { EditarContacto2PageRoutingModule } from './editar-contacto2-routing.module';

import { EditarContacto2Page } from './editar-contacto2.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    TranslateModule,
    ReactiveFormsModule,
    EditarContacto2PageRoutingModule
  ],
  declarations: [EditarContacto2Page]
})
export class EditarContacto2PageModule {}

