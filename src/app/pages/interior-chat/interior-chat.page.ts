import {
  Component,
  NgZone,
  OnInit,
  OnDestroy,
  ViewChild
} from '@angular/core';

import { ActivatedRoute } from '@angular/router';
import { Keyboard } from '@capacitor/keyboard';

import { Mensaje } from 'src/app/models/Mensaje';
import { ApiService } from 'src/app/services/api.service';
import { NotificacionesNuevasService } from 'src/app/services/notificaciones-nuevas.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-interior-chat',
  templateUrl: './interior-chat.page.html',
  styleUrls: ['./interior-chat.page.scss'],
})
export class InteriorChatPage implements OnInit, OnDestroy {

  @ViewChild('content', { static: true })
  private content: any;

  public messages: Mensaje[];
  public idChat: number;
  public chatName: string;
  public lastMessage;
  public isLoading: boolean = true;

  private keyboardShowListener: any;
  private keyboardHideListener: any;

  private visualViewportResizeListener: any;
  private visualViewportScrollListener: any;

  private keyboardTimer: any;

  constructor(
    private apiService: ApiService,
    private utilities: UtilitiesService,
    private route: ActivatedRoute,
    private ngZone: NgZone,
    private notificacionesService: NotificacionesNuevasService
  ) {
    this.route.params.subscribe((params: any) => {
      this.idChat = params.id_chat;
      this.chatName = params.nombre_chat;
      this.lastMessage = params.ultimo_mensaje;
    });
  }

  public ionViewDidEnter(): void {
    this.getMensajes();
  }

  public ngOnInit(): void {

    this.keyboardShowListener = Keyboard.addListener(
      'keyboardWillShow',
      (info) => {

        if (this.keyboardTimer) {
          clearTimeout(this.keyboardTimer);
        }

        document.documentElement.style.setProperty(
          '--chat-keyboard-height',
          `${info.keyboardHeight}px`
        );

      }
    );

    this.keyboardHideListener = Keyboard.addListener(
      'keyboardWillHide',
      () => {

        if (this.keyboardTimer) {
          clearTimeout(this.keyboardTimer);
        }

        this.keyboardTimer = setTimeout(() => {

          document.documentElement.style.setProperty(
            '--chat-keyboard-height',
            '0px'
          );

          document.documentElement.style.setProperty(
            '--chat-viewport-offset-top',
            '0px'
          );

        }, 50);

      }
    );

    if (window.visualViewport) {

      this.visualViewportResizeListener = () => {
        this.updateViewportOffset();
      };

      this.visualViewportScrollListener = () => {
        this.updateViewportOffset();
      };

      window.visualViewport.addEventListener(
        'resize',
        this.visualViewportResizeListener
      );

      window.visualViewport.addEventListener(
        'scroll',
        this.visualViewportScrollListener
      );

      this.updateViewportOffset();
    }

    this.notificacionesService.getObservable().subscribe((mensaje) => {

      this.ngZone.run(() => {

        const m: Mensaje = {
          id: mensaje.id,
          texto: mensaje.texto,
          user_name: mensaje.user_name,
          created_at: mensaje.created_at,
          urlImagen: mensaje.urlImagen,
          avatar: mensaje.avatar,
        };

        setTimeout(() => {

          this.lastMessage = m.created_at;

          if (!this.messages) {
            this.messages = [];
          }

          this.messages.push(m);

          this.content.scrollToBottom(300);

        }, 1000);

      });

    });

  }

  private updateViewportOffset(): void {

    if (!window.visualViewport) {
      return;
    }

    const offsetTop = window.visualViewport.offsetTop || 0;

    document.documentElement.style.setProperty(
      '--chat-viewport-offset-top',
      `${offsetTop}px`
    );
  }

  public ngOnDestroy(): void {

    if (this.keyboardTimer) {
      clearTimeout(this.keyboardTimer);
      this.keyboardTimer = null;
    }

    if (this.keyboardShowListener) {
      this.keyboardShowListener.remove();
      this.keyboardShowListener = null;
    }

    if (this.keyboardHideListener) {
      this.keyboardHideListener.remove();
      this.keyboardHideListener = null;
    }

    if (window.visualViewport) {

      if (this.visualViewportResizeListener) {

        window.visualViewport.removeEventListener(
          'resize',
          this.visualViewportResizeListener
        );

        this.visualViewportResizeListener = null;
      }

      if (this.visualViewportScrollListener) {

        window.visualViewport.removeEventListener(
          'scroll',
          this.visualViewportScrollListener
        );

        this.visualViewportScrollListener = null;
      }
    }

    document.documentElement.style.setProperty(
      '--chat-keyboard-height',
      '0px'
    );

    document.documentElement.style.setProperty(
      '--chat-viewport-offset-top',
      '0px'
    );
  }

  public getMensajes(): void {

    this.isLoading = true;

    this.apiService.getSubEntity(
      'chats',
      this.idChat,
      'mensajes'
    ).subscribe(
      (messages: Mensaje[]) => {

        this.isLoading = false;
        this.messages = messages;

        setTimeout(() => {
          this.content.scrollToBottom(1000);
        }, 200);

      },
      error => {

        this.isLoading = false;

        console.log(error);

        this.utilities.showToast(
          'No se pueden obtener los mensajes'
        );

      }
    );

    this.apiService.deleteEntity(
      'mensajesNuevos',
      this.idChat
    ).subscribe(
      res => {
        console.log(res);
      },
      error => {
        console.log(error);
      }
    );

  }

  public sendMessage(message: Mensaje): void {

    if (message.texto != '' || message.imagen) {

      const msj: Mensaje = {
        texto: message.texto,
        created_at: Date.now(),
        chat_id: this.idChat,
        imagen: message.imagen,
      };

      this.apiService.addSubEntity(
        'chats',
        this.idChat,
        'mensajes',
        msj
      ).subscribe(
        () => {

          if (!this.messages) {
            this.messages = [];
          }

          this.messages.push(msj);
          this.lastMessage = msj.created_at;

          /*
           * Avisamos al listado de chats para que
           * coloque este chat en primera posición.
           */
          this.notificacionesService.addNotification({
            chat_id: this.idChat,
            texto: msj.texto,
            id: msj.id,
            created_at: msj.created_at
          });

          this.content.scrollToBottom(300);

        },
        error => {

          this.utilities.showToast(
            'No se ha podido enviar el mensaje'
          );

          console.log(error);

        }
      );

    }

  }

}