import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, from } from 'rxjs';
import { switchMap, map } from 'rxjs/operators';
import { App } from '@capacitor/app';
import { Plugins } from '@capacitor/core';

const { UpdatePlugin } = Plugins;

@Injectable({
  providedIn: 'root'
})
export class UpdateService {

  private versionUrl = 'https://159.69.151.52/updates/version.json?v=12';

  constructor(private http: HttpClient) {}

  public comprobarActualizacion(): Observable<any> {

    return from(App.getInfo()).pipe(

      switchMap((info: any) => {

        console.log('INFO APP:', info);

        return this.http.get(this.versionUrl).pipe(

          map((versionServidor: any) => {

            console.log(
              'VERSION SERVIDOR JSON:',
              JSON.stringify(versionServidor)
            );

            console.log(
              'VERSION INSTALADA:',
              info.version
            );

            console.log(
              'BUILD INSTALADO:',
              info.build
            );

            const versionInstalada = Number(info.build);
            const versionDisponible = Number(
              versionServidor.versionCode
            );

            return {
              ...versionServidor,
              versionInstalada: versionInstalada,
              hayActualizacion:
                versionDisponible > versionInstalada
            };

          })

        );

      })

    );

  }

  public abrirApk(rutaArchivo: string): Promise<any> {

    console.log(
      'ABRIENDO APK:',
      rutaArchivo
    );

    return UpdatePlugin['abrirApk']({
      rutaArchivo: rutaArchivo
    });

  }

}