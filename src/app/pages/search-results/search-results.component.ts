import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SearchService, SearchSuggestion } from '../../services/search.service';

@Component({
  selector: 'app-search-results',
  standalone: true,
  imports: [CommonModule, FormsModule],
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

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private searchService: SearchService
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

  private performSearch() {
    this.loading = true;
    this.noResults = false;

    // Usar el método expandido de búsqueda con filtro de tipo si está disponible
    if (this.filtroActivo && this.tipoFiltro) {
      this.searchService.getAllSearchResultsWithFilter(this.searchTerm || '', this.tipoFiltro).subscribe({
        next: (results: SearchSuggestion[]) => {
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
  }

  onUserClick(user: SearchSuggestion) {
    const username = user.username || this.extractUsername(user.text);
    this.router.navigate(['/profile', username]);
  }

  onEventClick(event: SearchSuggestion) {
    // Navegar a la página del evento
    console.log('Navegando a evento:', event.text);
    // this.router.navigate(['/evento', event.id]);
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