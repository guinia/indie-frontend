import { Component, OnInit } from '@angular/core';

import { RouterModule } from '@angular/router';
import { EventCard } from '../../components/event-card/event-card';
import { MisEventosService, Evento } from '../../services/mis-eventos.service';
import { Dialog } from '@angular/cdk/dialog';
import { PublicarEvento } from '../../components/publicar-evento/publicar-evento';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-mis-eventos',
  standalone: true,
  imports: [RouterModule, EventCard, CommonModule],
  templateUrl: './mis-eventos.html',
  styleUrl: './mis-eventos.scss'
})
export class MisEventosComponent implements OnInit {
  events: Evento[] = [];
  filteredEvents: Evento[] = [];
  activeFilter: 'todos' | 'creados' | 'borradores' | 'colaboraciones' = 'todos';
  loading = true;
  error: string | null = null;

  constructor(
    private misEventosService: MisEventosService,
    private dialog: Dialog
  ) {}

  ngOnInit(): void {
    this.loadEvents();
  }

  onCardChanged(): void {
    // Refrescar lista al producirse cambios desde una card (editar, renunciar, etc.)
    this.loadEvents();
  }
  
  loadEvents(): void {
    this.loading = true;
    this.error = null;
    
    this.misEventosService.getEventosPorUsuario().subscribe({
      next: (eventos) => {
        this.events = eventos;
        this.applyFilter(this.activeFilter);
        this.loading = false;
      },
      error: (error) => {
        console.error('Error al cargar eventos:', error);
        this.error = 'Error al cargar eventos. Por favor, inténtalo de nuevo más tarde.';
        this.loading = false;
      }
    });
  }

  applyFilter(filter: 'todos' | 'creados' | 'borradores' | 'colaboraciones'): void {
    this.activeFilter = filter;
    
    console.log('Aplicando filtro:', filter);
    console.log('Total de eventos:', this.events.length);
    console.log('Eventos por estado:', {
      publicado: this.events.filter(e => e.status === 'publicado').length,
      creado: this.events.filter(e => e.status === 'creado').length,
      borrador: this.events.filter(e => e.status === 'borrador').length
    });
    
    if (filter === 'todos') {
      // Mostrar todos los eventos relacionados con el usuario que NO son borradores
      this.filteredEvents = this.events.filter(event => event.status !== 'borrador');
      console.log('Eventos filtrados (todos):', this.filteredEvents.length);
    } else if (filter === 'creados') {
      // Mostrar solo los eventos publicados o creados por mí (excluye colaboraciones)
      this.filteredEvents = this.events.filter(event => 
        (event.status === 'publicado' || event.status === 'creado') && !(event as any).soyColaborador
      );
      console.log('Eventos filtrados (creados por mí):', this.filteredEvents.length);
    } else if (filter === 'borradores') {
      // Mostrar solo los borradores
      this.filteredEvents = this.events.filter(event => event.status === 'borrador');
      console.log('Eventos filtrados (borradores):', this.filteredEvents.length);
    } else if (filter === 'colaboraciones') {
      // Mostrar solo eventos donde soy colaborador
      this.filteredEvents = this.events.filter(event => !!(event as any).soyColaborador);
      console.log('Eventos filtrados (colaboraciones):', this.filteredEvents.length);
    } else if (filter === 'colaboraciones') {
      // Mostrar solo los eventos donde participo como colaborador
      this.filteredEvents = this.events.filter(event => !!(event as any).soyColaborador);
      console.log('Eventos filtrados (colaboraciones):', this.filteredEvents.length);
    }
    
    console.log(`Filtro: ${filter} - Eventos filtrados: ${this.filteredEvents.length}`, this.filteredEvents);
  }

  // TrackBy function for better rendering performance
  trackByEventId(index: number, event: Evento): number | string {
    return event.id;
  }

  openCrearEventoModal(): void {
    const dialogRef = this.dialog.open(PublicarEvento, {
      minWidth: '50%',
      maxWidth: '95%',
      data: {}
    });

    dialogRef.closed.subscribe(result => {
      if (result) {
        // Reload events if a new one was created
        this.loadEvents();
      }
    });
  }
}
