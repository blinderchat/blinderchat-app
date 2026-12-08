import { EntregaService } from './services/entrega.service';
import { Capacitor } from '@capacitor/core';
import { CuentaBloqueadaService } from './services/cuenta-bloqueada.service';
import { CamuflajeService } from './services/camuflaje.service';
import { NotificacionesSistemaService } from './services/notificaciones-sistema.service';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener } from '@angular/core';
import { NavController, Platform, ToastController } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { chatActivo } from './services/chat-activo';
import { TraduccionService } from './traduccion.service';
import { Storage } from '@ionic/storage-angular';
import { User } from './models/User';
import { ApiService } from './services/api.service';
import { AuthenticationService } from './services/authentication.service';
import { E2eeNativeService } from './services/e2ee-native.service';
import { UtilitiesService } from './services/utilities.service';
import {
  ActionPerformed,
  PushNotifications,
  Token,
} from '@capacitor/push-notifications';
import { NotificacionesNuevasService } from './services/notificaciones-nuevas.service';
import { environment } from 'src/environments/environment';
import { Stripe } from '@awesome-cordova-plugins/stripe/ngx';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
})
export class AppComponent {

  private seguridadTimer: any;
  private seguridadBloqueada = false;

  user: User;
  idChat: number;
  public isLoading: boolean = true;

  public appPages = [
    {
      title: 'Inicio',
      url: '/home',
      icon: 'home'
    },
    {
      title: 'Perfil',
      url: '/profile',
      icon: 'person'
    },
    {
      title: 'Chats',
      url: '/chats',
      icon: 'chatboxes'
    }
  ];

