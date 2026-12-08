// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

export const environment = {
  production: false,


  //URL del dominio asociado a la aplicación, para comprobar si está o no suspendido


  //URL del endpoint de la api de pruebas
  //apiUrl: 'http://127.0.0.1:8000/api/auth/',
  //apiUrl: 'http://192.168.0.61:8000/api/auth/',
  //apiUrl: 'http://192.168.0.199:8000/api/auth/',
  apiUrl: 'https://159.69.151.52/api/auth/',

  stripePublishableKey: '',
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
