import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { NotificationApiService } from '../../core/services/notification-api.service';
import { NotificationPreferencesApiService, NotificationPreferenceItem } from '../../core/services/notification-preferences-api.service';
import { NotificacionDto } from '../../core/models/notification.models';
import { UserService } from '../../services/user.service';
import { PermissionService } from '../../services/permission.service';
import Swal from 'sweetalert2';
import { ColaboracionApiService, EstadoColaboracion } from '../../core/services/colaboracion-api.service';
import { switchMap } from 'rxjs/operators';
import { PublicConfigService, NotificationsPublicConfig } from '../../core/services/public-config.service';

type NotificationItem = NotificacionDto & { read: boolean; collabProcessed?: boolean };

@Component({
  selector: 'app-notificaciones',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './notificaciones.html',
  styleUrl: './notificaciones.scss'
})
export class Notificaciones implements OnInit, OnDestroy {
  notifications: NotificationItem[] = [];
  loading = true;
  activeFilter: 'all' | 'unread' = 'all';
  filteredNotifications: NotificationItem[] = [];
  // Preferencias
  prefLoading = true;
  preferences: NotificationPreferenceItem[] = [];
  prefDirty = false;
  private allPreferences: NotificationPreferenceItem[] = [];
  
  // Mapa de avatars por ID de usuario
  avatarMap: Record<string, string> = {};
  private _avatarObjectUrls: string[] = [];
  // Admin config maps
  private _emailByType: Record<string, boolean> = {};
  private _disabledByType: Record<string, boolean> = {};
  // Preferencias de email por tipo (UI state)
  emailPrefs: Record<string, boolean> = {};
  
  constructor(
    private api: NotificationApiService, 
    private router: Router,
    private userService: UserService,
    private colaboracionApi: ColaboracionApiService,
    private prefApi: NotificationPreferencesApiService,
    public perm: PermissionService,
    private publicCfg: PublicConfigService
  ) {}

  ngOnInit(): void {
    this.loadPreferences();
    this.loadNotifications();
    this.loadNotificationsAdminConfig();
  }

  private loadNotificationsAdminConfig(): void {
    try {
      this.publicCfg.loadNotificationsConfig();
      this.publicCfg.notificationsConfig$().subscribe((cfg: NotificationsPublicConfig | null) => {
        const emailMap: Record<string, boolean> = {};
        const disMap: Record<string, boolean> = {};
        for (const it of (cfg?.items || [])) {
          const key = this.normalize(it.name || '');
          emailMap[key] = !!it.notificarPorMail;
          disMap[key] = it.generaNotificacion === false;
        }
        this._emailByType = emailMap;
        this._disabledByType = disMap;
        // Completar emailPrefs con defaults admin si faltan entradas
        try {
          for (const it of this.allPreferences || []) {
            const key = this.normalize(it.tipo);
            if (!(key in this.emailPrefs)) {
              this.emailPrefs[key] = !!emailMap[key];
            }
          }
        } catch {}
      });
    } catch {
      // if public endpoint is unavailable, ignore
      this._emailByType = {};
      this._disabledByType = {};
    }
  }

  private loadPreferences(): void {
    this.prefLoading = true;
    this.prefApi.getMine().subscribe({
      next: (res) => {
        // Guardar todas las preferencias recibidas
        const all = (res?.items || []).map(it => ({ tipo: it.tipo, enabled: !!it.enabled }));
        // Conservar copia completa para no perder estado al guardar
        this.allPreferences = all;
        // Mostrar/ocultar "Nuevo comentario" segÃºn permiso "Perfil publico"
        const canShowNewComment = this.perm.has('Perfil publico');
        this.preferences = all.filter(p => canShowNewComment || !this.isNewCommentPref(p.tipo));
        // Inicializar preferencias de email por tipo
        this.emailPrefs = {};
        for (const it of all) {
          const key = this.normalize(it.tipo);
          const adminDefault = !!this._emailByType[key];
          const value = typeof (it as any).email === 'boolean' ? !!(it as any).email : adminDefault;
          this.emailPrefs[key] = value;
        }
        this.prefLoading = false;
      },
      error: () => { this.preferences = []; this.prefLoading = false; }
    });
  }

