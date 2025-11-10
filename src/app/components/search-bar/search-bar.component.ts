import { Component, EventEmitter, Output, OnInit, OnDestroy, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SearchService, SearchSuggestion } from '../../services/search.service';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-search-bar',
  standalone: true,
  imports: [FormsModule, CommonModule],
  templateUrl:"./search-bar.component.html",
  styleUrl:"./search-bar.component.scss"
})
export class SearchBarComponent implements OnInit, OnDestroy {
  search = '';
  suggestions: SearchSuggestion[] = [];
  showSuggestions = false;
  @Input() enableSuggestions = true;
  @Input() placeholder = 'Buscar usuarios...';
  @Output() searchChange = new EventEmitter<string>();
  @Output() userSelected = new EventEmitter<string>();

  private searchSubscription?: Subscription;

  constructor(
    private searchService: SearchService,
    private router: Router
  ) {}

  ngOnInit() {
    if (!this.enableSuggestions) {
      return;
    }

    // Suscribirse a las sugerencias de búsqueda
    this.searchSubscription = this.searchService.search$.subscribe({
      next: (suggestions) => {
        console.log('Sugerencias recibidas:', suggestions); // Debug log
        this.suggestions = suggestions;
        this.showSuggestions = suggestions.length > 0;
        console.log('showSuggestions:', this.showSuggestions); // Debug log
      },
      error: (error) => {
        console.error('Error en búsqueda predictiva:', error);
        this.suggestions = [];
        this.showSuggestions = false;
      }
    });
  }

  ngOnDestroy() {
    if (this.searchSubscription) {
      this.searchSubscription.unsubscribe();
    }
  }

  onInputChange() {
    console.log('SearchBar input changed:', this.search); // Debug log
    this.searchChange.emit(this.search);
    
    // Activar búsqueda predictiva
    if (this.enableSuggestions && this.search.length >= 2) {
      console.log('Iniciando búsqueda predictiva para:', this.search); // Debug log
      this.searchService.search(this.search);
    } else {
      this.showSuggestions = false;
      this.suggestions = [];
      console.log('Búsqueda muy corta, ocultando sugerencias'); // Debug log
    }
  }

  onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.handleEnterKey();
    } else if (event.key === 'Escape') {
      if (this.enableSuggestions) {
        this.showSuggestions = false;
      }
    }
  }

  private handleEnterKey() {
    const searchTerm = this.search.trim();
    if (!searchTerm) return;

    if (!this.enableSuggestions) {
      this.searchChange.emit(searchTerm);
      this.showSuggestions = false;
      return;
    }

    // Navegar a la página de resultados de búsqueda
    this.router.navigate(['/search-results'], { 
      queryParams: { q: searchTerm } 
    });
    
    this.showSuggestions = false;
  }

  private navigateBasedOnSuggestion(suggestion: SearchSuggestion) {
    switch (suggestion.type) {
      case 'user':
        // Usar el username de la sugerencia o extraerlo del texto
        const username = suggestion.username || this.extractUsernameFromSuggestion(suggestion.text);
        this.navigateToProfile(username);
        break;
      case 'event':
        // Navegar a página de evento
        console.log('Navegando a evento:', suggestion.text);
        // this.router.navigate(['/evento', suggestion.id]);
        break;
      case 'location':
        // Buscar por ubicación
        console.log('Buscando por ubicación:', suggestion.text);
        // this.router.navigate(['/search'], { queryParams: { location: suggestion.text } });
        break;
    }
  }

  private extractUsernameFromSuggestion(suggestionText: string): string {
    // Si el formato es "@username", extraer sin el @
    if (suggestionText.startsWith('@')) {
      return suggestionText.substring(1);
    }
    // Si el formato es "Artista: username" o similar, extraer el username
    if (suggestionText.includes(':')) {
      return suggestionText.split(':')[1].trim();
    }
    // Si no tiene formato especial, usar como está
    return suggestionText.trim();
  }

  private searchByUsername(searchTerm: string) {
    // Limpiar el término de búsqueda
    let username = searchTerm.trim();
    
    // Si empieza con @, quitarlo
    if (username.startsWith('@')) {
      username = username.substring(1);
    }
    
    // Intentar navegar directamente al perfil del usuario
    this.navigateToProfile(username);
  }

  private navigateToProfile(username: string) {
    console.log('Navegando al perfil de:', username);
    this.userSelected.emit(username);
    
    // Navegar al perfil del usuario usando la ruta existente
    this.router.navigate(['/profile', username]).then(success => {
      if (success) {
        console.log('Navegación exitosa al perfil de:', username);
        // Limpiar el campo de búsqueda después de una navegación exitosa
        this.search = '';
      } else {
        console.error('No se pudo navegar al perfil del usuario:', username);
        // Podrías mostrar un mensaje de error aquí
        alert(`No se encontró el perfil del usuario: ${username}`);
      }
    }).catch(error => {
      console.error('Error al navegar al perfil:', error);
      alert(`Error al buscar el perfil del usuario: ${username}`);
    });
  }

  onSuggestionClick(suggestion: SearchSuggestion) {
    this.search = suggestion.text;
    this.showSuggestions = false;
    this.searchChange.emit(this.search);
    
    // Navegar basado en el tipo de sugerencia
    this.navigateBasedOnSuggestion(suggestion);
  }

  onBlur() {
    // Delay para permitir click en sugerencias
    if (this.enableSuggestions) {
      setTimeout(() => {
        this.showSuggestions = false;
      }, 200);
    }
  }

  onFocus() {
    if (this.enableSuggestions && this.suggestions.length > 0) {
      this.showSuggestions = true;
    }
  }
}
