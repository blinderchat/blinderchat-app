import { Injectable } from '@angular/core';
import { Capacitor, registerPlugin } from '@capacitor/core';

interface GaleriaPlugin {
  canal(): Promise<{ binario: boolean }>;
  elegirVideo(opciones: { grabar: boolean }): Promise<{ ruta: string; mime: string; tamano: number; comprimido: boolean }>;
  borrarVideo(opciones: { ruta: string }): Promise<void>;
  addListener(evento: 'progresoVideo', fn: (datos: { p: number }) => void): Promise<{ remove: () => Promise<void> }>;
  guardarInicio(): Promise<{ id: string }>;
  guardarTrozo(opciones: { id: string; datos: string }): Promise<void>;
  guardarFin(opciones: { id: string; mime: string; nombre: string }): Promise<void>;
}

const Gallery = registerPlugin<GaleriaPlugin>('Gallery');

// 768 KB por trozo (múltiplo de 3: cada trozo se codifica en base64 sin relleno intermedio).
const TROZO = 768 * 1024;
const TROZO_BINARIO = 8 * 1024 * 1024;

/*
 * Base64 sin FileReader: el plugin cordova-plugin-file sustituye FileReader
 * por uno propio que nunca termina con un Blob normal (la app se quedaba "pensando").
 */
export function bytesABase64(bytes: Uint8Array): string {
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)));
  }
  return btoa(binario);
}

/*
 * Elegir (o grabar) un vídeo para enviar. Lo prepara el móvil directamente (Android o iPhone):
 * si es de más de 1080p (por ejemplo 4K) lo convierte a 1080p (en el móvil se
 * ve igual, pesa 4-5 veces menos y lo reproduce cualquier móvil).
 * Devuelve null si se cancela.
 */
export async function elegirVideoParaEnviar(grabar: boolean, alProgreso: (porcentaje: number) => void): Promise<Blob | null> {
  const oyente = await Gallery.addListener('progresoVideo', d => alProgreso(Math.round(d.p)));
  try {
    const r = await Gallery.elegirVideo({ grabar });
    const blob = await (await fetch(Capacitor.convertFileSrc('file://' + r.ruta))).blob();
    Gallery.borrarVideo({ ruta: r.ruta }).catch(() => {});
    return new Blob([blob], { type: r.mime || 'video/mp4' });
  } catch (error: any) {
    if (String(error?.message || error).includes('cancelado')) {
      return null;
    }
    throw error;
  } finally {
    oyente.remove().catch(() => {});
  }
}

export const videoNativoDisponible = () => ['android', 'ios'].includes(Capacitor.getPlatform());

/*
 * Guarda en la galería del móvil una foto o un vídeo ya descifrado.
 * Va por trozos para que un vídeo grande no bloquee la app.
 */
@Injectable({ providedIn: 'root' })
export class GaleriaService {

  public async guardar(origen: Blob | string, mime?: string): Promise<void> {
    const blob = typeof origen === 'string' ? await (await fetch(origen)).blob() : origen;
    const tipo = mime || blob.type || 'image/jpeg';
    const nombre = 'BlinderChat_' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);

    if (!Capacitor.isNativePlatform()) {
      // Navegador: descarga normal.
      const enlace = document.createElement('a');
      enlace.href = URL.createObjectURL(blob);
      enlace.download = nombre;
      enlace.click();
      return;
    }

    const { id } = await Gallery.guardarInicio();
    if (await this.hayCanalBinario()) {
      // Rápido: bytes tal cual, en trozos de 8 MB.
      const cabecera = new TextEncoder().encode(id);
      for (let inicio = 0; inicio < blob.size; inicio += TROZO_BINARIO) {
        const datos = new Uint8Array(await blob.slice(inicio, inicio + TROZO_BINARIO).arrayBuffer());
        const mensaje = new Uint8Array(36 + datos.length);
        mensaje.set(cabecera, 0);
        mensaje.set(datos, 36);
        await this.enviarBinario(mensaje.buffer);
      }
    } else {
      for (let inicio = 0; inicio < blob.size; inicio += TROZO) {
        const datos = await this.base64(blob.slice(inicio, inicio + TROZO));
        await Gallery.guardarTrozo({ id, datos });
      }
    }
    await Gallery.guardarFin({ id, mime: tipo, nombre });
  }

  private binario: boolean | null = null;

  private async hayCanalBinario(): Promise<boolean> {
    if (this.binario === null) {
      try {
        this.binario = !!(window as any).BlinderBin && (await Gallery.canal()).binario;
      } catch {
        this.binario = false;
      }
    }
    return this.binario;
  }

  private enviarBinario(datos: ArrayBuffer): Promise<void> {
    const canal = (window as any).BlinderBin;
    return new Promise((resolve, reject) => {
      canal.onmessage = (evento: MessageEvent) => {
        canal.onmessage = null;
        evento.data === 'ok' ? resolve() : reject(new Error('No se pudo escribir'));
      };
      canal.postMessage(datos);
    });
  }

  private async base64(trozo: Blob): Promise<string> {
    return bytesABase64(new Uint8Array(await trozo.arrayBuffer()));
  }
}