  togglePref(item: NotificationPreferenceItem): void {
    if (this.isDisabledByAdmin(item.tipo)) return;
    item.enabled = !item.enabled;
    this.prefDirty = true;
  }

  savePrefs(): void {
    if (!this.prefDirty) return;
    // Mezclar cambios visibles sobre el conjunto completo original
    const all: NotificationPreferenceItem[] = this.allPreferences || [];
    const mapVisible = new Map(
      this.preferences.map(p => [this.normalize(p.tipo), !!p.enabled] as const)
    );
    const payload = (all.length ? all : this.preferences).map(p => {
      const key = this.normalize(p.tipo);
      const enabled = mapVisible.has(key) ? (mapVisible.get(key) as boolean) : !!p.enabled;
      const obj: any = { tipo: p.tipo, enabled };
      if (this.isEmailConfigurable(p.tipo)) {
        obj.email = this.getEmailPref(p.tipo);
      }
      return obj;
    });

    this.prefApi.updateMine(payload).subscribe({
      next: (res) => {
        // Actualizar copia completa y vista con la misma lÃ³gica de permiso
        const updatedAll = (res?.items || []).map(it => ({ tipo: it.tipo, enabled: !!it.enabled, email: (it as any).email }));
        this.allPreferences = updatedAll;
        const canShowNewComment = this.perm.has('Perfil publico');
        this.preferences = updatedAll.filter(p => canShowNewComment || !this.isNewCommentPref(p.tipo));
        // Actualizar mapa de email segun respuesta o defaults admin
        this.emailPrefs = {};
        for (const it of updatedAll) {
          const key = this.normalize(it.tipo);
          const adminDefault = !!this._emailByType[key];
          const value = typeof (it as any).email === 'boolean' ? !!(it as any).email : adminDefault;
          this.emailPrefs[key] = value;
        }
        this.prefDirty = false;
      },
      error: () => { Swal.fire({ icon: 'error', title: 'No se pudieron guardar preferencias' }); }
    });
  }

  /**
   * Formatea el nombre del tipo de notificación con tildes correctas
   */
  formatNotificationType(tipo: string): string {
    const formattedNames: Record<string, string> = {
      'Colaboracion aceptada': 'Colaboración aceptada',
      'Colaboracion rechazada': 'Colaboración rechazada',
      'Comentario denunciado eliminado': 'Comentario denunciado eliminado',
      'Denuncia rechazada': 'Denuncia rechazada',
      'Invitacion a colaborar': 'Invitación a colaborar',
      'Nuevo comentario': 'Nuevo comentario',
      'Nuevo interesado en evento': 'Nuevo interesado en evento',
      'Nuevo seguidor': 'Nuevo seguidor'
    };
    return formattedNames[tipo] || tipo;
  }

  isCollaborationInvite(notification: NotificationItem): boolean {
    const normalizedType = this.normalize(notification.tipo || '');
    if (normalizedType.includes('invitacion a colaborar')) {
      return true;
    }
    const normalizedContent = this.normalize(notification.contenidoNotificacion || '');
    return normalizedContent.includes('invitacion a colaborar');
  }

  onAcceptInvite(event: Event, notification: NotificationItem): void {
    event.stopPropagation();
    this.procesarInvitacion(notification, 'ACEPTADA', {
      title: 'Colaboracion aceptada',
      text: 'Has aceptado la invitacion exitosamente.',
      icon: 'success'
    });
  }

  onRejectInvite(event: Event, notification: NotificationItem): void {
    event.stopPropagation();
    this.procesarInvitacion(notification, 'RECHAZADA', {
      title: 'Colaboracion rechazada',
      text: 'Has rechazado la invitacion exitosamente.',
      icon: 'info'
    });
  }

