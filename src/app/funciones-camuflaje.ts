import { Routes } from '@angular/router';

// Modo calculadora e icono de la app (camuflaje): solo en Android.
// En la compilación de iOS este archivo se sustituye por funciones-camuflaje.ios.ts
// (configuración "ios" de angular.json), así que ese código no llega a la app de iPhone:
// Apple no permite cambiar el aspecto de la app tras la revisión (norma 2.5.19).
export const CAMUFLAJE_DISPONIBLE = true;
export const RUTA_ICONO = '/icono-app';

export const RUTAS_CAMUFLAJE: Routes = [
  {
    path: 'calculadora',
    loadChildren: () => import('./pages/calculadora/calculadora.module').then(m => m.CalculadoraPageModule)
  },
  {
    path: 'icono-app',
    loadChildren: () => import('./pages/icono-app/icono-app.module').then(m => m.IconoAppPageModule)
  },
];
