import { Component, NgZone, OnInit, ViewChild } from '@angular/core';
import { Mensaje } from 'src/app/models/Mensaje';
import { ApiService } from 'src/app/services/api.service';
import { NotificacionesNuevasService } from 'src/app/services/notificaciones-nuevas.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { IonContent } from '@ionic/angular';
//import { Console } from 'console';
import { NavController } from '@ionic/angular';
import { Media, MediaObject } from '@ionic-native/media/ngx';
import { File } from '@ionic-native/file/ngx';
import { FileTransfer, FileTransferObject, FileUploadOptions, FileUploadResult } from '@ionic-native/file-transfer/ngx';
import { environment } from 'src/environments/environment';

@Component({
  selector: 'app-detalle-chat-grupo',
  templateUrl: './detalle-chat-grupo.page.html',
  styleUrls: ['./detalle-chat-grupo.page.scss'],
})
export class DetalleChatGrupoPage implements OnInit {
  @ViewChild(IonContent)
  //readonly SCROLL_BOTTOM_DURATION = 300;

  grupo: any;
  grupoCopia: any;
  //content: IonContent;
  usuariosGrupo: any[] = [];
  public idChat: number;
  public messages: Mensaje[] = [];  // Inicializamos messages como un arreglo vacío
  public lastMessage;
  public interval: any;
  isRecording = false;
  audio: MediaObject;
  placeholder = 'Escribe un mensaje...';
  nombreGrupo: any;

  constructor(
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private notificacionesService: NotificacionesNuevasService,
    private ngZone: NgZone,
    private navCtrl: NavController,
    private media: Media,
    private file: File,
    private transfer: FileTransfer


  ) { }

  public ngOnInit(): void {

    this.grupo = history.state.grupo;
    this.grupoCopia = JSON.parse(JSON.stringify(history.state.grupo));
    this.idChat = history.state.chat_id;
    this.nombreGrupo = history.state.grupo.nombre
    
    this.getMensajes();
    // this.scrollToBottom();
    // this.scrollToBottomToFocus()

    this.obtenerUsuariosGrupo(this.idChat);
    this.apiService.deleteEntity('eliminar-notificaciones-grupo', 0).subscribe();

    this.notificacionesService.getObservable().subscribe((mensaje) => {
      this.ngZone.run(() => {
        let m: Mensaje = {
          id: mensaje.id,
          texto: mensaje.texto,
          user_name: mensaje.user_name,
          created_at: mensaje.created_at,
          urlImagen: mensaje.urlImagen,
          avatar: mensaje.avatar,
        };
        this.lastMessage = m.created_at;
        this.messages.push(m);
        setTimeout(() => {
          this.scrollToBottom();
        }, 300);
      });
    });
  }

  obtenerUsuariosGrupo(idChat: number) {
    this.apiService.getEntity(`usuarios-grupo/${this.idChat}`)
      .subscribe((response: any) => {
        this.usuariosGrupo = response.usuarios;  // Asigna los nombres de usuario a una propiedad para mostrar en HTML
      });
  }

  ionViewWillLeave() {
    clearInterval(this.interval);
    this.apiService.addEntity('eliminar-mensajes-nuevos-por-chat/' + this.idChat, {}).subscribe();
  }

  public getMensajes(): void {
    this.apiService.getSubEntity('chats', this.idChat, 'mensajes').subscribe((mensajes: Mensaje[]) => {
      this.messages = mensajes;
      setTimeout(() => {
        this.scrollToBottom();
      }, 100);
    }, error => {
      console.log(error);
    });
    // Realizar una llamada periódica cada 5 segundos (ajusta el intervalo según tus necesidades)
    this.interval = setInterval(() => {
      this.apiService.getSubEntity('chats', this.idChat, 'mensajes').subscribe((messages: Mensaje[]) => {
        this.messages = messages;
        setTimeout(() => {
          this.scrollToBottom();
        }, 100);
      }, error => {
        console.log(error);
      });
      this.markChatAsSeen();
    }, 5000);  // 1000 milisegundos = 1 segundo
  }

  private markChatAsSeen(): void {
    this.apiService.addEntity(`marcar-visto/${this.idChat}`, {}).subscribe(
      (response) => {
        // Actualizar el estado "visto" para los mensajes del chat
        this.updateVistoStatusForMessages();
      },
      (error) => {
        console.error('Error al marcar el chat como visto', error);
      }
    );
  }

  private updateVistoStatusForMessages(): void {
    // Llamada a la API para obtener el estado de "visto" y actualizarlo para los mensajes
    this.apiService.getEntity(`obtener-visto/${this.idChat}`).subscribe(
      (response: any) => {
        const checkValue = response.visto ? 'visto' : 'enviado';

        // Actualizar la propiedad 'check' del mensaje más reciente si es necesario
        if (this.messages.length > 0) {
          const lastMessage = this.messages[this.messages.length - 1];
          if (lastMessage.id === this.idChat) {
            lastMessage.check = checkValue;
          }
        }
      },
      (error) => {
        console.error('Error al obtener el estado "visto" para los mensajes', error);
      }
    );
  }

