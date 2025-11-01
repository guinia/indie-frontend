import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { InteresService } from '../../services/interes.service';
import { EventCard } from '../../components/event-card/event-card';
import { LoadingSpinner } from '../../components/loading-spinner/loading-spinner';
import { UserService } from '../../services/user.service';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { ArchivoEventoService } from '../../services/archivo-evento.service';
import { ColaboradoresService } from '../../services/colaboradores.service';

@Component({
  selector: 'app-eventos-interesados',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, EventCard, LoadingSpinner],
  templateUrl: './eventos-interesados.html',
  styleUrls: ['./eventos-interesados.scss']
})
export class EventosInteresadosComponent implements OnInit {
  eventos: any[] = [];
  eventosOriginales: any[] = [];
  isLoading = true;
  error = '';
  searchTerm = '';
  
  // Formateador de fechas para evitar errores de tipo
  formatDate(dateStr: string | null, format: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return '';
    
    if (format === 'dd/MM/yyyy') {
      // Formato para fecha al estilo "23 NOV" como en el home
      const day = date.getDate().toString().padStart(2, '0');
      const meses = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];
      const mon = meses[date.getMonth()];
      return `${day} ${mon}`;
    } else if (format === 'HH:mm') {
      // Formato para hora al estilo "20:00 hs" como en el home
      const hh = date.getHours().toString().padStart(2, '0');
      const mm = date.getMinutes().toString().padStart(2, '0');
      return `${hh}:${mm} hs`;
    }
    return '';
  }

  constructor(
    private interesService: InteresService,
    private userService: UserService,
    private archivoEventoService: ArchivoEventoService,
    private colaboradoresService: ColaboradoresService
  ) {}

  ngOnInit(): void {
    this.cargarEventosInteresados();
  }
  
  search(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value.toLowerCase().trim();
    
    if (!this.searchTerm) {
      // Si no hay término de búsqueda, mostrar todos los eventos
      this.eventos = [...this.eventosOriginales];
      return;
    }
    
    // Filtrar eventos según el término de búsqueda
    this.eventos = this.eventosOriginales.filter(evento => 
      evento.title.toLowerCase().includes(this.searchTerm) || 
      evento.description.toLowerCase().includes(this.searchTerm) ||
      evento.location.toLowerCase().includes(this.searchTerm) ||
      evento.creator.toLowerCase().includes(this.searchTerm)
    );
  }

  cargarEventosInteresados(): void {
    this.isLoading = true;
    const userId = this.userService.getIdUsuarioActual();
    
    if (!userId) {
      this.error = 'Debes iniciar sesión para ver tus eventos interesados.';
      this.isLoading = false;
      return;
    }
    
    // Obtenemos eventos y para cada evento obtenemos datos adicionales
    this.interesService.obtenerEventosInteresados(userId).pipe(
      // Procesamos cada evento para obtener imágenes y colaboradores
      switchMap((eventos: any[]) => {
        if (!eventos || eventos.length === 0) {
          return of([]);
        }
        
        // Crear un observable para cada evento que obtendrá sus imágenes y datos de usuario
        const eventObservables = eventos.map((evento: any) => {
          // Obtener imágenes del evento
          const imagesObs = this.archivoEventoService.getImagenesEvento(evento.id).pipe(
            catchError((error: any) => {
              console.error(`Error al cargar imágenes para evento ${evento.id}:`, error);
              return of([]);
            })
          );
          
          // Obtener colaboradores si existen
          const collaboratorsObs = evento.colaboradoresIds && evento.colaboradoresIds.length > 0 ? 
            this.colaboradoresService.obtenerUsuariosPorIds(evento.colaboradoresIds).pipe(
              catchError((error: any) => {
                console.error(`Error al cargar colaboradores para evento ${evento.id}:`, error);
                return of([]);
              })
            ) : 
            of([]);
          
          // Obtener información del creador
          const creatorObs = evento.idUsuario ? 
            this.colaboradoresService.obtenerUsuarioPorId(evento.idUsuario).pipe(
              catchError((error: any) => {
                console.error(`Error al cargar creador para evento ${evento.id}:`, error);
                return of({ id: evento.idUsuario, username: 'Usuario' });
              })
            ) : 
            of({ id: '', username: 'Usuario' });
          
          // Combinar todos los observables para este evento
          return forkJoin({
            evento: of(evento),
            images: imagesObs,
            collaborators: collaboratorsObs,
            creator: creatorObs,
            interested: this.interesService.obtenerCantidadInteresados(evento.id).pipe(
              catchError((error) => {
                console.error(`Error al obtener interesados para evento ${evento.id}:`, error);
                return of(0);
              })
            )
          });
        });
        
        // Esperar a que todos los observables de eventos se completen
        return forkJoin(eventObservables);
      })
    ).subscribe({
      next: (eventResults: any[]) => {
        // Mapear los resultados a un formato adecuado para las tarjetas
        const eventosFormateados = eventResults.map((result: any) => {
          const evento = result.evento;
          const fechaHora = evento.fechaHoraEvento ? new Date(evento.fechaHoraEvento) : new Date();
          
          // Obtener la primera URL de imagen si está disponible
          let imageUrl = 'assets/logo/images/event' + (Math.floor(Math.random() * 3) + 1) + '.jpg';
          if (result.images && result.images.length > 0) {
            imageUrl = result.images[0].url;
          }
          
          return {
            id: evento.id,
            titulo: evento.titulo || 'Evento sin título',
            descripcion: evento.descripcion || 'Sin descripción',
            imagen: imageUrl,
            fechaHoraEvento: evento.fechaHoraEvento || new Date().toISOString(),
            ubicacion: evento.ubicacion || 'Sin ubicación',
            idUsuario: (result.creator as any).nombreUsuario || result.creator.username || evento.idUsuario || 'Desconocido',
            colaborador: result.collaborators && result.collaborators.length > 0 ? 
                        (result.collaborators[0] as any).nombreUsuario || result.collaborators[0].username || '' : '',
            colaboradores: result.collaborators || [],
            // Formato de fecha y hora como en el home
            date: this.formatDate(evento.fechaHoraEvento, 'dd/MM/yyyy'),
            time: this.formatDate(evento.fechaHoraEvento, 'HH:mm'),
            // Propiedades adicionales para mantener consistencia con EventCard
            title: evento.titulo || 'Evento sin título',
            description: evento.descripcion || 'Sin descripción',
            image: imageUrl,
            location: evento.ubicacion || 'Sin ubicación',
            creator: (result.creator as any).nombreUsuario || result.creator.username || evento.idUsuario || 'Desconocido',
            collaborator: result.collaborators && result.collaborators.length > 0 ? 
                        (result.collaborators[0] as any).nombreUsuario || result.collaborators[0].username || '' : '',
            collaborators: result.collaborators || [],
            status: 'publicado',
            interested: result.interested || 0
          };
        });
        
        // Guardar la lista original y la lista filtrada
        this.eventosOriginales = [...eventosFormateados];
        this.eventos = [...eventosFormateados];
        this.isLoading = false;
      },
      error: (error) => {
        console.error('Error al cargar eventos interesados:', error);
        this.error = 'No se pudieron cargar los eventos interesados. Intenta nuevamente más tarde.';
        this.isLoading = false;
      }
    });
  }
}