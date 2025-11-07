import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, NavigationEnd } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { Dropdown } from "../dropdown/dropdown";
import { Filter } from "../filter/filter";
import { SearchService } from '../../services/search.service';
import { ChatServiceFacade } from '../../services/chat.service';
import { NotificationService } from '../../services/notification.service';
import { NotificationApiService } from '../../core/services/notification-api.service';
import { HostListener, ElementRef, ViewChild } from '@angular/core';
import { NotificacionDto } from '../../core/models/notification.models';
import { UserService } from '../../services/user.service';
import { AuthService } from '../../core/services/auth.service';
import { PermissionService } from '../../services/permission.service';
import { Usuario } from '../../core/models/usuario.model';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterModule, Dropdown, Filter, FormsModule, CommonModule],
  templateUrl: './header.html',
  styleUrl: './header.scss'
})
export class Header implements OnInit, OnDestroy {
  searchTerm = '';
  searchResults: any[] = [];
  isSearching = false;
  isHomePage = false;
  isLoggedIn = false;
  
  private searchSubscription?: Subscription;
  private routerSubscription?: Subscription;
  private usuarioSubscription?: Subscription;

  public tipoUsuarioNombre: string | null = null;

  // Notificaciones dropdown
  showNotif = false;
  recentNotifs: (NotificacionDto & { read?: boolean })[] = [];
  loadingNotifs = false;
  @ViewChild('notifMenu') notifMenu?: ElementRef<HTMLElement>;
  @ViewChild('notifBtn') notifBtn?: ElementRef<HTMLElement>;

  constructor(
    private router: Router,
    private searchService: SearchService,
    public chatFacade: ChatServiceFacade,
    public notif: NotificationService,
    private notifApi: NotificationApiService,
    private userService: UserService,
    private authService: AuthService,
    public perm: PermissionService
  ) {}

  ngOnInit(): void {
    // Comprobar estado de autenticación
    this.isLoggedIn = this.authService.isAuthenticated();
    
    // Si el usuario está autenticado, inicializar servicios de chat y notificaciones
    if (this.isLoggedIn) {
      this.chatFacade.loadChats();
      this.chatFacade.startAutoRefresh(4000);
      this.notif.startPolling(7000);
      this.perm.loadMine();
    }

    // Suscribirse al usuario actual para obtener el tipo de usuario y mostrarlo en el header
    this.usuarioSubscription = this.userService.getUsuarioActual().subscribe(u => {
      this.tipoUsuarioNombre = this.determineTipoUsuarioNombre(u);
    });

    // Detectar la ruta actual y cambios de ruta
    this.isHomePage = this.router.url === '/' || this.router.url === '/home';
    
    this.routerSubscription = this.router.events
      .pipe(filter(event => event instanceof NavigationEnd))
      .subscribe((event: any) => {
        this.isHomePage = event.url === '/' || event.url === '/home';
        // Actualizar estado de autenticación cuando cambia la ruta
        this.isLoggedIn = this.authService.isAuthenticated();
      });
  }

  private determineTipoUsuarioNombre(u: Usuario | null): string | null {
    if (!u) return null;
    // Varias APIs pueden devolver el nombre del tipo en diferentes lugares;
    // intentamos las rutas más comunes observadas en el repo.
    return (
      u.tipoUsuario?.nombreTipoUsuario ||
      // Algunos endpoints devuelven el nombre directamente en la raíz
      (u as any).nombreTipoUsuario ||
      // O puede venir en el subTipo
      u.subTipoUsuario?.nombreTipoUsuario ||
      // Algunas entidades usan nombreSubTipoUsuario
      (u.subTipoUsuario as any)?.nombreSubTipoUsuario ||
      null
    );
  }

  ngOnDestroy(): void {
    if (this.searchSubscription) {
      this.searchSubscription.unsubscribe();
    }
    if (this.routerSubscription) {
      this.routerSubscription.unsubscribe();
    }
    if (this.usuarioSubscription) {
      this.usuarioSubscription.unsubscribe();
    }
  }
  
  goToLogin(): void {
    this.router.navigate(['/login']);
  }

  onSearch(event: Event): void {
    event.preventDefault();
    if (this.searchTerm.trim()) {
      // Navegar a la página de resultados de búsqueda
      this.router.navigate(['/search-results'], {
        queryParams: { q: this.searchTerm.trim() }
      });
      this.searchTerm = '';
    }
  }

  private looksLikeUsername(term: string): boolean {
    // Un username típicamente:
    // - Empieza con @ o no tiene espacios
    // - No contiene espacios
    // - Es relativamente corto
    return term.startsWith('@') || (!term.includes(' ') && term.length <= 30);
  }

