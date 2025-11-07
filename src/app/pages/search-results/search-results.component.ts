import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SearchService, SearchSuggestion } from '../../services/search.service';
import { UserService } from '../../services/user.service';
import { Usuario } from '../../core/models/usuario.model';
import { EventDetailModalComponent } from '../../components/event-detail-modal/event-detail-modal';

@Component({
  selector: 'app-search-results',
  standalone: true,
  imports: [CommonModule, FormsModule, EventDetailModalComponent],
  templateUrl: './search-results.component.html',
  styleUrl: './search-results.component.scss'
})
export class SearchResultsComponent implements OnInit {
  searchTerm = '';
  tipoFiltro = '';
  filtroActivo = false;
  allResults: SearchSuggestion[] = [];
  userResults: SearchSuggestion[] = [];
  eventResults: SearchSuggestion[] = [];
  locationResults: SearchSuggestion[] = [];
  loading = false;
  noResults = false;

  // Propiedades para el modal de eventos
  showEventModal = false;
  selectedEvent: SearchSuggestion | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private searchService: SearchService,
    private userService: UserService
  ) {}

  ngOnInit() {
    // Obtener parámetros de búsqueda y filtros de los query params
    this.route.queryParams.subscribe(params => {
      this.searchTerm = params['q'] || '';
      this.tipoFiltro = params['tipo'] || '';
      this.filtroActivo = params['filtroActivo'] === 'true';
      
      // Si hay filtro activo o término de búsqueda, realizar búsqueda
      if (this.searchTerm || this.filtroActivo) {
        this.performSearch();
      }
    });
  }

  /**
   * Determina el nombre visible del tipo/rol de un SearchSuggestion.
   * El campo `tipoUsuario` puede venir como string o como objeto; también
   * soportamos `subTipoUsuario` y otras variantes.
   */
  determineTipoUsuarioNombreFromSuggestion(s: SearchSuggestion | null): string | null {
    if (!s) return null;
    // Priorizar si viene tipoUsuario como string limpio
    const tipo = s.tipoUsuario;
    if (typeof tipo === 'string' && tipo.trim()) return tipo.toString().trim();

    // Si vino como objeto (ej: { nombreTipoUsuario }) intentamos extraerlo
    try {
      const anyTipo: any = tipo as any;
      if (anyTipo && anyTipo.nombreTipoUsuario) return anyTipo.nombreTipoUsuario;
    } catch {}

    // Subtipo como fallback
    if (s.subTipoUsuario && typeof s.subTipoUsuario === 'string') return s.subTipoUsuario;
    try {
      const anySub: any = s.subTipoUsuario as any;
      if (anySub && anySub.nombreTipoUsuario) return anySub.nombreTipoUsuario;
      if (anySub && anySub.nombreSubTipoUsuario) return anySub.nombreSubTipoUsuario;
    } catch {}

    // Si no hay nada explícito, devolver null para que el template muestre 'Usuario'
    return null;
  }

  private performSearch() {
    console.log('🔍 SearchResults.performSearch() iniciado con:', {
      searchTerm: this.searchTerm,
      tipoFiltro: this.tipoFiltro,
      filtroActivo: this.filtroActivo
    });

    this.loading = true;
    this.noResults = false;

    // Usar el método expandido de búsqueda con filtro de tipo si está disponible
    if (this.filtroActivo && this.tipoFiltro) {
      console.log(`🎯 Aplicando filtro por tipo de usuario: "${this.tipoFiltro}"`);
      this.searchService.getAllSearchResultsWithFilter(this.searchTerm || '', this.tipoFiltro).subscribe({
        next: (results: SearchSuggestion[]) => {
          console.log(`📊 Resultados recibidos con filtro "${this.tipoFiltro}":`, {
            totalResultados: results.length,
            resultados: results.map(r => ({
              id: r.id,
              text: r.text,
              type: r.type,
              username: r.username,
              realName: r.realName
            }))
          });
          this.allResults = results;
          this.categorizeResults();
          this.loading = false;
          this.noResults = results.length === 0;
        },
        error: (error: any) => {
          console.error('Error en búsqueda con filtro:', error);
          this.loading = false;
          this.noResults = true;
        }
      });
    } else {
      // Búsqueda normal sin filtro
      this.searchService.getAllSearchResults(this.searchTerm).subscribe({
        next: (results: SearchSuggestion[]) => {
          this.allResults = results;
          this.categorizeResults();
          this.loading = false;
          this.noResults = results.length === 0;
        },
        error: (error: any) => {
          console.error('Error en búsqueda:', error);
          this.loading = false;
          this.noResults = true;
        }
      });
    }
  }

  private categorizeResults() {
    this.userResults = this.allResults.filter(r => r.type === 'user');
    this.eventResults = this.allResults.filter(r => r.type === 'event');
    this.locationResults = this.allResults.filter(r => r.type === 'location');
    
    console.log('📈 Resultados categorizados:', {
      usuarios: this.userResults.length,
      eventos: this.eventResults.length,
      ubicaciones: this.locationResults.length,
      filtroAplicado: this.filtroActivo ? this.tipoFiltro : 'ninguno'
    });

    // Intentar enriquecer los resultados de usuario con el tipo/rol si no vienen
    this.enrichUserResultsWithTipo();
  }

  /**
   * Para cada resultado de usuario que no tenga `tipoUsuario`, intentamos
   * obtener el perfil completo para extraer el tipo y actualizar la sugerencia.
   */
  private enrichUserResultsWithTipo(): void {
    if (!this.userResults || this.userResults.length === 0) return;

    // Limitar el número de requests simultáneos para no saturar el backend
    const MAX_TO_ENRICH = 10;
    let enriched = 0;

    this.userResults.forEach((sugg) => {
      if (enriched >= MAX_TO_ENRICH) return;
      if (sugg.tipoUsuario && sugg.tipoUsuario.toString().trim()) return; // ya tiene tipo
      const username = sugg.username || (sugg.text || '').replace(/^@/, '');
      if (!username) return;

      enriched++;
      this.userService.getPerfilPorUsername(username).subscribe({
        next: (u: Usuario) => {
          const tipo = this.determineTipoFromUsuario(u);
          if (tipo) {
            sugg.tipoUsuario = tipo;
          }
        },
        error: () => {
          // Silencioso: no hacer nada si falla
        }
      });
    });
  }

  private determineTipoFromUsuario(u: Usuario | null): string | null {
    if (!u) return null;
    return (
      u.tipoUsuario?.nombreTipoUsuario ||
      (u as any).nombreTipoUsuario ||
      u.subTipoUsuario?.nombreTipoUsuario ||
      (u.subTipoUsuario as any)?.nombreSubTipoUsuario ||
      null
    );
  }

  onUserClick(user: SearchSuggestion) {
    const username = user.username || this.extractUsername(user.text);
    this.router.navigate(['/profile', username]);
  }

  onEventClick(event: SearchSuggestion) {
    console.log('Abriendo modal para evento:', event.text);
    this.selectedEvent = event;
    this.showEventModal = true;
  }

  closeEventModal() {
    this.showEventModal = false;
    this.selectedEvent = null;
  }

  // Métodos para extraer fecha y hora del formato ISO
  extractDate(dateTime: string | undefined): string {
    if (!dateTime) return '';
    try {
      const date = new Date(dateTime);
      return date.toISOString().split('T')[0]; // YYYY-MM-DD
    } catch {
      return '';
    }
  }

  extractTime(dateTime: string | undefined): string {
    if (!dateTime) return '';
    try {
      const date = new Date(dateTime);
      return date.toTimeString().split(' ')[0].substring(0, 5); // HH:MM
    } catch {
      return '';
    }
  }

  onLocationClick(location: SearchSuggestion) {
    // Buscar por ubicación
    console.log('Buscando por ubicación:', location.text);
    // this.router.navigate(['/search'], { queryParams: { location: location.text } });
  }

  private extractUsername(text: string): string {
    if (text.startsWith('@')) {
      return text.substring(1);
    }
    return text;
  }

  goBack() {
    window.history.back();
  }

  newSearch(event: Event) {
    event.preventDefault();
    if (this.searchTerm.trim()) {
      // Actualizar URL con nuevo término de búsqueda
      this.router.navigate(['/search-results'], {
        queryParams: {
          q: this.searchTerm,
          ...(this.filtroActivo && this.tipoFiltro ? { tipo: this.tipoFiltro, filtroActivo: true } : {})
        }
      });
    }
  }

  clearFilter() {
    // Remover el filtro y mantener solo el término de búsqueda si existe
    this.router.navigate(['/search-results'], {
      queryParams: this.searchTerm ? { q: this.searchTerm } : {}
    });
  }
}