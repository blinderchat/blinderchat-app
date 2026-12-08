import { E2eeSesionesService } from 'src/app/services/e2ee-sesiones.service';
import { E2eeNativeService } from 'src/app/services/e2ee-native.service';
import { Component } from '@angular/core';
import { ApiService } from 'src/app/services/api.service';
import { AlertController, NavController } from '@ionic/angular';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-nuevo-contacto',
  templateUrl: './nuevo-contacto.page.html',
  styleUrls: ['./nuevo-contacto.page.scss'],
})
export class NuevoContactoPage {

  termId: any = null;
  term: string = '';
  usuarios: any[] = [];
  usuarioSeleccionado: any = null;
  id_usuario_editor: number;
  mensaje: string = '';

  constructor(
    private apiService: ApiService,
    private navCtrl: NavController,
    private alertCtrl: AlertController,
    public utilities: UtilitiesService,
    private translate: TranslateService,
    private e2eeSesiones: E2eeSesionesService,
    private e2eeNative: E2eeNativeService,
  ) { }

  ngOnInit() {
    this.obtenerIdUsuarioEditor();
  }

  obtenerIdUsuarioEditor() {

    this.apiService.getEntity('obtener-id-usuario-logueado').subscribe(
      (response: any) => {

        this.id_usuario_editor = response.id_usuario_editor;

        console.log(
          'ID del usuario editor:',
          this.id_usuario_editor
        );

      },
      (error: any) => {

        console.error(
          'Error al obtener el ID del usuario editor:',
          error
        );

      }
    );
  }

  buscarUsuarios() {

    if (this.term) {

      this.apiService
        .getEntity('buscar-usuarios?term=' + encodeURIComponent(this.term.trim()))
        .subscribe({

          next: (response: any) => {

            console.log(
              'Respuesta buscar usuarios:',
              response
            );

            this.usuarios = response.usuarios || [];

            console.log(
              'Usuarios encontrados:',
              this.usuarios
            );

          },

          error: (error: any) => {

            console.error(
              'Error buscando usuarios:',
              error
            );

            if (error.status === 404) {

              this.usuarios = [];

              if (error.error && error.error.message) {

                console.log(
                  error.error.message
                );

                this.utilities.showToast(
                  error.error.message
                );

              }

            }

          }

        });

    } else {

      console.log(
        'Error a la hora de buscar los integrantes'
      );

    }
  }

  mostrarUsuarioSeleccionado(usuario: any) {

    console.log(
      'USUARIO SELECCIONADO:',
      usuario
    );

    this.usuarioSeleccionado = usuario;

    /*
     * Intentamos obtener el ID del usuario.
     * Normalmente será usuario.id.
     */
    this.termId =
      usuario?.id ??
      usuario?.id_usuario ??
      usuario?.id_usuario_editado ??
      usuario?.user_id ??
      null;

    /*
     * Obtenemos el nombre del usuario.
     */
    this.term =
      usuario?.name ??
      usuario?.nombre ??
      usuario?.nombre_usuario ??
      '';

    console.log(
      'ID USUARIO SELECCIONADO:',
      this.termId
    );

    console.log(
      'NOMBRE USUARIO SELECCIONADO:',
      this.term
    );

    /*
     * Limpiamos la lista de resultados.
     */
    this.usuarios = [];
  }

  /*
   * Guardar contacto: si no se ha elegido un usuario de la lista, se busca
   * automáticamente por el nombre escrito (ya no hace falta pulsar la lupa).
   */
  async guardarContactoEnviarMensajeYSolicitud() {
    const nombre = (this.term || '').trim();

    if (!nombre) {
      this.utilities.showToast(this.translate.instant('nc-error-nombre'));
      return;
    }

    if (!(this.mensaje || '').trim()) {
      this.utilities.showToast(this.translate.instant('nc-error-mensaje'));
      return;
    }

    if (!this.termId) {
      let encontrados: any[] = [];

      try {
        const respuesta: any = await this.apiService
          .getEntity('buscar-usuarios?term=' + encodeURIComponent(nombre))
          .toPromise();
        encontrados = respuesta?.usuarios || [];
      } catch (error) {
        encontrados = [];
      }

      if (encontrados.length === 0) {
        this.utilities.showToast(this.translate.instant('nc-no-existe'));
        return;
      }

      if (encontrados.length > 1) {
        // Varios con el mismo nombre: se muestran para elegir.
        this.usuarios = encontrados;
        this.utilities.showToast(this.translate.instant('nc-elige'));
        return;
      }

      this.mostrarUsuarioSeleccionado(encontrados[0]);
    }

    if (Number(this.termId) === Number(this.id_usuario_editor)) {
      this.utilities.showToast(this.translate.instant('nc-tu-mismo'));
      return;
    }

    this.guardarConUsuarioElegido();
  }

