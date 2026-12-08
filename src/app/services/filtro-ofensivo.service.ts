import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';

// Filtro de lenguaje ofensivo (norma 1.2 de Apple). Solo en iOS.
// Los mensajes van cifrados de extremo a extremo, así que el filtro se aplica
// en el móvil al mostrar el texto: las palabras de la lista se tapan con asteriscos.
// Se puede desactivar en Opciones; viene activado de serie.
const CLAVE = 'bc-filtro-ofensivo';

// Raíces de palabras ofensivas en los idiomas de la app (es, en, fr, de, it).
// Se busca la palabra entera o la raíz al principio de la palabra (p. ej. "gilipollas", "gilipolla").
const PALABRAS: string[] = [
  // Español
  'gilipolla', 'gilipollas', 'cabron', 'cabrón', 'cabrona', 'hijo de puta', 'hija de puta', 'hijoputa', 'hdp',
  'puta', 'puto', 'putas', 'putos', 'zorra', 'zorras', 'maricon', 'maricón', 'maricona', 'marica', 'mariconazo',
  'subnormal', 'mongolo', 'mongola', 'imbecil', 'imbécil', 'idiota', 'estupido', 'estúpido',
  'estupida', 'estúpida', 'capullo', 'capulla', 'coño', 'polla', 'pollas', 'chupapollas', 'mamon', 'mamón', 'malparido',
  'malparida', 'pendejo', 'pendeja', 'culero', 'joto', 'puton', 'putón', 'guarra', 'cerda', 'tonto del culo',
  'me cago en tu madre', 'tu puta madre', 'sudaca', 'negrata', 'bollera', 'travelo',
  // English
  'fuck', 'fucking', 'fucker', 'motherfucker', 'shit', 'bullshit', 'bitch', 'bitches', 'cunt', 'dickhead',
  'cock', 'pussy', 'asshole', 'bastard', 'slut', 'whore', 'faggot', 'fag', 'retard', 'nigger', 'nigga', 'wanker',
  'twat', 'prick', 'douchebag', 'kill yourself', 'kys',
  // Français
  'putain', 'salope', 'connard', 'connasse', 'encule', 'enculé', 'pute', 'merde', 'batard', 'bâtard', 'pede', 'pédé',
  'nique ta mere', 'nique ta mère', 'fils de pute', 'abruti', 'bouffon', 'conne',
  // Deutsch
  'scheisse', 'scheiße', 'arschloch', 'fotze', 'hure', 'wichser', 'schlampe', 'hurensohn', 'missgeburt', 'spast',
  'schwuchtel', 'fick dich', 'ficken', 'mistkerl', 'drecksau', 'kanake',
  // Italiano
  'cazzo', 'stronzo', 'stronza', 'vaffanculo', 'puttana', 'troia', 'figlio di puttana', 'coglione', 'cogliona',
  'bastardo', 'bastarda', 'frocio', 'minchia', 'testa di cazzo', 'porca troia', 'mignotta',
];

// Quita tildes y di\u00e9resis pero conserva la \u00f1 ("co\u00f1o" no es "cono").
function quitarAcentos(s: string): string {
  return s.replace(/\u00f1/g, '\u0001').replace(/\u00d1/g, '\u0002')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0001/g, '\u00f1').replace(/\u0002/g, '\u00d1');
}

@Injectable({ providedIn: 'root' })
export class FiltroOfensivoService {

  // El filtro solo existe en iOS (petición de Apple); en Android no se toca nada.
  readonly disponible = Capacitor.getPlatform() === 'ios';

  private readonly regex: RegExp;

  constructor() {
    // Una sola expresión con todas las palabras, sin acentos y sin distinguir mayúsculas.
    // La palabra no puede ir pegada a otras letras o números delante ni detrás;
    // detrás se permiten unos pocos finales (plurales, "fucking"...). Sin "lookbehind",
    // que no existe en iOS anteriores a 16.4: el carácter de delante se captura en el grupo 1.
    const lista = Array.from(new Set(PALABRAS.map(p => quitarAcentos(p.toLowerCase()))))
      .sort((a, b) => b.length - a.length)
      .map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'));
    this.regex = new RegExp(
      `(^|[^\\p{L}\\p{N}])((?:${lista.join('|')})(?:es|s|ing|er|a|o|e)?)(?=$|[^\\p{L}\\p{N}])`, 'giu');
  }

  // Se lee siempre de localStorage: el servicio puede estar en más de un trozo
  // del bundle (dos instancias) y así el interruptor vale para todas.
  get estaActivo(): boolean {
    return this.disponible && this.leer();
  }

  cambiar(activo: boolean): void {
    try {
      localStorage.setItem(CLAVE, activo ? '1' : '0');
    } catch { }
  }

  filtrar(texto: string): string {
    if (!texto || !this.estaActivo) {
      return texto;
    }
    // Se busca sobre la versión sin acentos (misma longitud que el original
    // si se compone letra a letra) y se tapa en el texto original.
    const base = this.sinAcentosMismaLongitud(texto);
    let salida = '';
    let ultimo = 0;
    this.regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = this.regex.exec(base)) !== null) {
      const ini = m.index + m[1].length;
      const fin = ini + m[2].length;
      salida += texto.slice(ultimo, ini) + texto.slice(ini, fin).replace(/\S/g, '*');
      ultimo = fin;
    }
    return ultimo === 0 ? texto : salida + texto.slice(ultimo);
  }

  // Quita los acentos carácter a carácter para que las posiciones coincidan con el texto original.
  private sinAcentosMismaLongitud(texto: string): string {
    let r = '';
    for (const c of texto) {
      const sin = quitarAcentos(c);
      // Caracteres que ocupan 2 unidades (emojis) se dejan tal cual para no desplazar posiciones.
      r += sin.length === c.length ? sin : c;
    }
    return r;
  }

  private leer(): boolean {
    try {
      return localStorage.getItem(CLAVE) !== '0';
    } catch {
      return true;
    }
  }
}