  onSearchInput(): void {
    // Funcionalidad de búsqueda predictiva/autocompletar
    if (this.searchTerm.length > 2) {
      console.log('Búsqueda predictiva:', this.searchTerm);
      // Aquí podrías mostrar sugerencias en tiempo real
    }
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.onSearch(event);
    }
  }

  private navigateToProfile(username: string): void {
    console.log('Navegando al perfil desde header:', username);
    
    // Limpiar el @ si existe
    const cleanUsername = username.startsWith('@') ? username.substring(1) : username;
    
    this.router.navigate(['/profile', cleanUsername]).then(success => {
      if (success) {
        console.log('Navegación exitosa al perfil de:', cleanUsername);
        this.clearSearch();
      } else {
        console.error('No se pudo navegar al perfil del usuario:', cleanUsername);
        alert(`No se encontró el perfil del usuario: ${cleanUsername}`);
      }
    }).catch(error => {
      console.error('Error al navegar al perfil:', error);
      alert(`Error al buscar el perfil del usuario: ${cleanUsername}`);
    });
  }

  clearSearch() {
    this.searchTerm = '';
    this.searchResults = [];
  }

  toggleNotifMenu() {
    this.showNotif = !this.showNotif;
    if (this.showNotif) this.loadRecentNotifs();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (!this.showNotif) return;
    const target = event.target as Node;
    const menuEl = this.notifMenu?.nativeElement;
    const btnEl = this.notifBtn?.nativeElement;
    const clickInsideMenu = menuEl ? menuEl.contains(target) : false;
    const clickOnButton = btnEl ? btnEl.contains(target) : false;
    if (!clickInsideMenu && !clickOnButton) {
      this.showNotif = false;
    }
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.showNotif) this.showNotif = false;
  }

  private loadRecentNotifs() {
    this.loadingNotifs = true;
    this.notif.getRecent(6).subscribe((list: NotificacionDto[]) => {
      this.recentNotifs = (list || []).slice(0, 6);
      this.loadingNotifs = false;
    }, () => { this.loadingNotifs = false; });
  }

  openNotification(n: NotificacionDto & { read?: boolean }) {
    const tipo = (n.tipo || '').toLowerCase();
    const isFollow = this.isFollowType(tipo);

    const navigateTo = (url: string) => {
      if (!n.leida && !n.read) {
        this.notifApi.markRead([n.id]).subscribe({
          next: () => {
            n.read = true;
            n.leida = true;
            const current = this.notif.unreadCount$.value;
            if (current > 0) this.notif.unreadCount$.next(current - 1);
          }
        });
      }
      this.showNotif = false;
      this.router.navigateByUrl(url);
    };

    // Si es seguimiento y no tenemos username, resolvemos por ID
    if (isFollow && (!n.usuarioEmisor?.username) && n.usuarioEmisor?.id) {
      this.userService.getPerfilPorId(n.usuarioEmisor.id).subscribe({
        next: (u) => {
          if (u?.username) navigateTo(`/profile/${u.username}`);
          else navigateTo(this.determineNavigationUrl(n));
        },
        error: () => navigateTo(this.determineNavigationUrl(n))
      });
      return;
    }

    navigateTo(this.determineNavigationUrl(n));
  }

  private isFollowType(tipo: string): boolean {
    const t = this.normalize(tipo);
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
    if (n.actionUrl) return n.actionUrl;
    const tipo = (n.tipo || '').toLowerCase();
    switch (tipo) {
      case 'follow':
      case 'nuevo seguidor':
      case 'seguidor':
      case 'seguimiento':
        if (n.usuarioEmisor?.username) return `/profile/${n.usuarioEmisor.username}`;
        return '/configuracion-profile/notificaciones';
      case 'like':
      case 'comment':
      case 'comentario':
        if (n.eventoRelacionado?.id) return '/calendario';
        if (n.usuarioEmisor?.username) return `/profile/${n.usuarioEmisor.username}`;
        return '/configuracion-profile/notificaciones';
      case 'event':
      case 'evento':
      case 'interesado':
      case 'interesado en evento':
      case 'invitación a colaborar':
      case 'invitacion a colaborar':
        return '/calendario';
      case 'system':
      case 'sistema':
        return '/mis-eventos';
      default:
        if (n.usuarioEmisor?.username && !n.eventoRelacionado?.id) return `/profile/${n.usuarioEmisor.username}`;
        return '/configuracion-profile/notificaciones';
    }
  }

  onFilterChange(tipoUsuario: string): void {
    console.log('Filtro seleccionado en header:', tipoUsuario);
    // El componente Filter ahora maneja la navegación directamente
    // Este método se mantiene para compatibilidad futura
  }
}



