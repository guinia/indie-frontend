import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { NotificationApiService } from '../../core/services/notification-api.service';
import { NotificacionDto } from '../../core/models/notification.models';
import { UserService } from '../../services/user.service';

@Component({
  selector: 'app-notificaciones',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './notificaciones.html',
  styleUrl: './notificaciones.scss'
})
export class Notificaciones implements OnInit, OnDestroy {
  notifications: (NotificacionDto & { read: boolean })[] = [];
  loading = true;
  activeFilter: 'all' | 'unread' = 'all';
  filteredNotifications: (NotificacionDto & { read: boolean })[] = [];
  
  // Mapa de avatars por ID de usuario
  avatarMap: Record<string, string> = {};
  private _avatarObjectUrls: string[] = [];
  
  constructor(
    private api: NotificationApiService, 
    private router: Router,
    private userService: UserService
  ) {}

  ngOnInit(): void {
    this.loadNotifications();
  }

  private loadNotifications(): void {
    this.loading = true;
    // Obtener recientes (como "todas") y no leídas para marcar estado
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
            this.applyFilter(this.activeFilter);
            this.loadAvatars();
            this.loading = false;
          },
          error: () => {
            // Si falla unread, mostrar todas como leídas para evitar falsos badges
            this.notifications = (all || []).map(n => ({ ...n, read: true }));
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
          // Sin avatar - se usará placeholder por defecto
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

  markAsRead(notification: NotificacionDto & { read: boolean }): void {
    if (notification.read) return;
    const id = notification.id;
    this.api.markRead([id]).subscribe({
      next: () => {
        notification.read = true;
      },
      error: () => {
        // fallback visual: mantener como no leída si falla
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
    const t = (type || '').toLowerCase();
    switch (t) {
      case 'follow': return 'bi-person-plus';
      case 'like': return 'bi-heart';
      case 'comment': return 'bi-chat-dots';
      case 'event':
      case 'evento':
      case 'interes en evento':
      case 'interesado':
      case 'interesado en evento':
      case 'invitación a colaborar':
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

  open(n: NotificacionDto & { read: boolean }) {
    // Marca como leída y navega al destino según el tipo
    this.markAsRead(n);

    const tipo = (n.tipo || '').toLowerCase();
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
    this.router.navigateByUrl(url);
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

  private determineNavigationUrl(n: NotificacionDto): string {
    // Si ya tiene actionUrl específica, úsala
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
        // Para likes y comentarios, podríamos ir al evento o al perfil según el contexto
        if (n.eventoRelacionado?.id) {
          return `/calendario`; // O la ruta específica del evento si existe
        } else if (n.usuarioEmisor?.username) {
          return `/profile/${n.usuarioEmisor.username}`;
        }
        break;
        
      case 'event':
      case 'evento':
      case 'interes en evento':
      case 'interesado':
      case 'interesado en evento':
      case 'invitación a colaborar':
      case 'invitacion a colaborar':
        // Para eventos, ir al calendario o al evento específico
        if (n.eventoRelacionado?.id) {
          return `/calendario`; // O la ruta específica del evento si existe
        }
        return `/calendario`;
        
      case 'system':
      case 'sistema':
        // Para notificaciones del sistema, ir a mis eventos o configuración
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



