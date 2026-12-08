import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { RUTAS_CAMUFLAJE } from './funciones-camuflaje';

const routes: Routes = [
  // {
  //   path: '',
  //   loadChildren: () => import('./pages/cover-page/cover-page.module').then( m => m.CoverPagePageModule)
  // },
  // {
  //   path: 'tabs',
  //   loadChildren: () => import('./pages/tabs/tabs.module').then( m => m.TabsPageModule)
  // },
	{
		path: '',
        // Pantalla del logo mientras se comprueba la sesión; luego se va a chats o a idiomas.
        redirectTo: 'splash',
        pathMatch: 'full'
  },
	{
		path: 'tabs', 
  	redirectTo: 'chats', 
  	pathMatch: 'full'
  },
  {
    path: 'cover-page',
    loadChildren: () => import('./pages/cover-page/cover-page.module').then( m => m.CoverPagePageModule)
  },
  {
    path: 'chats',
    loadChildren: () => import('./pages/chats/chats.module').then( m => m.ChatsPageModule)
  },
  {
    path: 'details',
    loadChildren: () => import('./pages/details/details.module').then( m => m.DetailsPageModule)
  },
  {
    path: 'forgot-password',
    loadChildren: () => import('./pages/forgot-password/forgot-password.module').then( m => m.ForgotPasswordPageModule)
  },
  {
    path: 'home',
    loadChildren: () => import('./pages/home/home.module').then( m => m.HomePageModule)
  },
  {
    path: 'idiomas',
    loadChildren: () => import('./pages/idiomas/idiomas.module').then( m => m.IdiomasPageModule)
  },
  {
    path: 'interior-chat',
    loadChildren: () => import('./pages/interior-chat/interior-chat.module').then( m => m.InteriorChatPageModule)
  },
  { 
    path: 'interior-chat/:id_chat/:nombre_chat/:ultimo_mensaje', 
    //canActivate: [AuthGuard], 
    loadChildren: () => import('./pages/interior-chat/interior-chat.module').then(m => m.InteriorChatPageModule) },
  {
    path: 'login',
    loadChildren: () => import('./pages/login/login.module').then( m => m.LoginPageModule)
  },
  {
    path: 'profile',
    loadChildren: () => import('./pages/profile/profile.module').then( m => m.ProfilePageModule)
  },
  {
    path: 'register',
    loadChildren: () => import('./pages/register/register.module').then( m => m.RegisterPageModule)
  },
  {
    path: 'contacto',
    loadChildren: () => import('./pages/contacto/contacto.module').then( m => m.ContactoPageModule)
  },
  {
    path: 'detalle-contacto',
    loadChildren: () => import('./pages/detalle-contacto/detalle-contacto.module').then( m => m.DetalleContactoPageModule)
  },
  {
    path: 'nuevo-contacto',
    loadChildren: () => import('./pages/nuevo-contacto/nuevo-contacto.module').then( m => m.NuevoContactoPageModule)
  },
  {
    path: 'detalle-chat',
    loadChildren: () => import('./pages/detalle-chat/detalle-chat.module').then( m => m.DetalleChatPageModule)
  },
  {
    path: 'opciones',
    loadChildren: () => import('./pages/opciones/opciones.module').then( m => m.OpcionesPageModule)
  },
  {
    path: 'nuevo-chat',
    loadChildren: () => import('./pages/nuevo-chat/nuevo-chat.module').then( m => m.NuevoChatPageModule)
  },
  {
    path: 'solicitud-chat',
    loadChildren: () => import('./pages/solicitud-chat/solicitud-chat.module').then( m => m.SolicitudChatPageModule)
  },
  {
    path: 'opciones-chat',
    loadChildren: () => import('./pages/opciones-chat/opciones-chat.module').then( m => m.OpcionesChatPageModule)
  },
  {
    path: 'contactos',
    loadChildren: () => import('./pages/contactos/contactos.module').then( m => m.ContactosPageModule)
  },
  {
    path: 'opciones-grupo',
    loadChildren: () => import('./pages/opciones-grupo/opciones-grupo.module').then( m => m.OpcionesGrupoPageModule)
  },
  {
    path: 'cambiar-contrasena',
    loadChildren: () => import('./pages/cambiar-contrasena/cambiar-contrasena.module').then( m => m.CambiarContrasenaPageModule)
  },
  {
    path: 'algunos-puntos',
    loadChildren: () => import('./pages/algunos-puntos/algunos-puntos.module').then( m => m.AlgunosPuntosPageModule)
  },
  {
    path: 'nuevo-grupo',
    loadChildren: () => import('./pages/nuevo-grupo/nuevo-grupo.module').then( m => m.NuevoGrupoPageModule)
  },
  {
    path: 'detalle-chat-grupo',
    loadChildren: () => import('./pages/detalle-chat-grupo/detalle-chat-grupo.module').then( m => m.DetalleChatGrupoPageModule)
  },
  {
    path: 'editar-grupo',
    loadChildren: () => import('./pages/editar-grupo/editar-grupo.module').then( m => m.EditarGrupoPageModule)
  },
  {
    path: 'contacto2',
    loadChildren: () => import('./pages/contacto2/contacto2.module').then( m => m.Contacto2PageModule)
  },
  {
    path: 'editar-contacto',
    loadChildren: () => import('./pages/editar-contacto/editar-contacto.module').then( m => m.EditarContactoPageModule)
  },
  {
    path: 'editar-contacto2',
    loadChildren: () => import('./pages/editar-contacto2/editar-contacto2.module').then( m => m.EditarContacto2PageModule)
  },
  {
    path: 'language',
    loadChildren: () => import('./pages/language/language.module').then( m => m.LanguagePageModule)
  },
  {
    path: 'splash',
    loadChildren: () => import('./pages/splash/splash.module').then( m => m.SplashPageModule)
  },
  {
    path: 'bienvenida',
    loadChildren: () => import('./pages/bienvenida/bienvenida.module').then( m => m.BienvenidaPageModule)
  },
  {
    path: 'support',
    loadChildren: () => import('./pages/support/support.module').then( m => m.SupportPageModule)
  },
  {
    path: 'palabras-recuperacion',
    loadChildren: () => import('./pages/palabras-recuperacion/palabras-recuperacion.module').then( m => m.PalabrasRecuperacionPageModule)
  },
  // Calculadora e icono de la app: solo en Android (ver funciones-camuflaje.ts)
  ...RUTAS_CAMUFLAJE,
  {
    path: 'notas',
    loadChildren: () => import('./pages/notas/notas.module').then( m => m.NotasPageModule)
  },
  {
    path: 'quemar-mensajes',
    loadChildren: () => import('./pages/quemar-mensajes/quemar-mensajes.module').then( m => m.QuemarMensajesPageModule)
  },
  {
    path: 'perfil',
    loadChildren: () => import('./pages/perfil/perfil.module').then( m => m.PerfilPageModule)
  },
  {
    path: 'editar-perfil',
    loadChildren: () => import('./pages/editar-perfil/editar-perfil.module').then( m => m.EditarPerfilPageModule)
  },
  {
    path: 'imagen',
    loadChildren: () => import('./pages/imagen/imagen.module').then( m => m.ImagenPageModule)
  },
  {
    path: 'usuarios-bloqueados',
    loadChildren: () => import('./pages/usuarios-bloqueados/usuarios-bloqueados.module').then( m => m.UsuariosBloqueadosPageModule)
  },
  {
    path: 'modal-reporte-usuario',
    loadChildren: () => import('./pages/modal-reporte-usuario/modal-reporte-usuario.module').then( m => m.ModalReporteUsuarioPageModule)
  },
  {
    path: 'modal-reporte-chat',
    loadChildren: () => import('./pages/modal-reporte-chat/modal-reporte-chat.module').then( m => m.ModalReporteChatPageModule)
  },
  {
    path: 'clave-seguridad',
    loadChildren: () => import('./pages/clave-seguridad/clave-seguridad.module').then( m => m.ClaveSeguridadPageModule)
  },
  {
    path: 'bloqueo-seguridad',
    loadChildren: () => import('./pages/bloqueo-seguridad/bloqueo-seguridad.module').then( m => m.BloqueoSeguridadPageModule)
  },
  {
    path: 'grupos',
    loadChildren: () => import('./pages/grupos/grupos.module').then( m => m.GruposPageModule)
  },
  {
    path: 'actualizacion',
    loadChildren: () => import('./pages/actualizacion/actualizacion.module').then( m => m.ActualizacionPageModule)
  },









];
@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules })
  ],
  exports: [RouterModule]
})
export class AppRoutingModule {}


