import { Component, OnInit } from '@angular/core';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { ApiService } from 'src/app/services/api.service';
import { E2eeNativeService } from 'src/app/services/e2ee-native.service';

@Component({
  selector: 'app-actualizacion',
  templateUrl: './actualizacion.page.html',
  styleUrls: ['./actualizacion.page.scss'],
})
export class ActualizacionPage implements OnInit {

  public configuracionActualizacion: any;

  constructor(
    public utilities: UtilitiesService,
    private api: ApiService,
    private e2eeNative: E2eeNativeService
  ) { }

  ngOnInit(): void {
    this.api.getEntity('configuracion-actualizacion').subscribe(
      (respuesta) => {
        this.configuracionActualizacion = respuesta;
        console.log('Configuración de actualización:', respuesta);
      },
      (error) => {
        console.error('Error al obtener configuración de actualización:', error);
      }
    );
  }

  /**
   * Diagnóstico E2EE seguro.
   * No imprime las claves públicas completas ni la cuenta criptográfica.
   */
  public async diagnosticoIdentidadE2ee(): Promise<void> {
    try {
      const account = await this.e2eeNative.restoreAccount();

      const identityFingerprint = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(account.identityKey)
      );

      const fingerprint = Array.from(
        new Uint8Array(identityFingerprint)
      )
        .map(byte => byte.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 16);

      const diagnostico = {
        accountRestored: !!account.identityKey,
        identityFingerprint: fingerprint,
        oneTimeKeyCount: account.keys.oneTimeKeys?.length ?? 0,
        fallbackKeyCount: account.keys.fallbackKey?.length ?? 0,
      };

      console.log('E2EE DIAGNOSTIC', JSON.stringify(diagnostico));

    } catch (error) {
      console.error('E2EE DIAGNOSTIC ERROR', error);
    }
  }

  /**
   * Prueba manual de una sesión entrante.
   * Requiere una identidad y dos mensajes cifrados compatibles.
   */
  public async probarE2eeInbound(): Promise<void> {
    try {
      const theirIdentityKey =
        window.prompt('Identity key del emisor') ?? '';

      const firstCiphertext =
        window.prompt('Ciphertext del primer mensaje') ?? '';

      const secondCiphertext =
        window.prompt('Ciphertext del segundo mensaje') ?? '';

      if (!theirIdentityKey || !firstCiphertext || !secondCiphertext) {
        console.log('E2EE ROUNDTRIP: faltan datos');
        return;
      }

      const first = await this.e2eeNative.createInboundSession({
        theirIdentityKey,
        messageType: 0,
        ciphertext: firstCiphertext,
      });

      console.log('E2EE ROUNDTRIP FIRST OK', JSON.stringify({
        sessionId: first.sessionId,
        messageType: first.messageType,
        hasPlaintext: typeof first.plaintext === 'string',
        hasSessionPickle: !!first.sessionPickle,
        hasAccountPickle: !!first.accountPickle,
      }));

      const second = await this.e2eeNative.decryptWithSession({
        sessionId: first.sessionId,
        messageType: 0,
        ciphertext: secondCiphertext,
      });

      console.log('E2EE ROUNDTRIP SECOND OK', JSON.stringify({
        hasPlaintext: typeof second.plaintext === 'string',
        hasSessionPickle: !!second.sessionPickle,
      }));

    } catch (error) {
      console.error('E2EE ROUNDTRIP ERROR', error);
    }
  }

  public abrirActualizacion(): void {
    if (this.configuracionActualizacion?.url) {
      window.open(this.configuracionActualizacion.url, '_system');
    }
  }

}