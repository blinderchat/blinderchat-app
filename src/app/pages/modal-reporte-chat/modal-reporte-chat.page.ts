import { TranslateService } from '@ngx-translate/core';
import { Component, OnInit, Input } from '@angular/core';
import { ModalController, AlertController } from '@ionic/angular';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { Camera, CameraResultType } from '@capacitor/camera';

@Component({
  selector: 'app-modal-reporte-chat',
  templateUrl: './modal-reporte-chat.page.html',
  styleUrls: ['./modal-reporte-chat.page.scss'],
})
export class ModalReporteChatPage implements OnInit {

  @Input() idChat: number;  // Recibimos el idUsuario
  @Input() reportedUserId: number; // El ID del usuario que será reportado
  reasons = ['Contenido inapropiado', 'Fraude', 'Mal comportamiento'];
  selectedImage: string | null = null; // Guardará la imagen seleccionada
  base64img: string;
  image: any;

  // Motivos (el valor es el que se guarda en el servidor, igual que antes).
  readonly motivos = [
    { valor: 'Contenido inapropiado', clave: 'contenido-inapropiado', icono: 'warning-outline' },
    { valor: 'Fraude', clave: 'fraude', icono: 'alert-circle-outline' },
    { valor: 'No me interesa', clave: 'no-me-interesa', icono: 'hand-left-outline' },
    { valor: 'otro', clave: 'otro', icono: 'create-outline' },
  ];

  enviando = false;

  reportOptions = {
    selectedOption: '', // Guardará la opción seleccionada
    custom: '',         // Guardará el texto adicional (opcional)
  };

  constructor(
    private translate: TranslateService,
    private modalCtrl: ModalController,
    private alertCtrl: AlertController, // Importar AlertController
    private apiService: ApiService,
    private utilities: UtilitiesService,
  ) { }

  ngOnInit() {
    console.log('ID Usuario recibido en el perfil-publico:', this.idChat); // Verifica el ID recibido
  }

  closeModal() {
    this.modalCtrl.dismiss();
  }

  async submitReport() {
    // Validar que se haya seleccionado una opción
    if (!this.reportOptions.selectedOption) {
      this.utilities.showToast(this.translate.instant('rep-elige-motivo'));
      return;
    }
  
    // Determinar el motivo según la selección
    const motivo =
      this.reportOptions.selectedOption === 'otro'
        ? this.reportOptions.custom.trim() // Limpiar espacios en blanco
        : this.reportOptions.selectedOption;
  
    // Validar el campo "otro" si fue seleccionado
    if (this.reportOptions.selectedOption === 'otro' && !motivo) {
      this.utilities.showToast(this.translate.instant('rep-mas-detalles'));
      return;
    }
  
    // Crear el objeto de datos para enviar
    const reportData = {
      chat_id_reportado: this.idChat,
      motivo,
    };

    console.log(reportData);
  
    try {
      // Llamar al servicio API para enviar los datos
      this.enviando = true;
      this.apiService.addEntity('reportar-chat', reportData).subscribe(
        (response) => {
          this.enviando = false;
          console.log('Chat reportado:', response);
          this.utilities.showToast(this.translate.instant('rep-enviado'));
          this.closeModal(); // Cerrar el modal al completar el reporte
        },
        (error) => {
          this.enviando = false;
          console.error('Error al reportar usuario:', error);
          this.utilities.showToast(this.translate.instant('mod-error'));
        }
      );
    } catch (error) {
      console.error('Error inesperado:', error);
      this.utilities.showToast(this.translate.instant('mod-error'));
    }
  }  


  elegir(valor: string) {
    this.reportOptions.selectedOption = valor;
    if (valor !== 'otro') {
      this.reportOptions.custom = '';
    }
  }

  onOptionChange(event: any) {
    const selectedValue = event.detail.value;
    console.log('Opción seleccionada:', selectedValue);
  
    // Realiza acciones específicas dependiendo de la opción seleccionada
    if (selectedValue === 'otro') {
      this.utilities.showToast(this.translate.instant('rep-mas-detalles'));
    } else {
      this.reportOptions.custom = ''; // Limpia el campo de texto si no seleccionó "otro"
    }
  }
  
}
