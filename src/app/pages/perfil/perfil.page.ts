import { Component, OnInit } from '@angular/core';
import { CAMUFLAJE_DISPONIBLE, RUTA_ICONO } from 'src/app/funciones-camuflaje';
import { ApiService } from 'src/app/services/api.service';
import { User } from 'src/app/models/User';
import { NavController, ModalController, AlertController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-perfil',
  templateUrl: './perfil.page.html',
  styleUrls: ['./perfil.page.scss'],
})
export class PerfilPage implements OnInit {

  // Icono de la app (camuflaje): solo en Android
  extrasAndroid = CAMUFLAJE_DISPONIBLE;
  rutaExtra = RUTA_ICONO;

  public usuario: User;
  nombreUsuario: any;
  // null = sin comprobar; false = aún no tiene palabras de recuperación.
  public tienePalabras: boolean | null = null;
  constructor(
    public apiService: ApiService,
    private navCtrl: NavController,
    public utilities: UtilitiesService,
    private alertCtrl: AlertController,
    private translate: TranslateService,
  ) { }

  ngOnInit() {
    this.obtenerUser();
  }

  ionViewWillEnter() {
    this.apiService.getEntity('palabras-recuperacion').subscribe(
      (r: any) => this.tienePalabras = !!r?.tiene,
      () => this.tienePalabras = null
    );
  }

  obtenerUser() {
    this.apiService.getEntity('user').subscribe(
      (resultado: any) => {
        // Hacer algo con los resultados, por ejemplo, mostrarlos en la consola
        this.usuario = resultado;
        this.nombreUsuario = this.usuario.nombre_usuario;
        console.log('Usuario logueado: ', this.nombreUsuario);
        //this.utilities.dismissLoading();
        // Aquí puedes procesar los resultados y mostrarlos en tu aplicación
      }
    );
  }

  // Frase de estado: la ven tus contactos en Chats, a continuación de tu nombre.
  async editarEstado() {
    const t = (k: string) => this.translate.instant(k);
    const actual = this.usuario?.['estado'] || '';
    const botones: any[] = [{ text: t('grupos-cancelar'), role: 'cancel' }];
    if (actual) {
      botones.push({ text: t('es-quitar'), handler: () => { this.guardarEstado(''); } });
    }
    botones.push({ text: t('es-guardar'), handler: (d: any) => { this.guardarEstado(d?.estado || ''); } });

    const alerta = await this.alertCtrl.create({
      header: t('es-estado'),
      message: t('es-explica'),
      inputs: [{
        name: 'estado',
        type: 'text',
        value: actual,
        placeholder: t('es-ejemplo'),
        attributes: { maxlength: 60, autocapitalize: 'sentences' }
      }],
      buttons: botones
    });
    await alerta.present();
  }

  private guardarEstado(texto: string) {
    const estado = texto.trim().slice(0, 60);
    this.apiService.addEntity('estado', { estado }).subscribe(
      (r: any) => {
        if (this.usuario) {
          this.usuario['estado'] = r?.estado ?? (estado || null);
        }
        this.utilities.showToast(this.translate.instant(estado ? 'es-guardado' : 'es-quitado'));
      },
      () => this.utilities.showToast(this.translate.instant('es-error'))
    );
  }

  navigateToEditarPerfil() {
    this.navCtrl.navigateForward('/editar-perfil', {
      state: {
        usuario: this.usuario,
        nombre_usuario: this.nombreUsuario
      }
    });
  }

}
