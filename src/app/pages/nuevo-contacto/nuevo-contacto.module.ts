import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { NuevoContactoPageRoutingModule } from './nuevo-contacto-routing.module';
import { NuevoContactoPage } from './nuevo-contacto.page';

// Importa las bibliotecas de traducción y el cargador de traducción
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';
import { HttpClient, HttpClientModule } from '@angular/common/http';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    NuevoContactoPageRoutingModule,
    HttpClientModule, // Importa el módulo HttpClientModule para hacer solicitudes HTTP
    TranslateModule.forChild()
  ],
  declarations: [NuevoContactoPage],
})
export class NuevoContactoPageModule {}

// Función para configurar el cargador de traducción
export function HttpLoaderFactory(http: HttpClient) {
  return new TranslateHttpLoader(http, './assets/i18n/', '.json');
}