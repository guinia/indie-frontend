import { Routes } from '@angular/router';
import { AuthGuard } from './core/guards/auth.guard';
import { AdminGuard } from './core/guards/admin.guard';
import { AuthAlertGuard } from './core/guards/auth-alert.guard';
import { NotFoundRedirectGuard } from './core/guards/not-found-redirect.guard';
import { ConfiguracionProfile } from './pages/configuracion-profile/configuracion-profile';
import { Calendario } from './pages/calendario/calendario';
import { DatosPersonales } from './pages/datos-personales/datos-personales';
import { Reportes } from './pages/reportes/reportes';
import { AdminRoutes } from './pages/panel-admin/admin-routes';
import { ProfileComponent } from './pages/profile/profile';
import { Notificaciones } from './pages/notificaciones/notificaciones';
import { PermissionGuard } from './core/guards/permission.guard';
import { UsuariosSeguidos } from './pages/usuarios-seguidos/usuarios-seguidos';

export const routes: Routes = [
  // Home page (public)
  { 
    path: '', 
    redirectTo: 'home', 
    pathMatch: 'full' 
  },
  { 
    path: 'home', 
    loadComponent: () => import('./pages/home/home.component').then(m => m.HomeComponent),
    title: 'Inicio'
  },
  
  // Protected routes (with authentication alert)
  { 
    path: '',
    canActivate: [AuthAlertGuard],
    children: [
      { path: 'profile', component: ProfileComponent, canActivate: [import('./core/guards/permission.guard').then(m => m.PermissionGuard)], data: { permission: 'Perfil publico' } },
      { path: 'profile/:username', component: ProfileComponent },
      {
        path: 'search-results',
        loadComponent: () => import('./pages/search-results/search-results.component').then(m => m.SearchResultsComponent),
        title: 'Resultados de Búsqueda'
      },
      {
        path: 'eventos',
        loadComponent: () => import('./pages/eventos/eventos-list.component').then(m => m.EventosListComponent),
        title: 'Eventos'
      },
      {
        path: 'evento/:id',
        loadComponent: () => import('./pages/eventos/evento-detalle.component').then(m => m.EventoDetalleComponent),
        title: 'Detalle de Evento'
      },
      {
        path: 'artistas',
        loadComponent: () => import('./pages/artistas/artistas-list.component').then(m => m.ArtistasListComponent),
        title: 'Artistas'
      },
      {
        path: 'establecimientos',
        loadComponent: () => import('./pages/establecimientos/establecimientos-list.component').then(m => m.EstablecimientosListComponent),
        title: 'Establecimientos'
      },
      {
        path: 'chat',
        loadComponent: () => import('./pages/chat/chat.component').then(m => m.ChatComponent),
        title: 'Chat',
        canActivate: [/* AuthAlertGuard ya aplica arriba */ PermissionGuard],
        data: { permission: 'Mensajeria' }
      },
      {
        path: 'configuracion-profile',
        component: ConfiguracionProfile,
        title: 'Configuracion de Perfil',
        children: [
            { path: '', redirectTo: 'datos-personales', pathMatch: 'full' },
            { path: 'datos-personales', component: DatosPersonales, title: 'Datos Personales' },
            { path: 'usuarios-seguidos', component: UsuariosSeguidos, title: 'Usuarios Seguidos' },
            { 
              path: 'seguidores', 
              loadComponent: () => import('./pages/seguidores/seguidores').then(m => m.SeguidoresComponent), 
              title: 'Seguidores' 
            },
            { 
              path: 'usuarios-bloqueados', 
              loadComponent: () => import('./pages/usuarios-bloqueados/usuarios-bloqueados').then(m => m.UsuariosBloqueadosComponent), 
              title: 'Usuarios Bloqueados' 
            },
            { path: 'notificaciones', component: Notificaciones, title: 'Notificaciones' },
            { path: 'reportes', component: Reportes, title: 'Reportes', canActivate: [PermissionGuard], data: { permission: 'Visualizar Reportes y estadisticas' } },
            { 
              path: 'eventos-interesados', 
              loadComponent: () => import('./pages/eventos-interesados/eventos-interesados').then(m => m.EventosInteresadosComponent),
              title: 'Eventos Interesados' 
            }
        ] },
      // Mis eventos requiere permiso
      {
        path: 'mis-eventos',
        loadComponent: () => import('./pages/mis-eventos/mis-eventos').then(m => m.MisEventosComponent),
        title: 'Mis Eventos',
        canActivate: [PermissionGuard],
        data: { permission: 'Gestionar eventos' }
      },
      { path: 'calendario', component: Calendario, title: 'Calendario', canActivate: [PermissionGuard], data: { permission: 'Calendario' } }
    ]
  },

  // Rutas de autenticacion (sin proteccion)
  {
    path: 'login',
    loadComponent: () => import('./module/auth/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'register',
    loadComponent: () => import('./module/auth/register/register.component').then(m => m.RegisterComponent)
  },
  {
    path: 'terminos-y-condiciones',
    loadComponent: () => import('./pages/legal/terminos/terminos.component').then(m => m.TerminosComponent)
  },
  {
    path: 'politica-de-privacidad',
    loadComponent: () => import('./pages/legal/privacidad/privacidad.component').then(m => m.PrivacidadComponent)
  },
  {
    path: 'post-register',
    loadComponent: () => import('./module/auth/register/post-register/post-register.component').then(m => m.PostRegisterComponent)
  },
  {
    path: 'password-recovery',
    loadComponent: () => import('./module/auth/login/password-recovery/password-recovery.component').then(m => m.PasswordRecoveryComponent)
  },
  {
    path: 'new-password',
    loadComponent: () => import('./module/auth/login/new-password/new-password.component').then(m => m.NewPasswordComponent)
  },
  {
    path: 'verify-email',
    loadComponent: () => import('./module/auth/verify-email/verify-email.component').then(m => m.VerifyEmailComponent),
    title: 'Verificando correo'
  },
  {
    path: 'email-verified',
    loadComponent: () => import('./module/auth/verify-email/email-verified.component').then(m => m.EmailVerifiedComponent),
    title: 'Correo verificado'
  },

  // Ruta para el panel de administracion (protegida)
  {
    path: 'admin',
    canActivate: [AuthGuard, AdminGuard],
    canActivateChild: [AdminGuard],
    children: AdminRoutes
  },

  // Fallback: cualquier ruta desconocida va a home
  { path: '**', redirectTo: 'home', pathMatch: 'full' }
];
