import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, forkJoin, of, switchMap, catchError } from 'rxjs';
import { PopupService } from '../../services/popup.service';
import { UserService } from '../../services/user.service';
import { ReportesService } from '../../services/reportes.service';
import { Usuario } from '../../core/models/usuario.model';
import { EventCard } from '../../components/event-card/event-card';
import { Calendar } from "../../components/calendar/calendar";
import { Galleria } from "../../components/galleria/galleria";
import { PopupMessageComponent } from '../../components/popup-message/popup-message';
import { CommentsComponent } from '../../components/comments/comments';
import { CommonModule } from '@angular/common';
import { SeguimientoService } from '../../services/seguimiento.service';
import { FollowButtonComponent } from "../../components/follow-button/follow-button";
import { SeguimientoListComponent } from '../../components/seguimiento-list/seguimiento-list';
import { ShareButtonComponent } from "../../components/share-button/share-button";
import Swal from 'sweetalert2';
import { ChatApiService } from '../../core/services/chat-api.service';
import { UbicacionesService } from '../../services/ubicaciones.service';
import { MapViewComponent } from '../../components/map-view/map-view';
import { EventoService } from '../../services/evento.service';
import { ArchivoEventoService } from '../../services/archivo-evento.service';
import { ColaboradoresService } from '../../services/colaboradores.service';
import { PermissionService } from '../../services/permission.service';
import { PermissionApiService } from '../../core/services/permission-api.service';


interface ProfileEvent {
  id: number | string;
  title: string;
  date: string;
  time: string;
  location: string;
  image: string;
  creator: string;
  collaborator: string;
  collaborators: any[];
  images?: any[];
  interested: number;
  description: string;
  status?: 'creado' | 'borrador' | 'publicado' | 'finalizado';
  fechaHoraEvento?: string;
  isColab?: boolean;
}


@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, EventCard, Calendar, Galleria, PopupMessageComponent, CommentsComponent, FollowButtonComponent, SeguimientoListComponent, RouterLink, MapViewComponent, ShareButtonComponent],
  templateUrl: './profile.html',
  styleUrls: ['./profile.scss']
})
export class ProfileComponent implements OnInit, OnDestroy {
  
  perfil: Usuario | null = null;
  usuarioActual: Usuario | null = null;
  esPerfilPropio = false;
  tipoUsuarioDisplay = 'Usuario';
  profileImageUrl: string | null = null;
  private _avatarObjectUrl?: string;

  totalSeguidores = 0;
  totalSeguidos = 0;
  listaAbierta: null | 'seguidores' | 'seguidos' = null;  

  // Estados de bloqueo
  perfilBloqueado = false;
  bloqueoMutuo = false;
  cargandoPerfil = false;
  errorPerfil = '';
  
  // Menú de opciones
  showOptionsMenu = false;
  seguimientoData: any = null;
  
  popupMessage: string | null = null;
  popupVisible = false;

  // Marcadores para el mapa de perfil
  mapMarkers: { lat: number; lon: number; title?: string }[] = [];
  // Listado legible de ubicaciones mostradas bajo el mapa
  ubicacionesTexto: string[] = [];
  
  // Próximos eventos (carrusel)
  upcomingEvents: ProfileEvent[] = [];
  currentIndex: number = 0;
  visibleCount: number = 3;

  // Permisos del usuario dueño del perfil (target)
  private permisosPerfilTarget: Set<string> = new Set();

  
  private popupSub?: Subscription;
  private visibleSub?: Subscription;
  private routeParamsSub?: Subscription;
  private usuarioActualSub?: Subscription;

  constructor(
    private popupService: PopupService,
    private userService: UserService,
    private route: ActivatedRoute,
    private segSrv: SeguimientoService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private reportesService: ReportesService,
    private chatApi: ChatApiService,
    private ubicacionesService: UbicacionesService,
    private eventoService: EventoService,
    private archivoEventoService: ArchivoEventoService,
    private colaboradoresService: ColaboradoresService,
    private permApi: PermissionApiService,
    public perm: PermissionService
  ) {}

