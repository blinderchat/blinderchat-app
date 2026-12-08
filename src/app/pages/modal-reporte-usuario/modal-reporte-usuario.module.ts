import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { ModalReporteUsuarioPageRoutingModule } from './modal-reporte-usuario-routing.module';

import { ModalReporteUsuarioPage } from './modal-reporte-usuario.page';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';
import { HttpClient, HttpClientModule } from '@angular/common/http';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    ModalReporteUsuarioPageRoutingModule,
    HttpClientModule, // Importa el módulo HttpClientModule para hacer solicitudes HTTP
    TranslateModule.forChild()
  ],
  declarations: [ModalReporteUsuarioPage]
})
export class ModalReporteUsuarioPageModule {}

// Función para configurar el cargador de traducción
export function HttpLoaderFactory(http: HttpClient) {
  return new TranslateHttpLoader(http, './assets/i18n/', '.json');
}