  private procesarInvitacion(
    notification: NotificationItem,
    nuevoEstado: EstadoColaboracion,
    feedback: { title: string; text: string; icon: 'success' | 'info' }
  ): void {
    const eventoId = notification.eventoRelacionado?.id || notification.idEvento || null;
    const usuarioId = this.userService.getIdUsuarioActual();

    if (!eventoId) {
      Swal.fire({
        icon: 'error',
        title: 'No se encontro el evento',
        text: 'No pudimos identificar el evento asociado a la invitacion.',
        confirmButtonText: 'Cerrar'
      });
      return;
    }

    if (!usuarioId) {
      Swal.fire({
        icon: 'error',
        title: 'Sesion requerida',
        text: 'Debes iniciar sesion para gestionar colaboraciones.',
        confirmButtonText: 'Iniciar sesion'
      });
      return;
    }

    Swal.fire({
      title: 'Procesando...',
      allowEscapeKey: false,
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });

    this.colaboracionApi.buscarPorUsuarioEventoEstado(usuarioId, eventoId, 'PENDIENTE')
      .pipe(
        switchMap(colaboracion => this.colaboracionApi.actualizarEstado(colaboracion, nuevoEstado))
      )
      .subscribe({
        next: () => {
          Swal.close();
          this.markAsRead(notification);
          notification.read = true;
          notification.collabProcessed = true;
          Swal.fire({
            icon: feedback.icon,
            title: feedback.title,
            text: feedback.text,
            confirmButtonText: 'Entendido'
          });
        },
        error: (error) => {
          Swal.close();
          let message = 'Ocurrio un error al procesar la invitacion. Intentalo nuevamente.';
          if (error instanceof Error && error.message === 'COLABORACION_NO_ENCONTRADA') {
            message = 'No encontramos una colaboracion pendiente para este evento. Es posible que ya haya sido gestionada.';
          }

          Swal.fire({
            icon: 'error',
            title: 'No se pudo completar la accion',
            text: message,
            confirmButtonText: 'Cerrar'
          });
        }
      });
  }

  private loadNotifications(): void {
    this.loading = true;
    // Obtener recientes (como "todas") y no leidas para marcar estado
    const recentLimit = 50;
    this.api.getRecent(recentLimit).subscribe({
      next: (all) => {
        this.api.getUnread().subscribe({
          next: (unread) => {
            const unreadIds = new Set((unread || []).map(n => n.id));
            const mapped = (all || []).map(n => ({ ...n, read: !unreadIds.has(n.id) }));
            // Ordenar por fecha si existe
            mapped.sort((a, b) => {
              const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
              const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
              return tb - ta;
            });
            this.notifications = mapped;
            // Ajustar acciones de invitaciones segun estado real de colaboracion
            this.ensureInviteActionState();
            this.applyFilter(this.activeFilter);
            this.loadAvatars();
            this.loading = false;
          },
          error: () => {
            // Si falla unread, mostrar todas como leidas para evitar falsos badges
            this.notifications = (all || []).map(n => ({ ...n, read: true }));
            this.ensureInviteActionState();
            this.applyFilter(this.activeFilter);
            this.loadAvatars();
            this.loading = false;
          }
        });
      },
      error: () => {
        this.notifications = [];
        this.filteredNotifications = [];
        this.loading = false;
      }
    });
  }

  // Verifica en backend si la invitacion sigue pendiente; si no, oculta acciones
  private ensureInviteActionState(): void {
    const uid = this.userService.getIdUsuarioActual?.();
    if (!uid) return;
    for (const n of this.notifications) {
      if (!this.isCollaborationInvite(n)) continue;
      const eventoId = (n as any).eventoRelacionado?.id || (n as any).idEvento;
      if (!eventoId) continue;
      this.colaboracionApi.buscarPorUsuarioEventoEstado(uid, eventoId, 'PENDIENTE').subscribe({
        next: () => {
          // Sigue pendiente -> mostrar acciones (collabProcessed = false)
          n.collabProcessed = false;
        },
        error: (err) => {
          // Si no hay colaboracion pendiente (404 mapeado a Error('COLABORACION_NO_ENCONTRADA')) ocultar acciones
          if (err instanceof Error && err.message === 'COLABORACION_NO_ENCONTRADA') {
            n.collabProcessed = true;
          }
        }
      });
    }
  }

