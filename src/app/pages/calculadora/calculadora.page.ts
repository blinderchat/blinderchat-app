import { Component } from '@angular/core';
import { CamuflajeService } from 'src/app/services/camuflaje.service';
import { AuthenticationService } from 'src/app/services/authentication.service';
import { ApiService } from 'src/app/services/api.service';
import { E2eeNativeService } from 'src/app/services/e2ee-native.service';

type Operador = '+' | '−' | '×' | '÷';

// Calculadora que funciona de verdad. Si se escribe el código secreto y se
// pulsa "=", entra en Blinder Chat; con cualquier otra cosa, calcula.
@Component({
  selector: 'app-calculadora',
  templateUrl: './calculadora.page.html',
  styleUrls: ['./calculadora.page.scss'],
})
export class CalculadoraPage {

  public pantalla = '0';
  public operador: Operador | null = null;

  private acumulado: number | null = null;
  private esperandoNuevo = false;
  // Teclas pulsadas desde el último C o "=", para reconocer el código.
  private secuencia = '';

  public readonly teclas = [
    ['C', '±', '%', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '−'],
    ['1', '2', '3', '+'],
    ['0', '.', '='],
  ];

  constructor(
    private camuflaje: CamuflajeService,
    private auth: AuthenticationService,
    private api: ApiService,
    private e2eeNative: E2eeNativeService
  ) { }

  ionViewWillEnter() {
    this.limpiar();
  }

  public esOperador(t: string): boolean {
    return ['÷', '×', '−', '+', '='].includes(t);
  }

  public esFuncion(t: string): boolean {
    return ['C', '±', '%'].includes(t);
  }

  public async pulsar(t: string): Promise<void> {
    if (/^\d$/.test(t)) {
      this.digito(t);
    } else if (t === '.') {
      this.punto();
    } else if (t === 'C') {
      this.limpiar();
    } else if (t === '±') {
      this.secuencia += 'x';
      this.mostrar(-this.valor());
    } else if (t === '%') {
      this.secuencia += 'x';
      this.mostrar(this.valor() / 100);
    } else if (t === '=') {
      await this.igual();
    } else {
      this.operar(t as Operador);
    }
  }

  private digito(d: string): void {
    this.secuencia += d;
    if (this.esperandoNuevo || this.pantalla === 'Error') {
      this.pantalla = d;
      this.esperandoNuevo = false;
    } else if (this.pantalla.replace(/[-.]/g, '').length < 12) {
      this.pantalla = this.pantalla === '0' ? d : this.pantalla + d;
    }
  }

  private punto(): void {
    this.secuencia += 'x';
    if (this.esperandoNuevo || this.pantalla === 'Error') {
      this.pantalla = '0.';
      this.esperandoNuevo = false;
    } else if (!this.pantalla.includes('.')) {
      this.pantalla += '.';
    }
  }

  private operar(op: Operador): void {
    this.secuencia += 'x';
    if (this.operador && !this.esperandoNuevo) {
      this.calcular();
    } else {
      this.acumulado = this.valor();
    }
    this.operador = op;
    this.esperandoNuevo = true;
  }

  private async igual(): Promise<void> {
    const codigo = this.secuencia;
    this.secuencia = '';

    if (/^\d{4,8}$/.test(codigo) && await this.camuflaje.comprobar(codigo)) {
      this.limpiar();
      this.camuflaje.entrar();
      return;
    }

    // PIN de pánico escrito en la calculadora: se borra todo sin que se note
    // (la calculadora sigue funcionando como si nada).
    if (/^\d{6}$/.test(codigo) && await this.auth.isPanicPinEnabled() && await this.auth.verifyPanicPin(codigo)) {
      this.panico();
    }

    if (this.operador) {
      this.calcular();
      this.operador = null;
      this.acumulado = null;
      this.esperandoNuevo = true;
    }
  }

  private async panico(): Promise<void> {
    try {
      await this.e2eeNative.purgarTodo();
    } catch (e) {
      console.error('No se pudieron borrar los mensajes locales', e);
    }
    this.api.eliminarMiCuenta().subscribe(
      async () => {
        await this.auth.logout();
        await this.auth.disablePanicPin();
        await this.auth.disableSecurityPin();
        // Tras el código ya no queda cuenta: se iría a elegir idioma / iniciar sesión.
        this.camuflaje.destino = 'language';
      },
      (error) => console.error('No se pudo ejecutar el PIN de pánico', error?.status)
    );
  }

  private calcular(): void {
    const a = this.acumulado ?? 0;
    const b = this.valor();
    let r: number;
    switch (this.operador) {
      case '+': r = a + b; break;
      case '−': r = a - b; break;
      case '×': r = a * b; break;
      case '÷': r = b === 0 ? NaN : a / b; break;
      default: r = b;
    }
    this.mostrar(r);
    this.acumulado = Number.isFinite(r) ? r : null;
  }

  private valor(): number {
    const n = parseFloat(this.pantalla);
    return Number.isFinite(n) ? n : 0;
  }

  private mostrar(n: number): void {
    if (!Number.isFinite(n)) {
      this.pantalla = 'Error';
      this.operador = null;
      this.acumulado = null;
      this.esperandoNuevo = true;
      return;
    }
    const texto = Math.abs(n) >= 1e12 || (Math.abs(n) < 1e-6 && n !== 0)
      ? n.toExponential(5)
      : String(Number(n.toPrecision(11)));
    this.pantalla = texto;
  }

  private limpiar(): void {
    this.pantalla = '0';
    this.operador = null;
    this.acumulado = null;
    this.esperandoNuevo = false;
    this.secuencia = '';
  }
}
