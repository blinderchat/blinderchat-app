// Aceptación de los Términos de uso (EULA) en este dispositivo.
// Si cambian los términos, subir la versión para que se vuelvan a pedir.
const CLAVE = 'bc-terminos-aceptados-v1';

export function terminosAceptados(): boolean {
  try {
    return localStorage.getItem(CLAVE) === '1';
  } catch {
    return false;
  }
}

export function guardarTerminosAceptados(): void {
  try {
    localStorage.setItem(CLAVE, '1');
  } catch { }
}
