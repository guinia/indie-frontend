import { Component, OnInit, AfterViewInit, OnDestroy, HostListener } from '@angular/core';
import { RouterModule, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { EventCard } from '../../components/event-card/event-card';
import { AuthService } from '../../core/services/auth.service';
import { EventoService } from '../../services/evento.service';
import { ArchivoEventoService } from '../../services/archivo-evento.service';
import { ColaboradoresService } from '../../services/colaboradores.service';
import { UserService } from '../../services/user.service';
import { AuthAlertService } from '../../core/services/auth-alert.service';
import { forkJoin, of, switchMap, catchError } from 'rxjs';
import { PublicConfigService, HomeRecommendationsConfig } from '../../core/services/public-config.service';
import { InteresService } from '../../services/interes.service';

interface Artist {
  id: number;
  name: string;
  username: string;
  genre: string;
  image: string;
}

interface Event {
  id: number | string;
  title: string;
  date: string;
  time: string;
  location: string;
  image: string;
  creator: string;
  collaborator: string;
  collaborators: any[];  // Array of collaborator users
  images?: any[];        // Array of event images
  interested: number;
  description: string;
  status?: 'creado' | 'borrador' | 'publicado' | 'finalizado';
  fechaHoraEvento?: string;
}

@Component({
  selector: 'app-home',
  imports: [RouterModule, EventCard, CommonModule],
  templateUrl: './home.component.html',
  standalone: true,
  styleUrls: ['./home.component.scss']
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {
  // Almacena URLs de objetos para liberarlas después
  private objectUrls: string[] = [];
  featuredArtists: Artist[] = [];
  featuredEstablishments: Artist[] = [];
  upcomingEvents: Event[] = [];
  imagesLoaded: boolean = false;
  contentReady: boolean = false;
  currentIndex: number = 0;
  visibleCount: number = 3;
  artistIndex: number = 0;
  estIndex: number = 0;
  // Recomendaciones (config pública)
  showArtistsSection: boolean = true;
  showEstablishmentsSection: boolean = true;
  eventsTitle: string = 'PRÓXIMOS EVENTOS';
  private homeReco: HomeRecommendationsConfig | null = null;
  eventsFirst: boolean = false;
constructor(
    private eventoService: EventoService,
    private archivoEventoService: ArchivoEventoService,
    private colaboradoresService: ColaboradoresService,
    private userService: UserService,
    private authAlertService: AuthAlertService,
    private router: Router,
    private auth: AuthService,
    private publicConfig: PublicConfigService,
    private interesService: InteresService
  ) {}

  // TrackBy function for better rendering performance
  trackByArtistId(index: number, artist: Artist): number {
    return artist.id;
  }

  ngOnInit(): void {
    if (this.auth.isAuthenticated()) {
      this.auth.loadUserRole().subscribe();
    }
    // Cargar/forzar refresco de config de recomendaciones para Home
    this.applyHomeRecommendations(true);
    // Pre-load images to prevent glitches
    this.preloadImages();
    // Cargar secciones iniciales según config conocida o por defecto
    this.reloadUsersFromConfig();
    this.reloadEventsFromConfig();
    // Fijar cantidad visible
    this.updateVisibleCount();
  }

  private applyHomeRecommendations(forceRefresh = false): void {
    if (forceRefresh) this.publicConfig.refreshHomeRecommendations();
    else this.publicConfig.loadHomeRecommendations();
    const cfg = this.publicConfig.homeRecommendations;
    if (cfg) {
      this.homeReco = cfg;
      this.showArtistsSection = !!(cfg.usuariosMasSeguidores || cfg.usuariosEventosRecientes);
      this.showEstablishmentsSection = !!cfg.usuariosMasSeguidores;
      this.eventsFirst = this.computeEventsFirst(cfg);
    }
    this.publicConfig.homeRecommendations$().subscribe(c => {
      if (!c) return;
      this.homeReco = c;
      this.showArtistsSection = !!(c.usuariosMasSeguidores || c.usuariosEventosRecientes);
      this.showEstablishmentsSection = !!c.usuariosMasSeguidores;
      this.eventsTitle = c.eventosMasInteresados ? 'EVENTOS POPULARES' : 'PRÓXIMOS EVENTOS';
      this.eventsFirst = this.computeEventsFirst(c);
      // Re-cargar secciones cuando cambie la config
      this.reloadUsersFromConfig();
      this.reloadEventsFromConfig();
    });
  }

  private computeEventsFirst(cfg: HomeRecommendationsConfig): boolean {
    const evFirst = !!cfg.ordenEventosPrimero;
    const usFirst = !!cfg.ordenUsuariosPrimero;
    if (evFirst && !usFirst) return true;
    if (!evFirst && usFirst) return false;
    // Si ambos en el mismo estado, priorizamos usuarios primero (default)
    return false;
  }

  private reloadUsersFromConfig(): void {
    if (!this.showArtistsSection) {
      this.featuredArtists = [];
      this.featuredEstablishments = [];
      return;
    }
    const usarRecientes = !!(this.homeReco?.usuariosEventosRecientes && !this.homeReco?.usuariosMasSeguidores);
    this.featuredArtists = [];
    this.featuredEstablishments = [];
    if (usarRecientes) {
      this.loadRecentArtists();
    } else {
      this.loadFeaturedArtists();
      if (this.homeReco?.usuariosMasSeguidores) {
        this.loadFeaturedEstablishments();
      }
    }
  }

  private reloadEventsFromConfig(): void {
    this.upcomingEvents = [];
    this.currentIndex = 0;
    if (this.homeReco?.eventosMasInteresados) {
      this.eventsTitle = 'EVENTOS POPULARES';
      this.loadPopularEvents();
    } else {
      this.eventsTitle = 'PRÓXIMOS EVENTOS';
      // Si está explícitamente seleccionado "Mas proximos" o no hay config, cargamos próximos
      this.loadUpcomingEvents();
    }
  }

  /**
   * Carga artistas recientes (segun configuración Home)
   */
  loadRecentArtists(): void {
    this.userService.getArtistasRecientes().subscribe({
      next: (artistas: any[]) => {
        // Mapeo con imagen por defecto y reemplazo por foto real
        this.featuredArtists = (artistas || []).map((artista: any, index: number) => ({
          id: artista.id ? parseInt(artista.id) : Math.floor(Math.random() * 1000),
          name: artista.nombreUsuario || artista.username || 'Artista',
          username: artista.username || '',
          genre: artista.tipoUsuario?.nombreTipoUsuario || artista.tipoUsuario?.tipoUsuario || artista.tipoUsuario || 'Indie',
          image: `assets/logo/images/artist${(index % 4) + 1}.jpg`
        }));

        // Cargar fotos reales si existen
        (artistas || []).forEach((a: any, idx: number) => {
          if (!a.id) return;
          this.userService.getFotoPerfilBlobById(a.id).subscribe({
            next: (blob: Blob) => {
              if (!blob || blob.size === 0) return;
              const url = URL.createObjectURL(blob);
              this.objectUrls.push(url);
              if (idx < this.featuredArtists.length) {
                this.featuredArtists[idx].image = url;
              }
            },
            error: () => {}
          });
        });
      },
      error: () => {
        // En error, mantener artistas de muestra
        this.loadSampleArtists();
      }
    });
  }
  
  loadUpcomingEvents(): void {
    this.eventoService.getProximosEventos().pipe(
      // Process each event to get collaborators and images
      switchMap((eventos: any[]) => {
        console.log('Eventos próximos cargados:', eventos);
        if (!eventos || eventos.length === 0) {
          return of([]);
        }
        
        // Create an observable for each event that will fetch its images and collaborators
        const eventObservables = eventos.map((evento: any) => {
          // Get images for this event
          const imagesObs = this.archivoEventoService.getImagenesEvento(evento.id).pipe(
            catchError((error: any) => {
              console.error(`Error al cargar imágenes para evento ${evento.id}:`, error);
              return of([]);
            })
          );
          
          // Get collaborators if there are any
          const collaboratorsObs = evento.colaboradoresIds && evento.colaboradoresIds.length > 0 ? 
            this.colaboradoresService.obtenerUsuariosPorIds(evento.colaboradoresIds).pipe(
              catchError((error: any) => {
                console.error(`Error al cargar colaboradores para evento ${evento.id}:`, error);
                return of([]);
              })
            ) : 
            of([]);
          
          // Get creator information
          const creatorObs = evento.idUsuario ? 
            this.colaboradoresService.obtenerUsuarioPorId(evento.idUsuario).pipe(
              catchError((error: any) => {
                console.error(`Error al cargar creador para evento ${evento.id}:`, error);
                return of({ id: evento.idUsuario, username: 'Usuario' });
              })
            ) : 
            of({ id: '', username: 'Usuario' });
          
          // Combine all observables for this event
          return forkJoin({
            evento: of(evento),
            images: imagesObs,
            collaborators: collaboratorsObs,
            creator: creatorObs
          });
        });
        
        // Wait for all event observables to complete
        return forkJoin(eventObservables);
      })
  ).subscribe({
      next: (eventResults: any[]) => {
        console.log('Processed event results:', eventResults);
        // Map the results to our Event interface
        const mapped: Event[] = eventResults.map((result: any): Event => {
          const evento = result.evento;
          const fechaHora = new Date(evento.fechaHoraEvento);
          
          // Get the first image URL if available
          let imageUrl = 'assets/logo/images/event' + (Math.floor(Math.random() * 3) + 1) + '.jpg';
          if (result.images && result.images.length > 0) {
            imageUrl = result.images[0].url;
          }
          
          return {
            id: evento.id,
            title: evento.titulo,
            date: this.formatFecha(fechaHora),
            time: this.formatHora(fechaHora),
            location: evento.ubicacion || 'Sin ubicación',
            image: imageUrl,
            images: result.images,
            creator: (result.creator as any).nombreUsuario || result.creator.username || evento.idUsuario,
            collaborator: result.collaborators && result.collaborators.length > 0 ? 
                          (result.collaborators[0] as any).nombreUsuario || result.collaborators[0].username || '' : '',
            collaborators: result.collaborators || [],
            interested: Math.floor(Math.random() * 1000) + 200, // Placeholder for interested count
            description: evento.descripcion || 'Sin descripción',
            status: 'publicado' as const,
            fechaHoraEvento: evento.fechaHoraEvento
          };
        });
        // Orden explícito por fecha (más próximos primero)
        this.upcomingEvents = [...mapped].sort((a, b) => {
          const ta = a.fechaHoraEvento ? new Date(a.fechaHoraEvento).getTime() : 0;
          const tb = b.fechaHoraEvento ? new Date(b.fechaHoraEvento).getTime() : 0;
          return ta - tb;
        });
        this.currentIndex = 0;
      },
      error: (err) => {
        console.error('Error al cargar eventos próximos:', err);
        
        // Fallback to sample data if API request fails
        this.loadSampleEvents();
      }
    });
  }

  // Carga eventos populares por cantidad de interesados, usando los proximos como base
  loadPopularEvents(): void {
    this.eventoService.getProximosEventos().pipe(
      switchMap((eventos: any[]) => {
        if (!eventos || eventos.length === 0) return of([]);
        const eventObservables = eventos.map((evento: any) => {
          const imagesObs = this.archivoEventoService.getImagenesEvento(evento.id).pipe(catchError(() => of([])));
          const collaboratorsObs = evento.colaboradoresIds && evento.colaboradoresIds.length > 0
            ? this.colaboradoresService.obtenerUsuariosPorIds(evento.colaboradoresIds).pipe(catchError(() => of([])))
            : of([]);
          const creatorObs = evento.idUsuario
            ? this.colaboradoresService.obtenerUsuarioPorId(evento.idUsuario).pipe(catchError(() => of({ id: evento.idUsuario, username: 'Usuario' })))
            : of({ id: '', username: 'Usuario' });
          return forkJoin([imagesObs, collaboratorsObs, creatorObs]).pipe(
            switchMap(([imagenes, colaboradores, creador]: [any[], any[], any]) =>
              this.interesService.obtenerCantidadInteresadosCached(evento.id).pipe(
                catchError(() => of(0)),
                switchMap((cantidad: number) => {
                  const mapped = this.mapEvento(evento, imagenes, colaboradores, creador);
                  mapped.interested = cantidad || 0;
                  return of(mapped);
                })
              )
            )
          );
        });
        return forkJoin(eventObservables);
      })
    ).subscribe({
      next: (processedEvents: Event[]) => {
        this.upcomingEvents = [...processedEvents].sort((a, b) => {
          const diff = (b.interested || 0) - (a.interested || 0);
          if (diff !== 0) return diff;
          const da = a.fechaHoraEvento ? new Date(a.fechaHoraEvento).getTime() : 0;
          const db = b.fechaHoraEvento ? new Date(b.fechaHoraEvento).getTime() : 0;
          // En empate por interesados, ordenar por fecha más próxima (asc)
          return da - db;
        });
      },
      error: (err) => {
        console.error('Error al cargar eventos populares:', err);
        this.upcomingEvents = [];
      }
    });
  }

  private mapEvento(evento: any, imagenes: any[], colaboradores: any[], creador: any): Event {
    const fechaHora = evento.fechaHoraEvento ? new Date(evento.fechaHoraEvento) : new Date();
    let imageUrl = 'assets/logo/images/event' + (Math.floor(Math.random() * 3) + 1) + '.jpg';
    if (imagenes && imagenes.length > 0 && imagenes[0]?.url) {
      imageUrl = imagenes[0].url;
    }
    return {
      id: evento.id,
      title: evento.titulo || 'Evento',
      date: this.formatFecha(fechaHora),
      time: this.formatHora(fechaHora),
      location: evento.ubicacion || 'Sin ubicacion',
      image: imageUrl,
      images: imagenes,
      creator: (creador as any)?.nombreUsuario || creador?.username || evento.idUsuario || 'Usuario',
      collaborator: colaboradores && colaboradores.length > 0 ?
        (colaboradores[0] as any).nombreUsuario || colaboradores[0].username || '' : '',
      collaborators: colaboradores || [],
      interested: 0,
      description: evento.descripcion || 'Sin descripcion',
      status: 'publicado',
      fechaHoraEvento: evento.fechaHoraEvento
    };
  }
  loadSampleEvents(): void {
    // Sample data for events (6 items) as fallback
    this.upcomingEvents = [
      {
        id: 1,
        title: 'IndieFest Córdoba',
        date: '23 NOV',
        time: '20:00 hs',
        location: 'Forja Centro de Eventos, Córdoba',
        image: 'assets/logo/images/event1.jpg',
        creator: 'Indie Collective',
        collaborator: 'Luna Nova',
        collaborators: [{ id: '101', username: 'Luna Nova' }],
        interested: 1240,
        description: 'Festival con bandas emergentes, arte visual y food trucks. Viva la escena indie cordobesa.'
      },
      {
        id: 2,
        title: 'Indie Sunset Sessions',
        date: '30 NOV',
        time: '19:00 hs',
        location: 'Rooftop Paseo del Buen Pastor',
        image: 'assets/logo/images/event2.jpg',
        creator: 'Cosmic Waves',
        collaborator: 'Electric Pulse',
        collaborators: [{ id: '102', username: 'Electric Pulse' }],
        interested: 980,
        description: 'Sesiones al atardecer con sets acústicos y electrónica suave. Puestas de sol y buena vibra.'
      },
      {
        id: 3,
        title: 'Vinyl & Vibes Night',
        date: '07 DIC',
        time: '22:00 hs',
        location: 'Bar Vinyl Room, Güemes',
        image: 'assets/logo/images/event3.jpg',
        creator: 'Analog Society',
        collaborator: 'Velvet Sound',
        collaborators: [{ id: '103', username: 'Velvet Sound' }],
        interested: 650,
        description: 'Noche dedicada a ediciones en vinilo, live sets y selecciones curadas de música alternativa.'
      },
      {
        id: 4,
        title: 'Indie Acoustic Evenings',
        date: '12 DIC',
        time: '20:30 hs',
        location: 'Patio de la Música, Nueva Córdoba',
        image: 'assets/logo/images/event1.jpg',
        creator: 'Indie Collective',
        collaborator: 'Luna Nova',
        collaborators: [{ id: '101', username: 'Luna Nova' }],
        interested: 430,
        description: 'Ciclo íntimo en formato acústico con artistas locales. Cupos limitados.'
      },
      {
        id: 5,
        title: 'Neon Nights Indie Party',
        date: '19 DIC',
        time: '23:00 hs',
        location: 'Club Domo, Centro',
        image: 'assets/logo/images/event2.jpg',
        creator: 'Cosmic Waves',
        collaborator: 'Electric Pulse',
        collaborators: [{ id: '102', username: 'Electric Pulse' }, { id: '104', username: 'DJ Synth' }],
        interested: 1120,
        description: 'Fiesta con estética retro, sintetizadores y proyecciones. Dress code neon.'
      },
      {
        id: 6,
        title: 'Analog Dreams Showcase',
        date: '21 DIC',
        time: '21:30 hs',
        location: 'Teatro Independencia, Córdoba',
        image: 'assets/logo/images/event3.jpg',
        creator: 'Analog Society',
        collaborator: 'Velvet Sound',
        collaborators: [{ id: '103', username: 'Velvet Sound' }],
        interested: 705,
        description: 'Showcase de proyectos que exploran texturas analógicas y fusiones experimentales.'
      }
    ];
  }

  private formatFecha(d: Date): string {
    // Check if d is valid
    if (!d || isNaN(d.getTime())) {
      console.error('Invalid date object:', d);
      return 'FECHA';
    }
    
    const day = d.getDate().toString().padStart(2, '0');
    const meses = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];
    const mon = meses[d.getMonth()];
    return `${day} ${mon}`;
  }

  private formatHora(d: Date): string {
    // Check if d is valid
    if (!d || isNaN(d.getTime())) {
      console.error('Invalid date object:', d);
      return 'HORA';
    }
    
    const hh = d.getHours().toString().padStart(2, '0');
    const mm = d.getMinutes().toString().padStart(2, '0');
    return `${hh}:${mm} hs`;
  }

  preloadImages(): void {
    // Get all image paths
    const imagePaths = [
      ...this.featuredArtists?.map(artist => artist.image) || [],
      ...this.featuredEstablishments?.map(est => est.image) || [],
      ...this.upcomingEvents?.map(event => event.image) || [],
      'assets/logo/images/hero-bg.jpg',
      // Add default artist images since they might be used as fallbacks
      'assets/logo/images/artist1.jpg',
      'assets/logo/images/artist2.jpg',
      'assets/logo/images/artist3.jpg',
      'assets/logo/images/artist4.jpg'
    ].filter(path => path); // Filter out any undefined paths
    
    // Create a counter to track when all images are loaded
    let loadedCount = 0;
    
    // Set a timeout to show content even if images are slow
    setTimeout(() => {
      if (!this.imagesLoaded) {
        this.imagesLoaded = true;
        this.contentReady = true;
      }
    }, 2000);
    
    // If no images to preload, mark as loaded
    if (imagePaths.length === 0) {
      this.imagesLoaded = true;
      this.contentReady = true;
      return;
    }
    
    // Preload all images
    imagePaths.forEach((path: string) => {
      if (!path) return;
      
      const img = new Image();
      img.onload = () => {
        loadedCount++;
        if (loadedCount === imagePaths.length) {
          this.imagesLoaded = true;
          this.contentReady = true;
        }
      };
      img.onerror = () => {
        loadedCount++;
        if (loadedCount === imagePaths.length) {
          this.imagesLoaded = true;
          this.contentReady = true;
        }
      };
      img.src = path;
    });
  }

  ngAfterViewInit(): void {
    // No DOM listeners needed; navigation bound in template
  }

  // Navigation methods
  exploreEvents(): void {
    if (this.authAlertService.showLoginRequiredAlert()) {
      // Only navigate if authenticated
      this.router.navigate(['/eventos']);
    }
  }

  viewArtists(): void {
    if (this.authAlertService.showLoginRequiredAlert()) {
      // Only navigate if authenticated
      this.router.navigate(['/artistas']);
    }
  }

  viewEstablishments(): void {
    try { (window as any).ng?.getInjector(document.body)?.get('Router').navigate(['/establecimientos']); } catch {}
    location.assign('/establecimientos');
  }

  // Asegurar que siempre se muestren exactamente 3 tarjetas
  updateVisibleCount(): void {
    // Fijamos a 3 tarjetas sin importar el tamaño de pantalla
    this.visibleCount = 3;
  }

  // Carousel navigation (rotate by one)
  prev(): void {
    const len = this.upcomingEvents.length;
    this.currentIndex = (this.currentIndex - 1 + len) % len;
  }

  next(): void {
    const len = this.upcomingEvents.length;
    this.currentIndex = (this.currentIndex + 1) % len;
  }

  // Computed visible events based on current index and visibleCount
  get visibleEvents(): Event[] {
    const len = this.upcomingEvents.length || 0;
    const count = Math.min(this.visibleCount, len);
    const result: Event[] = [];
    for (let i = 0; i < count; i++) {
      const idx = (this.currentIndex + i) % len;
      result.push(this.upcomingEvents[idx]);
    }
    return result;  }

  // Carousel artistas
  prevArtist(): void {
    const len = this.featuredArtists.length;
    if (!len) return;
    this.artistIndex = (this.artistIndex - 1 + len) % len;
  }
  nextArtist(): void {
    const len = this.featuredArtists.length;
    if (!len) return;
    this.artistIndex = (this.artistIndex + 1) % len;
  }
  get visibleArtists(): Artist[] {
    const len = this.featuredArtists.length || 0;
    if (len <= this.visibleCount) return this.featuredArtists;
    const count = Math.min(this.visibleCount, len);
    const out: Artist[] = [];
    for (let i = 0; i < count; i++) {
      const idx = (this.artistIndex + i) % len;
      out.push(this.featuredArtists[idx]);
    }
    return out;
  }

  // Carousel establecimientos
  prevEst(): void {
    const len = this.featuredEstablishments.length;
    if (!len) return;
    this.estIndex = (this.estIndex - 1 + len) % len;
  }
  nextEst(): void {
    const len = this.featuredEstablishments.length;
    if (!len) return;
    this.estIndex = (this.estIndex + 1) % len;
  }
  get visibleEstablishments(): Artist[] {
    const len = this.featuredEstablishments.length || 0;
    if (len <= this.visibleCount) return this.featuredEstablishments;
    const count = Math.min(this.visibleCount, len);
    const out: Artist[] = [];
    for (let i = 0; i < count; i++) {
      const idx = (this.estIndex + i) % len;
      out.push(this.featuredEstablishments[idx]);
    }
    return out;
  }
  
  // Maneja los cambios en el interés de los eventos
  handleInterestChange(eventData: {id: number | string, isInterested: boolean}): void {
    // Check if user is authenticated before proceeding
    if (!this.authAlertService.showLoginRequiredAlert()) {
      return; // Stop if not authenticated
    }
    
    console.log(`Usuario ${eventData.isInterested ? 'interesado' : 'ya no interesado'} en evento ID: ${eventData.id}`);
    
    // Aquí se puede implementar la lógica para guardar el interés en el backend
    // Por ejemplo, una llamada a la API para registrar el interés del usuario
    
    // También se puede mostrar una notificación o mensaje al usuario
    // this.showNotification(`Te has ${eventData.isInterested ? 'interesado en' : 'desinteresado de'} este evento`);
  }
  
  /**
   * Carga los artistas destacados desde el backend
   */
  loadFeaturedArtists(): void {
    this.userService.getTopPorSeguidores('ARTISTA', 10).subscribe({
      next: (artistas: any[]) => {
        console.log('Artistas recientes cargados:', artistas);
        
        // Primero creamos los artistas con URL de imagen por defecto
        this.featuredArtists = artistas.map((artista: any, index: number) => {
          return {
            id: artista.id ? parseInt(artista.id) : Math.floor(Math.random() * 1000),
            name: artista.nombreUsuario || artista.username || 'Artista',
            username: artista.username || '',
            genre: artista.tipoUsuario?.nombreTipoUsuario || artista.tipoUsuario?.tipoUsuario || artista.tipoUsuario || 'Indie',
            // Usamos imagen por defecto temporalmente
            image: `assets/logo/images/artist${(index % 4) + 1}.jpg`
          };
        });
        
        // Luego cargamos las fotos de perfil reales para cada artista
        this.loadProfilePhotos(artistas);
      },
      error: (err) => {
        console.error('Error al cargar artistas recientes:', err);
        
        // Fallback to sample data if API request fails
        this.loadSampleArtists();
      }
    });
  }

  /**
   * Carga los establecimientos destacados (Top por seguidores)
   */
  loadFeaturedEstablishments(): void {
    this.userService.getTopPorSeguidores('ESTABLECIMIENTO', 10).subscribe({
      next: (establecimientos: any[]) => {
        // Primero mapeamos con imágenes por defecto
        this.featuredEstablishments = (establecimientos || []).map((e: any, index: number) => ({
          id: e.id ? parseInt(e.id) : Math.floor(Math.random() * 100000),
          name: e.nombreUsuario || e.username || 'Establecimiento',
          username: e.username || '',
          genre: e.tipoUsuario?.nombreTipoUsuario || e.tipoUsuario?.tipoUsuario || e.tipoUsuario || 'Establecimiento',
          image: `assets/logo/images/artist${(index % 4) + 1}.jpg`
        }));
        // Luego reemplazamos por fotos reales si existen
        (establecimientos || []).forEach((e: any, idx: number) => {
          if (!e.id) return;
          this.userService.getFotoPerfilBlobById(e.id).subscribe({
            next: (blob: Blob) => {
              if (!blob || (blob as Blob).size === 0) return;
              const url = URL.createObjectURL(blob);
              this.objectUrls.push(url);
              if (idx < this.featuredEstablishments.length) {
                this.featuredEstablishments[idx].image = url;
              }
            },
            error: () => {}
          });
        });
      },
      error: (err) => {
        console.error('Error al cargar establecimientos destacados:', err);
      }
    });
  }

  /**
   * Carga las fotos de perfil reales de los artistas
   * @param artistas Lista de usuarios del backend
   */
  loadProfilePhotos(artistas: any[]): void {
    // Para cada artista, intentamos cargar su foto de perfil
    artistas.forEach((artista: any, index: number) => {
      if (!artista.id) return;

      // Usamos el método que devuelve la foto como Blob
      this.userService.getFotoPerfilBlobById(artista.id).subscribe({
        next: (blob: Blob) => {
          // Creamos una URL de objeto para el blob
          const imageUrl = URL.createObjectURL(blob);
          
          // Guardamos la URL para liberarla después
          this.objectUrls.push(imageUrl);
          
          // Buscamos el artista en nuestra lista y actualizamos su imagen
          if (index < this.featuredArtists.length) {
            this.featuredArtists[index].image = imageUrl;
          }
        },
        error: (err: any) => {
          console.log(`No se pudo cargar la foto de perfil del artista ${artista.nombreUsuario || artista.username}`, err);
          // Mantenemos la imagen por defecto en caso de error
        }
      });
    });
  }
  
  /**
   * Limpieza de recursos al destruir el componente
   */
  ngOnDestroy(): void {
    // Revocamos todas las URLs de objeto creadas
    this.objectUrls.forEach((url: string) => {
      if (url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    });
    this.objectUrls = [];
  }
  
  /**
   * Carga datos de muestra para artistas en caso de error
   */
  loadSampleArtists(): void {
    this.featuredArtists = [
      {
        id: 1,
        name: 'Luna Nova',
        username: 'lunanova',
        genre: 'Indie Pop',
        image: 'assets/logo/images/artist1.jpg'
      },
      {
        id: 2,
        name: 'Cosmic Waves',
        username: 'cosmicwaves',
        genre: 'Synth Rock',
        image: 'assets/logo/images/artist2.jpg'
      },
      {
        id: 3,
        name: 'Electric Pulse',
        username: 'electricpulse',
        genre: 'Electronic',
        image: 'assets/logo/images/artist3.jpg'
      },
      {
        id: 4,
        name: 'Velvet Sound',
        username: 'velvetsound',
        genre: 'Alternative',
        image: 'assets/logo/images/artist4.jpg'
      }
    ];
  }
}