  ngOnDestroy(): void {
    // Limpiar URLs de objetos para evitar memory leaks
    this._avatarObjectUrls.forEach(url => URL.revokeObjectURL(url));
  }

  private loadAvatars(): void {
    const userIds = Array.from(new Set(
      this.notifications
        .map(n => n.usuarioEmisor?.id)
        .filter(Boolean)
    )) as string[];

    userIds.forEach(userId => {
      if (this.avatarMap[userId]) return; // Ya cargado

      this.userService.getFotoPerfilBlobById(userId).subscribe({
        next: (blob: Blob) => {
          if (!blob || blob.size === 0) return;
          const url = URL.createObjectURL(blob);
          this.avatarMap[userId] = url;
          this._avatarObjectUrls.push(url);
        },
        error: () => {
          // Sin avatar - se usara placeholder por defecto
        }
      });
    });
  }

  applyFilter(filter: 'all' | 'unread'): void {
    this.activeFilter = filter;
    if (filter === 'all') {
      this.filteredNotifications = [...this.notifications];
    } else {
      this.filteredNotifications = this.notifications.filter(notification => !notification.read);
    }
  }

  markAsRead(notification: NotificationItem): void {
    if (notification.read) return;
    const id = notification.id;
    this.api.markRead([id]).subscribe({
      next: () => {
        notification.read = true;
      },
      error: () => {
        // fallback visual: mantener como no leida si falla
      }
    });
  }

  markAllAsRead(): void {
    const ids = this.notifications.filter(n => !n.read).map(n => n.id);
    if (ids.length === 0) return;
    this.api.markRead(ids).subscribe({
      next: () => {
        this.notifications = this.notifications.map(n => ({ ...n, read: true }));
        this.applyFilter(this.activeFilter);
      }
    });
  }

  getIconForType(type?: string): string {
    const t = this.normalize(type || '');
    switch (t) {
      case 'follow': return 'bi-person-plus';
      case 'like': return 'bi-heart';
      case 'comment': return 'bi-chat-dots';
      case 'event':
      case 'evento':
      case 'interes en evento':
      case 'interesado':
      case 'interesado en evento':
      case 'invitacion a colaborar':
        return 'bi-calendar-event';
      case 'system': return 'bi-bell';
      default: return 'bi-bell';
    }
  }

  getNotificationCount(): number {
    return this.notifications.filter(notification => !notification.read).length;
  }

  getUserAvatar(notification: NotificacionDto): string {
    const userId = notification.usuarioEmisor?.id;
    if (userId && this.avatarMap[userId]) {
      return this.avatarMap[userId];
    }
    // Placeholder por defecto - usar el avatar placeholder del proyecto
    return 'assets/avatar-placeholder.svg';
  }

  onAvatarError(event: Event): void {
    const target = event.target as HTMLImageElement;
    if (target) {
      target.src = 'assets/avatar-placeholder.svg';
    }
  }

  open(n: NotificationItem) {
    // Marca como leida y navega al destino segun el tipo
    this.markAsRead(n);

    const tipo = this.normalize(n.tipo || '');
    const isFollow = this.isFollowType(tipo);

    // Si es de seguimiento y falta username, resolverlo por ID
    if (isFollow && (!n.usuarioEmisor?.username) && n.usuarioEmisor?.id) {
      this.userService.getPerfilPorId(n.usuarioEmisor.id).subscribe({
        next: (u) => {
          if (u?.username) {
            this.router.navigateByUrl(`/profile/${u.username}`);
            console.log('Navegando al perfil de usuario:', u.username);
          } else {
            // Fallback si no viene username
            const url = this.determineNavigationUrl(n);
            this.router.navigateByUrl(url);
          }
        },
        error: () => {
          const url = this.determineNavigationUrl(n);
          this.router.navigateByUrl(url);
        }
      });
      return;
    }

    const url = this.determineNavigationUrl(n);
    if (url.startsWith('/profile/')) {
      const parts = url.split('/');
      const username = parts[parts.length - 1];
      if (username) {
        this.userService.getPerfilPorUsername(username).subscribe({
          next: () => this.router.navigateByUrl(url),
          error: () => {
            const fb = this.computeFallbackUrl(n);
            this.router.navigateByUrl(fb);
          }
        });
        return;
      }
    }
    this.router.navigateByUrl(url);
  }