  public sendMessage(message: Mensaje): void {
    if (message.texto !== "" || message.imagen) {
      let msj: Mensaje = {
        texto: message.texto,
        created_at: Date.now(),
        chat_id: this.idChat,
        imagen: message.imagen,
        visto: message.visto, // Marcar como 'enviado' al crear el mensaje
      };

      this.apiService.addSubEntity('chats-mensajes', this.idChat, 'mensajes', msj).subscribe(
        (mensaje: Mensaje) => {
          this.messages.push(msj);
          this.lastMessage = msj.created_at;
          setTimeout(() => {
            this.scrollToBottom();
          }, 100);;
        },
        error => {
          this.utilities.showToast("No se ha podido enviar el mensaje");
          console.log(error);
        }
      );
    }
  }

  navigateToOpcionesGrupo() {
    
    console.log('navigateToOpcionesGrupo');
    console.log(this.grupoCopia);

    this.navCtrl.navigateForward('/opciones-grupo', {
      state: {
        chat_id: this.grupoCopia.id,
        grupo: this.grupoCopia
      }
    });
  }

  async recordAudio() {
    this.utilities.showToast('Iniciando grabación de audio'); // Mostrar toast indicando que se está grabando audio
    this.placeholder = "Grabando audio ...";
    this.isRecording = true;

    if (this.utilities.getPlatform() == 'ios') {
      await this.file.createFile(this.file.tempDirectory, 'file.m4a', true);
      this.audio = this.media.create(this.file.tempDirectory.replace(/^file:\/\//, '') + 'file.m4a');
      this.audio.startRecord();
    } else {
      this.audio = this.media.create(this.file.dataDirectory + 'file.ogg');
      this.audio.startRecord();
    }

    if (this.audio) {
      this.audio.onSuccess.subscribe(async () => {
        
        await this.utilities.showLoading();

        try {
          let responseFileTransfer = await this.sendAudio();
          await this.utilities.dismissLoading();
          let data = JSON.parse(responseFileTransfer.response);
          this.messages.push(data);

          setInterval(() => {
            this.scrollToBottom();
          }, 200);
        } catch (err) {
          console.log('err');
          console.log(err);
          await this.utilities.dismissLoading();
          this.utilities.showToast('Error al enviar audio');
        }
      });
      this.audio.onError.subscribe((error) => {
        console.log('audio error', error);
      });
    }
  }


  async sendAudio(): Promise<FileUploadResult> {
    return new Promise(async (resolve, reject) => {
      const fileTransfer: FileTransferObject = this.transfer.create();
      let options: FileUploadOptions = {
        fileKey: 'audio',
        fileName: 'audio',
        chunkedMode: false,
        mimeType: 'multipart/form-data',
        httpMethod: 'POST',
        params: {
          chat_id: this.idChat
        },
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${this.apiService.token}`
        }
      };

      let audioPath = this.file.dataDirectory + 'file.ogg';
      if (this.utilities.getPlatform() == 'ios') {
        audioPath = this.file.tempDirectory.replace(/^file:\/\//, '') + 'file.m4a';
      }


      try {
        let data = await fileTransfer.upload(audioPath, environment.apiUrl + 'mandar-audio', options);
        resolve(data);
      } catch (err) {
        console.log('catch, err = ');
        console.log(err);

        this.utilities.dismissLoading();
        reject({ type: 'error', message: err });
      }
    });
  }


  stopRecordAudio() {
    this.placeholder = 'Escribe un mensaje...';
    if (this.audio) {
      this.audio.stopRecord();
    }
    this.isRecording = false;
  }

  stopMessagesReloading() {
    if (this.interval) {
      clearInterval(this.interval);
    }
  }

  resumeMessagesReloading() {
    // Aquí puedes reiniciar tu setInterval
    this.getMensajes(); // Asegúrate de tener este método definido para obtener mensajes.
  }

  scrollToBottomToFocus() {
    setTimeout(() => {

      let mainWrap = document.getElementById('main-wrap');
      if (mainWrap) {

        // Desplazar el contenedor hasta el fondo
        mainWrap.scrollTop = mainWrap.scrollHeight;

        // Ajustar la altura del chatWrapper a su valor de desplazamiento (scrollTop)
        //chatWrapper.style.height = `${chatWrapper.scrollHeight}px`;

        console.log(mainWrap);
      }
    }, 300);  // Tiempo de espera para permitir que el teclado se muestre
  }

  scrollToBottom() {
    setTimeout(() => {
  
      let mainWrap = document.getElementById('main-wrap');
      if (mainWrap) {
        mainWrap.scrollTop = mainWrap.scrollHeight + 30;
      }
    }, 300);  // Puedes ajustar el tiempo según sea necesario
  }

}