  constructor(
    private platform: Platform,
    private apiService: ApiService,
    private auth: AuthenticationService,
    private e2eeNative: E2eeNativeService,
    private navCtrl: NavController,
    private storage: Storage,
    private utilities: UtilitiesService,
    private notificationsService: NotificacionesNuevasService,
    private stripe: Stripe,
    private traduccionService: TraduccionService,
    private acceso: CamuflajeService,
    public bloqueo: CuentaBloqueadaService,
    private notifSistema: NotificacionesSistemaService,
    private toastCtrl: ToastController,
    private translate: TranslateService,
    private entrega: EntregaService
  ) {

    // Al volver a la app: los mensajes que esperaban pasan a "entregado" (✓).
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        this.entrega.avisar(true);
      }
    });

    // Modo calculadora: si la app pasa más de 30 s en segundo plano, al volver
    // se enseña la calculadora (no salta al hacer una foto o elegir un archivo).
    let ocultaDesde = 0;
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden) {
        ocultaDesde = Date.now();
        return;
      }
      const tiempoFuera = ocultaDesde ? Date.now() - ocultaDesde : 0;
      ocultaDesde = 0;
      if (tiempoFuera > 30000 && !this.seguridadBloqueada && await this.acceso.activo()) {
        this.seguridadBloqueada = true;
        this.acceso.mostrar(await this.destinoAlVolver());
      }
    });

    window.addEventListener('seguridad-desbloqueada', () => {
      this.seguridadBloqueada = false;
      this.iniciarTemporizadorSeguridad();
    });

  }

  public ngOnInit() {
    // Estilos propios del iPhone (cabeceras, teclado del chat...).
    if (Capacitor.getPlatform() === 'ios') {
      document.body.classList.add('plataforma-ios');
    }


    // Recién instalada: Android pregunta ya si se permiten las notificaciones.
    this.notifSistema.pedirPermiso();

  

    this.auth.authenticationState.subscribe(async token => {

      console.log('[DIAG] authenticationState:', JSON.stringify(token));
    console.log('[DIAG] sessionChecked:', this.auth.sessionChecked);
    console.log('[DIAG] isLoading:', this.isLoading);
if (token === '' && !this.auth.sessionChecked) {
        return;
      }

      if (token != 'logout' && token != '') {

        this.pushNotifications();

        this.apiService.setTokenToHeaders(token);

        try {
          const authenticatedUser: any = await this.apiService.getEntity('user').toPromise();

          if (!authenticatedUser || !authenticatedUser.id) {
            throw new Error('No se pudo confirmar el usuario autenticado; se cancela el registro E2EE.');
          }

          console.log('[E2EE] Usuario autenticado confirmado:', authenticatedUser.id);

          const e2eeDevice = await this.e2eeNative.buildDeviceRegistration();
          await this.apiService.registerE2eeDevice(e2eeDevice).toPromise();
          // Mark one-time keys as published only after successful registration.
          await this.e2eeNative.markKeysAsPublished();
          console.log('E2EE DEVICE REGISTERED', e2eeDevice.device_id);
        } catch (e2eeError) {
          console.error('E2EE DEVICE REGISTRATION ERROR', e2eeError);
        }

        const destino = (await this.auth.isSecurityPinEnabled()) ? 'bloqueo-seguridad' : 'chats';

        // Mientras tanto la cuenta ha resultado bloqueada o se ha cerrado la sesión: no entrar.
        if (this.bloqueo.aviso.value || this.auth.isAuthenticated() !== token) {
          this.isLoading = false;
          return;
        }

        if (await this.acceso.activo()) {
          this.seguridadBloqueada = true;
          this.acceso.mostrar(destino);
          this.isLoading = false;
        } else {
          this.navCtrl.navigateRoot(destino).then(() => {
            this.isLoading = false;
            // Notificaciones desactivadas: aviso con botón para activarlas.
            setTimeout(() => this.notifSistema.comprobarYAvisar(), 1500);
            // Lo que llegó mientras el móvil estaba apagado o sin internet: ✓.
            this.entrega.avisar(true);
          });
        }

      } else if (token == 'logout') {

        if (await this.acceso.activo()) {
          this.acceso.mostrar('language');
          this.isLoading = false;
          return;
        }

        this.navCtrl.navigateRoot('language').then(() => {
          console.log('[DIAG] Navegación a language completada');
          this.isLoading = false;
          console.log('[DIAG] isLoading después:', this.isLoading);
        }).catch(error => {
          console.error('[DIAG] Error navegando a language:', error);
          this.isLoading = false;
        });

      } else {

        if (await this.acceso.activo()) {
          this.acceso.mostrar('language');
          this.isLoading = false;
          return;
        }

        this.navCtrl.navigateRoot('language').then(() => {
          console.log('[DIAG] Navegación a language completada');
          this.isLoading = false;
          console.log('[DIAG] isLoading después:', this.isLoading);
        }).catch(error => {
          console.error('[DIAG] Error navegando a language:', error);
          this.isLoading = false;
        });
        console.log("primera vez");

      }

    });

    if (this.platform.is('cordova')) {
      this.platform.ready().then(() => {

      });
    }

    this.apiService.userChanges.subscribe((user: User) => {
      this.user = user;
    });
  }


  @HostListener('document:click')
  @HostListener('document:touchstart')
  @HostListener('document:keydown')
  detectarActividad() {

    if (!this.seguridadBloqueada) {
      this.registrarActividad();
    }

  }


  public pushNotifications() {

    console.log('pushNotifications');

    PushNotifications.requestPermissions().then(async result => {

      console.log('PushNotifications.requestPermissions');
      console.log(result);

      if (result.receive === 'granted') {

        const regId = await PushNotifications.register();

        console.log("Hola " + regId);

      } else {

        console.log("error de permisos");

      }

    });

    console.log("Antes del PushNotifications.addListener('registration')");

    PushNotifications.addListener(
      'registration',
      (token: Token) => {

        console.log("Antes del success");
        console.log('Push registration success, token: ' + token.value);

        this.apiService.guardarTokenDeRegistro(token.value).subscribe(
          (response) => {
            console.log("response", response);
          },
          (error) => {
            console.log("error guardarTokenDeRegistro", error);
          }
        );

      }
    );

    PushNotifications.addListener(
      'registrationError',
      (error: any) => {

        alert('Error en el registro: ' + JSON.stringify(error));

      }
    );

    // Aviso invisible del servidor: la otra persona ha destruido la conversación.
    // Se borra la copia local al momento y se avisa a la pantalla del chat si está abierta.
    // iPhone: los avisos invisibles (sin notificación) no llegan por
    // pushNotificationReceived; AppDelegate los reenvía como evento "avisoDatosIos".
    window.addEventListener('avisoDatosIos', (evento: any) => {
      const datos: any = {};
      for (const clave of ['tipo', 'chat_id', 'mensaje_id', 'es_grupo', 'nombre_grupo', 'soporte']) {
        if (evento?.[clave] !== undefined) {
          datos[clave] = String(evento[clave]);
        }
      }
      // Solo los invisibles (llevan "tipo"); los visibles ya llegan por la vía normal.
      if (datos.tipo) {
        this.alRecibirPush({ data: datos });
      }
    });

    PushNotifications.addListener('pushNotificationReceived', (n: any) => this.alRecibirPush(n));

    PushNotifications.addListener(
      'pushNotificationActionPerformed',
      (notification: ActionPerformed) => {

        const datos = notification.notification.data || {};

        if (datos.soporte === '1') {
          this.navCtrl.navigateForward('/support');
          return;
        }
        const chatId = Number(datos.chat_id || datos.id);

        if (!Number.isFinite(chatId) || chatId <= 0) {
          return;
        }

        // Grupo: se abre su chat con el nombre; individual: el chat busca sus datos.
        const state: any = datos.es_grupo === '1'
          ? { chat_id: chatId, grupo: { id: chatId, nombre: datos.nombre_grupo || 'Grupo' } }
          : { chat_id: chatId };

        this.navCtrl.navigateForward('/detalle-chat', { state });

      }
    );

  }


  // Aviso del servidor con la app abierta (visible o invisible).
  private async alRecibirPush(notificacion: any): Promise<void> {
    const datos = notificacion?.data || {};
    // Con la app abierta no sale la notificación del sistema: si es de otro
    // chat se avisa dentro de la app; si es del chat que está abierto, nada.
    if (notificacion?.title || notificacion?.body || (!datos.tipo && (datos.chat_id || datos.soporte === '1'))) {
      this.avisoDentroDeLaApp(datos);
    }
    // Aviso de un mensaje (visible o invisible): la lista y el chat abiertos
    // lo cargan en el momento, sin esperar a su siguiente consulta.
    if (datos.chat_id && datos.tipo !== 'chat_destruido' && datos.tipo !== 'mensaje_borrado') {
      // Le ha llegado con la app abierta: ✓ para quien lo envió.
      this.entrega.avisar(true);
      window.dispatchEvent(new CustomEvent('mensaje-nuevo', { detail: Number(datos.chat_id) }));
    }
    if (datos.tipo === 'mensaje_nuevo') {
      return;
    }
    // La otra persona ha eliminado un mensaje para todos.
    if (datos.tipo === 'mensaje_borrado') {
      const chatBorrado = Number(datos.chat_id);
      const mensajeBorrado = Number(datos.mensaje_id);
      try {
        await this.e2eeNative.olvidarMensaje(chatBorrado, mensajeBorrado);
      } catch { /* se poda en la siguiente comprobación */ }
      window.dispatchEvent(new CustomEvent('mensaje-borrado', { detail: { chat_id: chatBorrado, mensaje_id: mensajeBorrado } }));
      return;
    }
    if (datos.tipo === 'cuenta_bloqueada') {
      this.bloqueo.mostrar(datos);
      return;
    }
    if (datos.tipo !== 'chat_destruido') {
      return;
    }
    const chatId = Number(datos.chat_id);
    if (!Number.isFinite(chatId) || chatId <= 0) {
      return;
    }
    try {
      await this.e2eeNative.purgarChat(chatId);
    } catch (error) {
      console.error('No se pudo borrar la copia local del chat destruido', error);
    }
    window.dispatchEvent(new CustomEvent('chat-destruido', { detail: chatId }));
  }

  private avisoActual: HTMLIonToastElement | null = null;

  private async avisoDentroDeLaApp(datos: any): Promise<void> {
    const chatId = Number(datos.chat_id || datos.id) || 0;
    const esSoporte = datos.soporte === '1';
    if ((esSoporte && chatActivo.soporte) || (chatId > 0 && chatId === chatActivo.id)) {
      return;
    }

    const clave = esSoporte ? 'nb-soporte' : datos.es_grupo === '1' ? 'nb-mensaje-grupo' : 'nb-mensaje';
    Haptics.impact({ style: ImpactStyle.Light }).catch(() => { /* sin vibración */ });

    await this.avisoActual?.dismiss().catch(() => {});
    this.avisoActual = await this.toastCtrl.create({
      message: this.translate.instant(clave),
      icon: 'chatbubble-ellipses',
      position: 'top',
      duration: 4000,
      cssClass: 'aviso-mensaje',
      buttons: [{
        text: this.translate.instant('nb-abrir'),
        handler: () => this.abrirDesdeAviso(datos)
      }]
    });
    this.avisoActual.present();
  }

  private abrirDesdeAviso(datos: any): void {
    if (datos.soporte === '1') {
      this.navCtrl.navigateForward('/support');
      return;
    }
    const chatId = Number(datos.chat_id || datos.id);
    if (!Number.isFinite(chatId) || chatId <= 0) {
      return;
    }
    const state: any = datos.es_grupo === '1'
      ? { chat_id: chatId, grupo: { id: chatId, nombre: datos.nombre_grupo || 'Grupo' } }
      : { chat_id: chatId };
    this.navCtrl.navigateForward('/detalle-chat?r=' + Date.now(), { state });
  }

  public async prepararStripe() {

    const tokenStripe = await this.stripe.setPublishableKey(
      environment.stripePublishableKey
    );

    console.log("token stripe ", tokenStripe);

    let card = {
      number: '4242424242424242',
      expMonth: 12,
      expYear: 2024,
      cvc: '220'
    };

    this.stripe.createCardToken(card)
      .then(token => console.log(token.id))
      .catch(error => console.error(error));

  }


  private registrarActividad() {

    if (!this.seguridadBloqueada) {
      this.iniciarTemporizadorSeguridad();
    }

  }


  private iniciarTemporizadorSeguridad() {

    clearTimeout(this.seguridadTimer);

    this.seguridadTimer = setTimeout(async () => {

      const activada = await this.auth.isSecurityPinEnabled();
      const calculadora = await this.acceso.activo();

      if (!activada && !calculadora) {
        return;
      }

      // Solo con sesión iniciada (en el login no hay nada que esconder tras el PIN).
      const token = this.auth.authenticationState.value;
      if (!token || token === 'logout') {
        return;
      }

      this.seguridadBloqueada = true;

      if (calculadora) {
        this.acceso.mostrar(await this.destinoAlVolver());
      } else {
        this.navCtrl.navigateRoot('bloqueo-seguridad');
      }

    }, 60000);

  }

  private async destinoAlVolver(): Promise<string> {
    const token = this.auth.authenticationState.value;
    if (!token || token === 'logout') {
      return 'language';
    }
    return (await this.auth.isSecurityPinEnabled()) ? 'bloqueo-seguridad' : 'chats';
  }

}











