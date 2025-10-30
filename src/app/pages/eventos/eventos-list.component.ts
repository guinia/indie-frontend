import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EventCard } from '../../components/event-card/event-card';
import { EventoService } from '../../services/evento.service';
import { ArchivoEventoService } from '../../services/archivo-evento.service';
import { ColaboradoresService } from '../../services/colaboradores.service';
import { InteresService } from '../../services/interes.service';
import { forkJoin, of, switchMap, catchError } from 'rxjs';

interface EventItem {
  id: string;
  title: string;
  date: string; // formatted date (e.g., 23 NOV)
  time: string; // formatted time (e.g., 20:00 hs)
  location: string;
  image: string;
  creator: string;
  collaborators: any[];
  interested: number;
  description: string;
  status: 'publicado';
  fechaHoraEvento: string; // ISO from backend
  createdAt?: string;
}

@Component({
  selector: 'app-eventos-list',
  standalone: true,
  imports: [CommonModule, FormsModule, EventCard],
  templateUrl: './eventos-list.component.html',
  styleUrl: './eventos-list.component.scss'
})
export class EventosListComponent implements OnInit {
  loading = false;
  error = '';
  allEvents: EventItem[] = [];
  filtered: EventItem[] = [];

  // Filtros
  searchTerm = '';
  sortBy: 'proximos' | 'creados_reciente' | 'mas_interesados' = 'proximos';
  fechaDesde: string = '';
  fechaHasta: string = '';

  constructor(
    private eventoService: EventoService,
    private archivoEventoService: ArchivoEventoService,
    private colaboradoresService: ColaboradoresService,
    private interesService: InteresService
  ) {}

  ngOnInit(): void {
    this.cargarEventos();
  }

  private cargarEventos(): void {
    this.loading = true; this.error = '';
    this.eventoService.getProximosEventos().pipe(
      switchMap((eventos: any[]) => {
        if (!eventos || eventos.length === 0) return of([]);
        const tasks = eventos.map(ev => {
          const images$ = this.archivoEventoService.getImagenesEvento(ev.id).pipe(catchError(() => of([])));
          const collaborators$ = ev.colaboradoresIds?.length ?
             this.colaboradoresService.obtenerUsuariosPorIds(ev.colaboradoresIds).pipe(catchError(() => of([]))) : of([]);
          const creator$ = ev.idUsuario ? this.colaboradoresService.obtenerUsuarioPorId(ev.idUsuario).pipe(catchError(() => of({ username: 'Usuario' }))) : of({ username: 'Usuario' });
          return forkJoin({ ev: of(ev), images: images$, collaborators: collaborators$, creator: creator$ });
        });
        return forkJoin(tasks);
      })
    ).subscribe({
      next: (results: any[]) => {
        this.allEvents = (results || []).map(r => {
          const fechaHora = new Date(r.ev.fechaHoraEvento);
          const image = (r.images && r.images[0]?.url) || `assets/logo/images/event${(Math.floor(Math.random()*3)+1)}.jpg`;
          return {
            id: r.ev.id,
            title: r.ev.titulo,
            date: this.formatFecha(fechaHora),
            time: this.formatHora(fechaHora),
            location: r.ev.ubicacion || 'Sin ubicación',
            image,
            creator: r.creator?.nombreUsuario || r.creator?.username || r.ev.idUsuario,
            collaborators: r.collaborators || [],
            interested: 0,
            description: r.ev.descripcion || 'Sin descripción',
            status: 'publicado',
            fechaHoraEvento: r.ev.fechaHoraEvento,
            createdAt: r.ev.createdAt
          } as EventItem;
        });
        // Cargar cantidades de interesados para ordenar si hace falta
        this.applyFilters();
        this.loading = false;
      },
      error: (e) => { this.error = 'No se pudieron cargar los eventos'; this.loading = false; }
    });
  }

  applyFilters(): void {
    let list = [...this.allEvents];
    // Filtro por nombre
    if (this.searchTerm?.trim()) {
      const term = this.searchTerm.trim().toLowerCase();
      list = list.filter(e => e.title.toLowerCase().includes(term));
    }
    // Filtro por fechas
    if (this.fechaDesde) {
      const d = new Date(this.fechaDesde);
      list = list.filter(e => new Date(e.fechaHoraEvento) >= d);
    }
    if (this.fechaHasta) {
      const h = new Date(this.fechaHasta);
      list = list.filter(e => new Date(e.fechaHoraEvento) <= h);
    }
    // Orden
    if (this.sortBy === 'proximos') {
      list.sort((a,b) => new Date(a.fechaHoraEvento).getTime() - new Date(b.fechaHoraEvento).getTime());
    } else if (this.sortBy === 'creados_reciente') {
      list.sort((a,b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    } else if (this.sortBy === 'mas_interesados') {
      // si no tenemos cantidades, las cargamos y luego re-ordenamos
      const missing = list.filter(e => !e.interested || e.interested === 0);
      if (missing.length) {
        forkJoin(missing.map(e => this.interesService.obtenerCantidadInteresados(e.id))).subscribe({
          next: (counts) => {
            counts.forEach((c, idx) => { missing[idx].interested = c || 0; });
            this.filtered = [...list].sort((a,b) => (b.interested||0) - (a.interested||0));
          },
          error: () => { this.filtered = [...list]; }
        });
        // mostrar provisionalmente
        this.filtered = [...list];
        return;
      }
      list.sort((a,b) => (b.interested||0) - (a.interested||0));
    }
    this.filtered = list;
  }

  private formatFecha(d: Date): string {
    const dia = d.getDate().toString().padStart(2, '0');
    const meses = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];
    const mes = meses[d.getMonth()] || '';
    return `${dia} ${mes}`;
  }
  private formatHora(d: Date): string {
    const hh = d.getHours().toString().padStart(2, '0');
    const mm = d.getMinutes().toString().padStart(2, '0');
    return `${hh}:${mm} hs`;
  }
}