  private computeFallbackUrl(n: NotificacionDto): string {
    // Preferir evento relacionado si existe
    if (n.eventoRelacionado?.id) {
      return '/calendario';
    }
    const tipo = this.normalize(n.tipo || '');
    if (tipo.includes('coment')) {
      return '/calendario';
    }
    // Último recurso: volver al centro de notificaciones
    return '/configuracion-profile/notificaciones';
  }

  private isFollowType(tipo: string): boolean {
    const t = this.normalize(tipo);
    // Considerar nombres provenientes de BD (e.g., "Nuevo seguidor")
    // y variantes comunes sin acentos
    return t.includes('seguidor') || t.includes('follow');
  }

  private normalize(s: string): string {
    return (s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]+/g, '')
      .trim();
  }

  private isNewCommentPref(label: string): boolean {
    const s = this.normalize(label);
    // Solo coincidir con la preferencia especÃ­fica de nuevo comentario
    return s.includes('nuevo comentario');
  }

  // Admin config helpers for preferences
  hasEmailInfo(label: string): boolean {
    const key = this.normalize(label);
    return Object.prototype.hasOwnProperty.call(this._emailByType, key);
  }

  isEmailEnabledFor(label: string): boolean {
    const key = this.normalize(label);
    return !!this._emailByType[key];
  }

  isDisabledByAdmin(label: string): boolean {
    const key = this.normalize(label);
    return !!this._disabledByType[key];
  }

  isEmailConfigurable(label: string): boolean {
    const key = this.normalize(label);
    return this._emailByType[key] === true;
  }

  getEmailPref(label: string): boolean {
    const key = this.normalize(label);
    const adminDefault = !!this._emailByType[key];
    const val = this.emailPrefs[key];
    return typeof val === 'boolean' ? val : adminDefault;
  }

  toggleEmailPref(item: NotificationPreferenceItem): void {
    if (!this.isEmailConfigurable(item.tipo)) return;
    const key = this.normalize(item.tipo);
    const current = this.getEmailPref(item.tipo);
    this.emailPrefs[key] = !current;
    this.prefDirty = true;
  }

  private determineNavigationUrl(n: NotificacionDto): string {
    // Si ya tiene actionUrl especifica, usala
    if (n.actionUrl) {
      return n.actionUrl;
    }

    const tipo = (n.tipo || '').toLowerCase();
    
    switch (tipo) {
      case 'follow':
      case 'nuevo seguidor':
      case 'seguidor':
      case 'seguimiento':
        // Para notificaciones de seguimiento, ir al perfil del usuario
        if (n.usuarioEmisor?.username) {
          return `/profile/${n.usuarioEmisor.username}`;
        }
        break;
        
      case 'like':
      case 'comment':
      case 'comentario':
        // Para likes y comentarios, podriamos ir al evento o al perfil segun el contexto
        if (n.eventoRelacionado?.id) {
          return `/calendario`; // O la ruta especifica del evento si existe
        } else if (n.usuarioEmisor?.username) {
          return `/profile/${n.usuarioEmisor.username}`;
        }
        break;
        
      case 'event':
      case 'evento':
      case 'interes en evento':
      case 'interesado':
      case 'interesado en evento':
      case 'invitacion a colaborar':
        // Para eventos, ir al calendario o al evento especifico
        if (n.eventoRelacionado?.id) {
          return `/calendario`; // O la ruta especifica del evento si existe
        }
        return `/calendario`;
        
      case 'system':
      case 'sistema':
        // Para notificaciones del sistema, ir a mis eventos o configuracion
        return `/mis-eventos`;
        
      default:
        // Por defecto, si hay usuarioEmisor y no hay evento, ir al perfil
        if (n.usuarioEmisor?.username && !n.eventoRelacionado?.id) {
          return `/profile/${n.usuarioEmisor.username}`;
        }
        return '/configuracion-profile/notificaciones';
    }

    return '/configuracion-profile/notificaciones';
  }
}



