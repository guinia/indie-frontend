import { Component, OnInit, AfterViewInit, HostListener } from '@angular/core';

import { RouterModule } from '@angular/router';
import { EventCard } from '../../components/event-card/event-card';
import { EventoService } from '../../services/evento.service';

interface Artist {
  id: number;
  name: string;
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
  interested: number;
  description: string;
  status?: 'creado' | 'borrador' | 'publicado' | 'finalizado';
  fechaHoraEvento?: string;
}

@Component({
  selector: 'app-home',
  imports: [RouterModule, EventCard],
  templateUrl: './home.component.html',
  standalone: true,
  styleUrls: ['./home.component.scss']
})
export class HomeComponent implements OnInit, AfterViewInit {
  featuredArtists: Artist[] = [];
  upcomingEvents: Event[] = [];
  imagesLoaded: boolean = false;
  contentReady: boolean = false;
  currentIndex: number = 0;
  visibleCount: number = 3;

  constructor(private eventoService: EventoService) {}

  // TrackBy function for better rendering performance
  trackByArtistId(index: number, artist: Artist): number {
    return artist.id;
  }

  ngOnInit(): void {
    // Pre-load images to prevent glitches
    this.preloadImages();
    
    // Mock data for artists
    this.featuredArtists = [
      {
        id: 1,
        name: 'Luna Nova',
        genre: 'Indie Pop',
        image: 'assets/logo/images/artist1.jpg'
      },
      {
        id: 2,
        name: 'Cosmic Waves',
        genre: 'Synth Rock',
        image: 'assets/logo/images/artist2.jpg'
      },
      {
        id: 3,
        name: 'Electric Pulse',
        genre: 'Electronic',
        image: 'assets/logo/images/artist3.jpg'
      },
      {
        id: 4,
        name: 'Velvet Sound',
        genre: 'Alternative',
        image: 'assets/logo/images/artist4.jpg'
      }
    ];
    
    // Sample data for events (6 items)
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
        interested: 705,
        description: 'Showcase de proyectos que exploran texturas analógicas y fusiones experimentales.'
      }
    ];

    // Fijar cantidad visible
    this.updateVisibleCount();
  }

  private formatFecha(d: Date): string {
    const day = d.getDate().toString().padStart(2, '0');
    const meses = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];
    const mon = meses[d.getMonth()];
    return `${day} ${mon}`;
  }

  private formatHora(d: Date): string {
    const hh = d.getHours().toString().padStart(2, '0');
    const mm = d.getMinutes().toString().padStart(2, '0');
    return `${hh}:${mm} hs`;
  }

  preloadImages(): void {
    // Get all image paths
    const imagePaths = [
      ...this.featuredArtists?.map(artist => artist.image) || [],
      ...this.upcomingEvents?.map(event => event.image) || [],
      'assets/logo/images/hero-bg.jpg'
    ];
    
    // Create a counter to track when all images are loaded
    let loadedCount = 0;
    
    // Set a timeout to show content even if images are slow
    setTimeout(() => {
      if (!this.imagesLoaded) {
        this.imagesLoaded = true;
        this.contentReady = true;
      }
    }, 2000);
    
    // Preload all images
    imagePaths.forEach(path => {
      if (!path) return;
      
      const img = new Image();
      img.onload = () => {
        loadedCount++;
        if (loadedCount === imagePaths.filter(p => p).length) {
          this.imagesLoaded = true;
          this.contentReady = true;
        }
      };
      img.onerror = () => {
        loadedCount++;
        if (loadedCount === imagePaths.filter(p => p).length) {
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
    const eventsSection = document.getElementById('events-section');
    if (eventsSection) {
      eventsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  viewArtists(): void {
    const artistsSection = document.getElementById('artists-section');
    if (artistsSection) {
      artistsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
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
    return result;
  }
  
  // Maneja los cambios en el interÃ©s de los eventos
  handleInterestChange(eventData: {id: number | string, isInterested: boolean}): void {
    console.log(`Usuario ${eventData.isInterested ? 'interesado' : 'ya no interesado'} en evento ID: ${eventData.id}`);
    
    // AquÃ­ se puede implementar la lÃ³gica para guardar el interÃ©s en el backend
    // Por ejemplo, una llamada a la API para registrar el interÃ©s del usuario
    
    // TambiÃ©n se puede mostrar una notificaciÃ³n o mensaje al usuario
    // this.showNotification(`Te has ${eventData.isInterested ? 'interesado en' : 'desinteresado de'} este evento`);
  }
}