  private normalizePerm(s: string): string {
    return (s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]+/g, '')
      .trim();
  }

  private cargarPermisosPerfilTarget(userId: string | null | undefined): void {
    if (!userId) {
      this.permisosPerfilTarget = new Set();
      return;
    }
    this.permApi.permissionsOf(userId).subscribe({
      next: (res) => {
        const names = (res?.permisos || []).map(p => this.normalizePerm(p));
        this.permisosPerfilTarget = new Set(names);
      },
      error: (err) => {
        console.warn('No se pudieron cargar los permisos del perfil', err);
        this.permisosPerfilTarget = new Set();
      }
    });
  }

  private perfilTargetTienePermiso(nombre: string): boolean {
    const key = this.normalizePerm(nombre);
    return this.permisosPerfilTarget.has(key);
  }

  get puedeVerUbicaciones(): boolean {
    if (!this.perfil?.id) return false;
    return this.perfilTargetTienePermiso('Geolocalizacion');
  }

  get puedeVerContenidoDigital(): boolean {
    if (!this.perfil?.id) return false;
    return this.perfilTargetTienePermiso('Contenido digital');
  }

  get puedeVerCalendario(): boolean {
    if (!this.perfil?.id) return false;
    return this.perfilTargetTienePermiso('Calendario');
  }

  get puedeVerComentarios(): boolean {
    if (!this.perfil?.id) return false;
    return this.perfilTargetTienePermiso('Seccion de comentarios');
  }

  private resolveTipoUsuario(usuario: Usuario | null | undefined): string {
    if (!usuario) return 'Usuario';
    const candidates: any[] = [
      (usuario as any).tipoUsuario?.nombreTipoUsuario,
      (usuario as any).tipoUsuario?.tipoUsuario,
      (usuario as any).tipoUsuario,
      (usuario as any).nombreTipoUsuario,
      (usuario as any).rol,
      (usuario as any).role,
      (usuario as any).subTipoUsuario?.tipoUsuario?.nombreTipoUsuario,
      (usuario as any).subTipoUsuario?.tipoUsuario,
      (usuario as any).subTipoUsuario?.nombreTipoUsuario,
      (usuario as any).subTipoUsuario?.nombreSubTipoUsuario
    ];

    const match = candidates.find(entry => {
      if (entry == null) return false;
      const value = entry.toString().trim();
      return value.length > 0;
    });

    return match ? match.toString().trim() : 'Usuario';
  }

  // Listener para cerrar menú al hacer clic fuera
  private documentClickListener = (event: Event) => {
    const target = event.target as HTMLElement;
    const optionsMenu = target.closest('.options-menu');
    
    // Si el clic fue dentro del menú de opciones, no hacer nada
    if (optionsMenu) return;
    
    // Si el menú está abierto y el clic fue fuera, cerrarlo
    if (this.showOptionsMenu) {
      this.showOptionsMenu = false;
    }
  };

  ngOnInit() {
    // Listener para cerrar menú al hacer clic fuera
    document.addEventListener('click', this.documentClickListener);
    
    this.usuarioActualSub = this.userService.getUsuarioActual().subscribe({
      next: (usuario: Usuario | null) => {
        this.usuarioActual = usuario;
        const usernameParam = this.route.snapshot.paramMap.get('username');

        if (usuario) {
          if (!usernameParam) {
            this.perfil = usuario;
            this.tipoUsuarioDisplay = this.resolveTipoUsuario(usuario);
            this.cargarPermisosPerfilTarget(this.perfil.id);
          } else if (this.perfil && this.perfil.id === usuario.id) {
            this.perfil = { ...this.perfil, ...usuario };
            this.tipoUsuarioDisplay = this.resolveTipoUsuario(this.perfil);
          }
        } else if (!usernameParam) {
          this.perfil = null;
          this.tipoUsuarioDisplay = 'Usuario';
        }

        this.esPerfilPropio = Boolean(this.perfil && usuario && this.perfil.id === usuario.id);
      },
      error: (err) => console.error('Error al obtener usuario actual:', err)
    });

    
    this.routeParamsSub = this.route.paramMap.subscribe(params => {
      const username = params.get('username');

      if (username) {
        this.cargarPerfilPorUsername(username);
      } else {
        
        if (this.usuarioActual) {
          this.perfil = this.usuarioActual;
          this.esPerfilPropio = true;
          this.tipoUsuarioDisplay = this.resolveTipoUsuario(this.perfil);
          if (this.perfil.id) this.cargarAvatar(this.perfil.id);
          if (this.perfil.id) this.cargarUbicacionesMapa(this.perfil.id);
          if (this.perfil.username) this.cargarEstadisticas(this.perfil.username);
          if (this.perfil.id) this.loadUpcomingEvents();
          this.cargarPermisosPerfilTarget(this.perfil.id);
        } else {
          this.perfil = {
            id: 'usuario-demo',
            emailUsuario: 'demo@example.com',
            nombreUsuario: 'Usuario Demo'
          } as Usuario;
          this.esPerfilPropio = false;
          this.tipoUsuarioDisplay = this.resolveTipoUsuario(this.perfil);
        }
      }
    });

    // Ajustar cantidad visible fija
    this.updateVisibleCount();
  
   
    this.popupSub = this.popupService.message$.subscribe(msg => this.popupMessage = msg);
    this.visibleSub = this.popupService.visible$.subscribe(v => this.popupVisible = v);
  }

  private cargarPerfilPorUsername(username: string): void {
    this.cargandoPerfil = true;
    this.errorPerfil = '';
    this.perfilBloqueado = false;
    this.bloqueoMutuo = false;

    // Primero verificar si YO bloqueé al usuario
    this.segSrv.usuariosBloqueados().subscribe({
      next: (response) => {
        const usuariosBloqueados = response.usuariosBloqueados || [];
        const yoBloqueeAlUsuario = usuariosBloqueados.some(usuario => 
          usuario.username === username || usuario.emailUsuario === username
        );

        if (yoBloqueeAlUsuario) {
          // YO bloqueé al usuario - no mostrar perfil
          this.perfilBloqueado = true;
          this.perfil = null;
          this.tipoUsuarioDisplay = 'Usuario';
          this.cargandoPerfil = false;
          this.errorPerfil = 'No puedes ver este perfil porque lo has bloqueado.';
        } else {
          // YO no lo bloqueé - intentar cargar perfil (el backend verificará si me bloqueó)
          this.intentarCargarPerfil(username);
        }
      },
      error: (err) => {
        console.warn('Error al verificar mis bloqueos, continuando con carga:', err);
        this.intentarCargarPerfil(username);
      }
    });
  }

  private intentarCargarPerfil(username: string): void {
    // El backend ahora maneja automáticamente la verificación de si fui bloqueado
    this.userService.getPerfilPorUsername(username).subscribe({
      next: (usuario) => {
        // Perfil cargado exitosamente - no hay bloqueos
        this.perfil = usuario;
        this.esPerfilPropio = this.usuarioActual?.id === usuario.id;
        this.tipoUsuarioDisplay = this.resolveTipoUsuario(usuario);
        this.cargandoPerfil = false;
        this.cargarPermisosPerfilTarget(usuario.id);

        // Registrar visualización del perfil si no es el perfil propio
        if (!this.esPerfilPropio && usuario.id) {
          this.registrarVisualizacionPerfil(usuario.id);
        }
        
        if (usuario.id) { this.cargarAvatar(usuario.id); this.cargarUbicacionesMapa(usuario.id); }
        if (usuario.id) { this.loadUpcomingEvents(); }
        if (usuario.username) {
          this.cargarEstadisticas(usuario.username);
          this.cargarEstadoSeguimiento(usuario.username);
        }
      },
      error: (err) => {
        console.error('Error al cargar perfil:', err);
        this.cargandoPerfil = false;
        
        // El backend ahora maneja automáticamente la verificación de bloqueo
        if (err.status === 403) {
          // Error 403 significa que fui bloqueado por el usuario
          this.perfilBloqueado = true;
          this.errorPerfil = err.error?.bloqueado 
            ? 'No puedes ver este perfil porque el usuario te bloqueó.'
            : 'No tienes permisos para ver este perfil.';
        } else if (err.status === 404) {
          this.errorPerfil = 'El usuario no existe o no fue encontrado.';
        } else if (err.status === 401) {
          this.errorPerfil = 'Tu sesión ha expirado. Por favor inicia sesión nuevamente.';
        } else {
          this.errorPerfil = 'Error al cargar el perfil del usuario.';
        }
        
        // Mantener información básica para mostrar error apropiado
        this.perfil = null;
        this.tipoUsuarioDisplay = 'Usuario';
        this.esPerfilPropio = false;
        this.totalSeguidores = 0;
        this.totalSeguidos = 0;
      }
    });
  }

  private cargarDatosDelPerfil(username: string): void {
    // Método legacy - redirige al método principal
    this.intentarCargarPerfil(username);
  }

  private cargarEstadisticas(username: string) {
    this.segSrv.estadisticas(username).subscribe({
      next: (r) => {
        this.totalSeguidores = r.totalSeguidores; 
        this.totalSeguidos = r.totalSeguidos;
      },
      error: (err) => {
        // El backend ahora puede devolver 403 si estoy bloqueado
        if (err.status === 403 && err.error?.bloqueado) {
          // Si me bloquearon, las estadísticas no están disponibles
          this.totalSeguidores = 0; 
          this.totalSeguidos = 0;
          console.warn('Estadísticas no disponibles - usuario bloqueado');
        } else {
          // Otros errores - usar valores por defecto
          this.totalSeguidores = 0; 
          this.totalSeguidos = 0;
        }
      }
    });
  }

  private cargarEstadoSeguimiento(username: string) {
    this.segSrv.verificar(username).subscribe({
      next: (estado) => {
        this.seguimientoData = estado;
      },
      error: (err) => {
        console.warn('Error al verificar estado de seguimiento:', err);
        this.seguimientoData = null;
      }
    });
  }



  volverAtras(): void {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      this.router.navigate(['/home']);
    }
  }

  iniciarChat(): void {
    const otherId = this.perfil?.id;
    const username = this.perfil?.username;
    if (!otherId || !username) return;

    // Verificar si hay bloqueo bidireccional antes de iniciar el chat
    this.segSrv.verificarBloqueBidireccional(username).subscribe({
      next: (isBloqueado) => {
        if (isBloqueado) {
          this.popupService.show('No puedes iniciar un chat con este usuario');
          return;
        }
        
        // Si no hay bloqueo, proceder con la creación del chat
        this.chatApi.getOrCreateDirectChat(otherId).subscribe({
          next: (chat) => {
            this.router.navigate(['/chat'], { queryParams: { open: chat.id } });
          },
          error: (e) => {
            console.error('No se pudo iniciar chat', e);
            this.popupService.show('No se pudo iniciar el chat');
          }
        });
      },
      error: (e) => {
        console.error('Error verificando bloqueo:', e);
        // En caso de error en la verificación, permitir el chat para evitar falsos positivos
        this.chatApi.getOrCreateDirectChat(otherId).subscribe({
          next: (chat) => {
            this.router.navigate(['/chat'], { queryParams: { open: chat.id } });
          },
          error: (e) => {
            console.error('No se pudo iniciar chat', e);
            this.popupService.show('No se pudo iniciar el chat');
          }
        });
      }
    });
  }

  reintentar(): void {
    const currentUsername = this.route.snapshot.paramMap.get('username');
    if (currentUsername) {
      this.cargarPerfilPorUsername(currentUsername);
    }
  }

  toggleOptionsMenu(): void {
    this.showOptionsMenu = !this.showOptionsMenu;
  }

  private cargarAvatar(userId: string) {
    this.userService.getFotoPerfilBlobById(userId).subscribe({
      next: (blob: Blob) => {
        if (!blob || blob.size === 0) {
          this.profileImageUrl = null;
          return;
        }
        try {
          if (this._avatarObjectUrl) URL.revokeObjectURL(this._avatarObjectUrl);
          this._avatarObjectUrl = URL.createObjectURL(blob);
          this.profileImageUrl = this._avatarObjectUrl;
          this.cdr.markForCheck();
        } catch {
          this.profileImageUrl = null;
        }
      },
      error: () => {
        this.profileImageUrl = null;
      }
    });
  }

  onAvatarError() {
    this.profileImageUrl = null;
  }

  async onBloquear(username: string): Promise<void> {
    // Cerrar el menú de opciones antes de mostrar la confirmación
    this.showOptionsMenu = false;
    
    // Confirmación con SweetAlert
    const { isConfirmed } = await Swal.fire({
      title: '¿Bloquear usuario?',
      text: `¿Estás seguro de que quieres bloquear a ${username}? Esta acción impedirá que puedan interactuar contigo.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, bloquear',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc3545'
    });

    if (!isConfirmed) return;

    this.segSrv.bloquear(username).subscribe({
      next: () => {
        this.popupService.show('Usuario bloqueado correctamente');
        // Recargar el perfil para actualizar el estado
        this.cargarPerfilPorUsername(username);
      },
      error: (e) => {
        this.popupService.show(e?.error?.error || 'No se pudo bloquear al usuario');
      }
    });
  }

  // Métodos para las listas de seguimiento
  abrirLista(tipo: 'seguidores' | 'seguidos'): void {
    this.listaAbierta = tipo;
  }

  cerrarLista(): void {
    this.listaAbierta = null;
  }

  onRelacionChange(tipo: 'follow' | 'unfollow' | 'block'): void {
    // Recargar estadísticas si es necesario
    if (this.perfil?.username && (tipo === 'follow' || tipo === 'unfollow')) {
      this.cargarEstadisticas(this.perfil.username);
    }
  }

  /**
   * Registra una visualización del perfil para métricas de reportes
   */
  private registrarVisualizacionPerfil(usuarioVisitadoId: string): void {
    this.reportesService.registrarVisualizacionPerfil(usuarioVisitadoId).subscribe({
      next: () => {
        // Visualización registrada exitosamente
        // No necesitamos mostrar mensaje al usuario
      },
      error: (error) => {
        // Error al registrar visualización - no es crítico, solo log
        console.warn('Error al registrar visualización del perfil:', error);
      }
    });
  }

  private cargarUbicacionesMapa(userId: string) {
    this.ubicacionesService.listarDeUsuario(userId).subscribe({
      next: (list) => {
        const m = (list || []).map(u => ({ lat: u.latitud || 0, lon: u.longitud || 0, title: u.direccion || 'Ubicación' }))
          .filter(x => !!x.lat && !!x.lon);
        this.mapMarkers = m.length ? m : [];
        this.ubicacionesTexto = m.length ? (m.map(x => x.title!).filter(Boolean) as string[]) : [];
      },
      error: () => { this.mapMarkers = []; this.ubicacionesTexto = []; }
    });
  }

  // =====================
  // Eventos (carrusel)
  // =====================
  loadUpcomingEvents(): void {
    if (!this.perfil?.id) { return; }
    // Incluir eventos donde el usuario es creador o colaborador (futuros)
    this.eventoService.getEventosFuturosPorUsuario(this.perfil.id).pipe(
      switchMap((eventos: any[]) => {
        if (!eventos || eventos.length === 0) {
          return of([]);
        }
        // Opcional: deduplicar por id por seguridad
        const uniqueById = new Map<string, any>();
        eventos.forEach((e: any) => { if (e?.id) uniqueById.set(e.id, e); });
        const list = Array.from(uniqueById.values());
        const eventObservables = list.map((evento: any) => {
          const imagesObs = this.archivoEventoService.getImagenesEvento(evento.id).pipe(catchError(() => of([])));
          const collaboratorsObs = evento.colaboradoresIds && evento.colaboradoresIds.length > 0
            ? this.colaboradoresService.obtenerUsuariosPorIds(evento.colaboradoresIds).pipe(catchError(() => of([])))
            : of([]);
          const creatorObs = evento.idUsuario
            ? this.colaboradoresService.obtenerUsuarioPorId(evento.idUsuario).pipe(catchError(() => of({ id: evento.idUsuario, username: 'Usuario' })))
            : of({ id: '', username: 'Usuario' });
          return forkJoin({ evento: of(evento), images: imagesObs, collaborators: collaboratorsObs, creator: creatorObs });
        });
        return forkJoin(eventObservables);
      })
    ).subscribe({
      next: (results: any[]) => {
        const mapped = results.map((r: any) => {
          const e = r.evento;
          const fechaHora = new Date(e.fechaHoraEvento);
          let imageUrl = 'assets/logo/images/event' + (Math.floor(Math.random() * 3) + 1) + '.jpg';
          if (r.images && r.images.length > 0) {
            imageUrl = r.images[0].url;
          }
          const isColab = Array.isArray(r.collaborators) && !!this.perfil?.id && r.collaborators.some((c: any) => c && c.id === this.perfil!.id);
          return {
            id: e.id,
            title: e.titulo,
            date: this.formatFecha(fechaHora),
            time: this.formatHora(fechaHora),
            location: e.ubicacion || 'Sin ubicación',
            image: imageUrl,
            images: r.images,
            creator: (r.creator as any).nombreUsuario || r.creator.username || e.idUsuario,
            collaborator: r.collaborators && r.collaborators.length > 0 ? ((r.collaborators[0] as any).nombreUsuario || r.collaborators[0].username || '') : '',
            collaborators: r.collaborators || [],
            interested: Math.floor(Math.random() * 1000) + 200,
            description: e.descripcion || 'Sin descripción',
            status: 'publicado',
            fechaHoraEvento: e.fechaHoraEvento,
            isColab
          } as ProfileEvent;
        });
        this.upcomingEvents = mapped.sort((a, b) => new Date(a.fechaHoraEvento || '').getTime() - new Date(b.fechaHoraEvento || '').getTime());
      },
      error: () => {
        this.upcomingEvents = [];
      }
    });
  }

  private formatFecha(d: Date): string {
    if (!d || isNaN(d.getTime())) return 'FECHA';
    const day = d.getDate().toString().padStart(2, '0');
    const meses = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];
    const mon = meses[d.getMonth()];
    return `${day} ${mon}`;
  }

  private formatHora(d: Date): string {
    if (!d || isNaN(d.getTime())) return 'HORA';
    const hh = d.getHours().toString().padStart(2, '0');
    const mm = d.getMinutes().toString().padStart(2, '0');
    return `${hh}:${mm} hs`;
  }

  updateVisibleCount(): void {
    this.visibleCount = 3;
  }

  prev(): void {
    const len = this.upcomingEvents.length || 0;
    if (len === 0) return;
    this.currentIndex = (this.currentIndex - 1 + len) % len;
  }

  next(): void {
    const len = this.upcomingEvents.length || 0;
    if (len === 0) return;
    this.currentIndex = (this.currentIndex + 1) % len;
  }

  get visibleEvents(): ProfileEvent[] {
    const len = this.upcomingEvents.length || 0;
    const count = Math.min(this.visibleCount, len);
    const result: ProfileEvent[] = [];
    for (let i = 0; i < count; i++) {
      const idx = (this.currentIndex + i) % (len || 1);
      if (len) result.push(this.upcomingEvents[idx]);
    }
    return result;
  }

  handleInterestChange(_: {id: number | string, isInterested: boolean}): void {
    // Manejo opcional del cambio de interés
  }

  handleEventEdited(eventId: string): void {
    console.log('Evento editado:', eventId);
    // Recargar los eventos del perfil para reflejar los cambios
    this.loadUpcomingEvents();
  }

  ngOnDestroy(): void {
    // Remover listener del documento
    document.removeEventListener('click', this.documentClickListener);
    
    this.popupSub?.unsubscribe();
    this.visibleSub?.unsubscribe();
    this.routeParamsSub?.unsubscribe();
    this.usuarioActualSub?.unsubscribe();
    if (this._avatarObjectUrl) URL.revokeObjectURL(this._avatarObjectUrl);
  }
}
