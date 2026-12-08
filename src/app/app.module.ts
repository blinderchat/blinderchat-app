import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { RouteReuseStrategy } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { IonicModule, IonicRouteStrategy } from '@ionic/angular';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { HttpClientModule, HTTP_INTERCEPTORS } from '@angular/common/http';
import { BloqueoInterceptor } from './services/bloqueo.interceptor';
import { DatosAppInterceptor } from './services/datos-app.interceptor';
import { IonicStorageModule, Storage } from '@ionic/storage-angular';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core'; // Importa TranslateModule y TranslateLoader
import { TranslateHttpLoader } from '@ngx-translate/http-loader'; // Importa TranslateHttpLoader
import { HttpClient } from '@angular/common/http'; // Importa HttpClient
import { Stripe } from '@awesome-cordova-plugins/stripe/ngx';
import { Media } from '@ionic-native/media/ngx';
import { File } from '@ionic-native/file/ngx';
import { FileTransfer, FileTransferObject } from '@ionic-native/file-transfer/ngx';

// Función para cargar traducciones desde archivos JSON
export function HttpLoaderFactory(http: HttpClient) {
  return new TranslateHttpLoader(http, './assets/i18n/', '.json');
}

@NgModule({
  declarations: [AppComponent],
  imports: [
    BrowserModule, 
    FormsModule,
    IonicModule.forRoot({ mode: 'md', swipeBackEnabled: true }), 
    AppRoutingModule,
    HttpClientModule,
    IonicStorageModule.forRoot(),
    TranslateModule.forRoot({
      loader: {
        provide: TranslateLoader,
        useFactory: HttpLoaderFactory, // Usa la función de carga de traducciones
        deps: [HttpClient], // Dependencia de HttpClient
      },
    }),
  ],
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    { provide: HTTP_INTERCEPTORS, useClass: BloqueoInterceptor, multi: true },
    { provide: HTTP_INTERCEPTORS, useClass: DatosAppInterceptor, multi: true },
    Stripe, 
    Media,
    File,
    FileTransfer,
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}


