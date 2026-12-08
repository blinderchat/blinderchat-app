import { Injectable } from '@angular/core';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { AlertController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';

interface NotificacionesPlugin {
  estado(): Promise<{ activadas: boolean }>;
  abrirAjustes(): Promise<void>;
}

const Notificaciones = registerPlugin<NotificacionesPlugin>('Notificaciones');

// Como mucho un aviso de "activa las notificaciones" al día.
const CLAVE_ULTIMO_AVISO = 'aviso_notificaciones_ts';
const UN_DIA = 24 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class NotificacionesSistemaService {

  private avisando = false;

  constructor(
    private alertCtrl: AlertController,
    private translate: TranslateService
  ) {}

  // Quita de la barra de notificaciones del móvil los avisos ya vistos
  // (al abrir la lista de chats, una conversación, los grupos o Infosupport).
  public limpiar(): void {
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    PushNotifications.removeAllDeliveredNotifications().catch(() => { /* sin permiso: nada que quitar */ });
  }

  // Al abrir la app: Android pide el permiso de notificaciones (solo pregunta
  // si el usuario aún no ha respondido).
  public async pedirPermiso(): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    try {
      const actual = await PushNotifications.checkPermissions();
      if (actual.receive === 'prompt' || actual.receive === 'prompt-with-rationale') {
        await PushNotifications.requestPermissions();
      }
    } catch { /* sin push en este dispositivo */ }
  }

  // Con la sesión iniciada: si las notificaciones están desactivadas, se avisa
  // (una vez al día) con un botón que lleva a activarlas.
  public async comprobarYAvisar(): Promise<void> {
    if (!Capacitor.isNativePlatform() || this.avisando) {
      return;
    }
    if (await this.activadas()) {
      return;
    }
    const ultimo = Number(localStorage.getItem(CLAVE_ULTIMO_AVISO) || 0);
    if (Date.now() - ultimo < UN_DIA) {
      return;
    }
    this.avisando = true;
    localStorage.setItem(CLAVE_ULTIMO_AVISO, String(Date.now()));

    const alerta = await this.alertCtrl.create({
      header: this.translate.instant('pn-titulo'),
      message: this.translate.instant('pn-texto'),
      backdropDismiss: false,
      buttons: [
        { text: this.translate.instant('pn-ahora-no'), role: 'cancel' },
        { text: this.translate.instant('pn-activar'), role: 'activar' },
      ],
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    this.avisando = false;
    if (role === 'activar') {
      await this.activar();
    }
  }

  private async activadas(): Promise<boolean> {
    try {
      return (await Notificaciones.estado()).activadas;
    } catch {
      try {
        return (await PushNotifications.checkPermissions()).receive === 'granted';
      } catch {
        return true;
      }
    }
  }

  // Si Android aún deja preguntar, se pregunta; si no, se abren los ajustes.
  private async activar(): Promise<void> {
    try {
      const actual = await PushNotifications.checkPermissions();
      if (actual.receive === 'prompt' || actual.receive === 'prompt-with-rationale') {
        const respuesta = await PushNotifications.requestPermissions();
        if (respuesta.receive === 'granted' && await this.activadas()) {
          return;
        }
      }
    } catch { /* se abren los ajustes */ }
    try {
      await Notificaciones.abrirAjustes();
    } catch { /* sin ajustes */ }
  }
}
