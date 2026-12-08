import { Component, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { AuthenticationService } from 'src/app/services/authentication.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-clave-seguridad',
  templateUrl: './clave-seguridad.page.html',
  styleUrls: ['./clave-seguridad.page.scss'],
})
export class ClaveSeguridadPage implements OnInit {

  public readonly casillas = [0, 1, 2, 3, 4, 5];

  // PIN de seguridad: guardado y formulario abierto
  public pinActivo = false;
  public editandoPin = false;
  public pin = '';
  public pin2 = '';

  // PIN de pánico (solo funciona con el PIN de seguridad activo:
  // se escribe en la pantalla de bloqueo)
  public panicoActivo = false;
  public editandoPanico = false;
  public panico = '';
  public panico2 = '';

  public guardando = false;

  constructor(
    private auth: AuthenticationService,
    public utilities: UtilitiesService,
    private alertCtrl: AlertController,
    private translate: TranslateService
  ) {}

  async ngOnInit() {
    this.pinActivo = await this.auth.isSecurityPinEnabled();
    this.panicoActivo = this.pinActivo && await this.auth.isPanicPinEnabled();
  }

  public soloNumeros(valor: string): string {
    return String(valor || '').replace(/\D/g, '').slice(0, 6);
  }

  private t(clave: string): string {
    return this.translate.instant(clave);
  }

  private async confirmar(mensaje: string): Promise<boolean> {
    const alerta = await this.alertCtrl.create({
      message: mensaje,
      buttons: [
        { text: this.t('cancelar'), role: 'cancel' },
        { text: this.t('cs-desactivar'), role: 'destructive' },
      ],
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    return role === 'destructive';
  }

  // ============================================================
  // PIN DE SEGURIDAD
  // ============================================================

  public async alternarPin(activar: boolean): Promise<void> {
    if (activar) {
      if (!this.pinActivo) {
        this.abrirFormPin();
      }
      return;
    }

    if (!this.pinActivo) {
      this.cancelarPin();
      return;
    }

    if (!await this.confirmar(this.t('cs-confirmar-desactivar'))) {
      // Volver a dejar el interruptor encendido
      this.pinActivo = false;
      setTimeout(() => this.pinActivo = true);
      return;
    }

    // Sin pantalla de bloqueo el PIN de pánico no sirve: se apaga también.
    await this.auth.disableSecurityPin();
    await this.auth.disablePanicPin();
    this.pinActivo = false;
    this.panicoActivo = false;
    this.cancelarPin();
    this.cancelarPanico();
    this.utilities.showToast(this.t('cs-pin-desactivado'));
  }

  public abrirFormPin(): void {
    this.pin = '';
    this.pin2 = '';
    this.editandoPin = true;
  }

  public cancelarPin(): void {
    this.editandoPin = false;
    this.pin = '';
    this.pin2 = '';
  }

  public async guardarPin(): Promise<void> {
    if (!/^\d{6}$/.test(this.pin)) {
      this.utilities.showToast(this.t('cs-error-6'));
      return;
    }
    if (this.pin !== this.pin2) {
      this.utilities.showToast(this.t('cs-error-coinciden'));
      this.pin2 = '';
      return;
    }
    if (this.panicoActivo && await this.auth.verifyPanicPin(this.pin)) {
      this.utilities.showToast(this.t('cs-error-igual-panico'));
      return;
    }

    this.guardando = true;
    await this.auth.saveSecurityPin(this.pin);
    this.guardando = false;

    this.pinActivo = true;
    this.cancelarPin();
    this.utilities.showToast(this.t('cs-pin-guardado'));
  }

  // ============================================================
  // PIN DE PÁNICO
  // ============================================================

  public async alternarPanico(activar: boolean): Promise<void> {
    if (activar) {
      if (!this.panicoActivo) {
        this.abrirFormPanico();
      }
      return;
    }

    if (!this.panicoActivo) {
      this.cancelarPanico();
      return;
    }

    if (!await this.confirmar(this.t('cs-confirmar-desactivar-panico'))) {
      this.panicoActivo = false;
      setTimeout(() => this.panicoActivo = true);
      return;
    }

    await this.auth.disablePanicPin();
    this.panicoActivo = false;
    this.cancelarPanico();
    this.utilities.showToast(this.t('cs-panico-desactivado'));
  }

  public abrirFormPanico(): void {
    this.panico = '';
    this.panico2 = '';
    this.editandoPanico = true;
  }

  public cancelarPanico(): void {
    this.editandoPanico = false;
    this.panico = '';
    this.panico2 = '';
  }

  public async guardarPanico(): Promise<void> {
    if (!this.pinActivo) {
      this.utilities.showToast(this.t('cs-panico-requiere'));
      return;
    }
    if (!/^\d{6}$/.test(this.panico)) {
      this.utilities.showToast(this.t('cs-error-6'));
      return;
    }
    if (this.panico !== this.panico2) {
      this.utilities.showToast(this.t('cs-error-coinciden'));
      this.panico2 = '';
      return;
    }
    // Se compara con el PIN guardado (antes se comparaba con un campo ya vacío).
    if (await this.auth.verifySecurityPin(this.panico)) {
      this.utilities.showToast(this.t('cs-error-igual-seguridad'));
      return;
    }

    this.guardando = true;
    await this.auth.savePanicPin(this.panico);
    this.guardando = false;

    this.panicoActivo = true;
    this.cancelarPanico();
    this.utilities.showToast(this.t('cs-panico-guardado'));
  }
}