  // Si se cambia el nombre después de elegir un usuario, hay que volver a buscarlo.
  cambioNombre() {
    this.termId = null;
    this.usuarioSeleccionado = null;
  }

  private guardarConUsuarioElegido() {

    console.log(
      'Usuario_editor:',
      this.id_usuario_editor
    );

    console.log(
      'TermId:',
      this.termId
    );

    console.log(
      'Mensaje:',
      this.mensaje
    );

    /*
     * Comprobamos que tenemos todos los datos necesarios.
     */
    if (
      this.id_usuario_editor &&
      this.termId &&
      this.mensaje
    ) {

      /*
       * 1. Guardar contacto
       */
      const nuevoContacto = {

        id_usuario_editor:
          this.id_usuario_editor,

        id_usuario_editado:
          this.termId,

        nombre:
          this.term

      };

      console.log(
        'DATOS GUARDAR CONTACTO:',
        nuevoContacto
      );

      this.apiService
        .addEntity(
          'guardar-contacto',
          nuevoContacto
        )
        .subscribe(

          (response: any) => {

            console.log(
              'Contacto guardado correctamente:',
              response
            );

            /*
             * 2 y 3. Primer mensaje cifrado de extremo a extremo + solicitud
             */
            this.enviarPrimerMensajeCifrado();

          },

          (error: any) => {

            console.error(
              'Error al guardar el contacto:',
              error
            );

            this.utilities.showToast(
              this.translate.instant('nc-error-guardar')
            );

          }

        );

    } else {

      console.error(
        'Error: Datos para guardar el contacto o enviar el mensaje no válidos.'
      );

      console.error(
        'id_usuario_editor:',
        this.id_usuario_editor
      );

      console.error(
        'termId:',
        this.termId
      );

      console.error(
        'mensaje:',
        this.mensaje
      );

      this.utilities.showToast(
        this.translate.instant('nc-error-datos')
      );
    }
  }

  /*
   * El primer mensaje viaja cifrado (Olm) como cualquier otro del chat:
   *  1. se crea el chat sin guardar texto,
   *  2. se cifra para el dispositivo del destinatario y se envía,
   *  3. se manda la solicitud sin el texto (el servidor nunca lo ve).
   */
  private async enviarPrimerMensajeCifrado(): Promise<void> {
    const texto = (this.mensaje || '').trim();
    const destinatario = Number(this.termId);
    try {
      const chat: any = await this.apiService
        .addEntity('enviar-mensaje', { usuario_id_recibe: destinatario, solo_chat: 1 })
        .toPromise();
      const chatId = Number(chat?.chat_id);
      if (!Number.isFinite(chatId)) {
        throw new Error('Sin chat');
      }

      const cifrado = await this.e2eeSesiones.cifrarParaUsuario(chatId, destinatario, texto);
      const respuesta: any = await this.apiService
        .addSubEntity('chats-mensajes', chatId, 'mensajes', {
          texto: '',
          chat_id: chatId,
          e2ee: true,
          e2ee_session_id: cifrado.sessionId,
          e2ee_message_type: cifrado.messageType,
          e2ee_ciphertext: cifrado.ciphertext,
        })
        .toPromise();
      const idMensaje = Number(respuesta?.mensaje_guardado?.id);
      if (Number.isFinite(idMensaje)) {
        // El remitente no puede descifrar su propio mensaje: se guarda el texto en local.
        await this.e2eeNative.cacheDecryptedMessage(chatId, idMensaje, texto);
      }

      await this.apiService
        .addEntity('enviar-solicitud', {
          usuario_id_envia: this.id_usuario_editor,
          usuario_id_recibe: destinatario,
          chat_id: chatId,
        })
        .toPromise();

      this.utilities.showToast(this.translate.instant('nc-enviada'));
      this.navCtrl.navigateRoot('/contactos');
    } catch (error) {
      console.error('Error al enviar el primer mensaje cifrado', error);
      this.utilities.showToast(this.translate.instant('nc-error-mensaje-envio'));
    }
  }
}