import { Injectable } from '@angular/core';
import { AlertController, ModalController, NavController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { ApiService } from './api.service';
import { UtilitiesService } from './utilities.service';
import { ModalReporteUsuarioPage } from '../pages/modal-reporte-usuario/modal-reporte-usuario.page';

// Bloquear y denunciar usuarios (norma 1.2 de Apple: contenido de usuarios).
// Al bloquear, el servidor crea también una denuncia para que el equipo la revise,
// y el chat desaparece de la lista al momento.
@Injectable({ providedIn: 'root' })
export class ModeracionService {

  constructor(
    private api: ApiService,
    private alertCtrl: AlertController,
    private modalCtrl: ModalController,
    private navCtrl: NavController,
    private translate: TranslateService,
    private utilities: UtilitiesService,
  ) { }

  async denunciar(idUsuario: number): Promise<void> {
    if (!idUsuario) {
      return;
    }
    const modal = await this.modalCtrl.create({
      component: ModalReporteUsuarioPage,
      cssClass: 'modal-reporte',
      componentProps: { idUsuario },
    });
    await modal.present();
  }

  async bloquear(idUsuario: number): Promise<void> {
    if (!idUsuario) {
      return;
    }
    const t = (k: string) => this.translate.instant(k);
    const alerta = await this.alertCtrl.create({
      header: t('mod-bloquear-titulo'),
      message: t('mod-bloquear-texto'),
      buttons: [
        { text: t('mod-cancelar'), role: 'cancel' },
        { text: t('mod-bloquear-ok'), role: 'destructive' },
      ],
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    if (role !== 'destructive') {
      return;
    }

    this.api.addEntity(`bloquear-usuario/${idUsuario}`, {}).subscribe({
      next: () => {
        this.utilities.showToast(t('mod-bloqueado'));
        this.navCtrl.navigateRoot('/chats');
      },
      error: (error) => {
        if (error?.status === 400) {
          this.utilities.showToast(t('mod-ya-bloqueado'));
          this.navCtrl.navigateRoot('/chats');
          return;
        }
        this.utilities.showToast(t('mod-error'));
      },
    });
  }
}
