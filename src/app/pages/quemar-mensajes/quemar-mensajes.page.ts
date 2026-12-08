import { Component, OnInit } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';

interface OpcionQuemar {
  id: number;
  hora_limite: number;
}

// Tiempo tras el que se borran los mensajes que envías (24 h si no eliges otra cosa).
@Component({
  selector: 'app-quemar-mensajes',
  templateUrl: './quemar-mensajes.page.html',
  styleUrls: ['./quemar-mensajes.page.scss'],
})
export class QuemarMensajesPage implements OnInit {

  public opciones: OpcionQuemar[] = [];
  public idActual: number | null = null;
  public porDefecto = 24;
  public guardando = false;

  constructor(
    private apiService: ApiService,
    public utilities: UtilitiesService,
    private translate: TranslateService
  ) { }

  ngOnInit() {
    this.apiService.getEntity('mi-hora-limite').subscribe(
      (r: any) => {
        this.opciones = (r?.opciones || []).map((o: any) => ({ id: Number(o.id), hora_limite: Number(o.hora_limite) }));
        this.idActual = r?.id_actual != null ? Number(r.id_actual) : null;
        this.porDefecto = Number(r?.por_defecto) || 24;
      },
      () => this.utilities.showToast(this.translate.instant('qm-error'))
    );
  }

  public texto(horas: number): string {
    return this.translate.instant(Number(horas) === 1 ? 'qm-hora' : 'qm-horas', { n: horas });
  }

  public elegir(opcion: OpcionQuemar): void {
    if (opcion.id === this.idActual || this.guardando) {
      return;
    }

    const anterior = this.idActual;
    this.idActual = opcion.id;
    this.guardando = true;

    this.apiService.addEntity('guardar-hora-limite', { idHoraLimiteSeleccionada: opcion.id }).subscribe(
      () => {
        this.guardando = false;
        this.utilities.showToast(this.translate.instant('qm-guardado', { tiempo: this.texto(opcion.hora_limite) }));
      },
      () => {
        this.guardando = false;
        this.idActual = anterior;
        this.utilities.showToast(this.translate.instant('qm-error'));
      }
    );
  }
}
