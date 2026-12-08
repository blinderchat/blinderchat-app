import { TranslateService } from '@ngx-translate/core';
import { Component, OnInit, Input } from '@angular/core';
import { ModalController, AlertController } from '@ionic/angular';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

@Component({
  selector: 'app-modal-reporte-usuario',
  templateUrl: './modal-reporte-usuario.page.html',
  styleUrls: ['./modal-reporte-usuario.page.scss'],
})
export class ModalReporteUsuarioPage implements OnInit {
  @Input() idUsuario: number; // ID del usuario que reporta
  @Input() reportedUserId: number; // ID del usuario a reportar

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
    private alertCtrl: AlertController,
    private apiService: ApiService,
    private utilities: UtilitiesService,
  ) { }

  ngOnInit() {
    console.log('ID Usuario recibido de la pantalla contacto2:', this.idUsuario); // Verifica el ID recibido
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
      usuario_id_reportado: this.idUsuario,
      motivo,
    };

    console.log(reportData);
  
    try {
      // Llamar al servicio API para enviar los datos
      this.enviando = true;
      this.apiService.addEntity('reportar-usuario', reportData).subscribe(
        (response) => {
          this.enviando = false;
          console.log('Usuario reportado:', response);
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

    if (selectedValue === 'otro') {
      this.utilities.showToast(this.translate.instant('rep-mas-detalles'));
    } else {
      this.reportOptions.custom = ''; // Limpia el campo de texto si no seleccionó "otro"
    }
  }
}