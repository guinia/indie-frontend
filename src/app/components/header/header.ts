import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
<<<<<<< HEAD
=======

>>>>>>> f757bf662e8039879359e19395df0a2997f2b234
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { Dropdown } from "../dropdown/dropdown";
import { Filter } from "../filter/filter";
import { SearchService } from '../../services/search.service';
import { ChatServiceFacade } from '../../services/chat.service';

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
  
  private searchSubscription?: Subscription;

  constructor(
    private router: Router,
    private searchService: SearchService,
    public chatFacade: ChatServiceFacade
  ) {}

  ngOnInit(): void {
    this.chatFacade.loadChats();
    this.chatFacade.startAutoRefresh(30000);

  ngOnDestroy() {
    if (this.searchSubscription) {
      this.searchSubscription.unsubscribe();
    }
  }

  onSearch(event: Event) {
    event.preventDefault();
    if (this.searchTerm.trim()) {
      console.log('Realizando búsqueda desde header:', this.searchTerm);
      
      // Navegar a la página de resultados de búsqueda
      this.router.navigate(['/search-results'], { 
        queryParams: { q: this.searchTerm.trim() } 
      });
      
      // Limpiar el término de búsqueda después de navegar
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

  onSearchInput() {
    // Funcionalidad de búsqueda predictiva/autocompletar
    if (this.searchTerm.length > 2) {
      console.log('Búsqueda predictiva:', this.searchTerm);
      // Aquí podrías mostrar sugerencias en tiempo real
    }
  }

  onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.onSearch(event);
    }
  }

  private navigateToProfile(username: string) {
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
  imports: [RouterModule, CommonModule, Dropdown, Filter],
  templateUrl: './header.html',
  styleUrl: './header.scss'
})


  constructor(
    private router: Router,
    private searchService: SearchService
  ) {}

  ngOnInit() {
    // Aquí podrías suscribirte a resultados de búsqueda si necesitas mostrarlos en tiempo real
  }

  ngOnDestroy() {
    if (this.searchSubscription) {
      this.searchSubscription.unsubscribe();
    }
  }

  onSearch(event: Event) {
    event.preventDefault();
    if (this.searchTerm.trim()) {
      console.log('Realizando búsqueda desde header:', this.searchTerm);
      
      // Navegar a la página de resultados de búsqueda
      this.router.navigate(['/search-results'], { 
        queryParams: { q: this.searchTerm.trim() } 
      });
      
      // Limpiar el término de búsqueda después de navegar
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

  onSearchInput() {
    // Funcionalidad de búsqueda predictiva/autocompletar
    if (this.searchTerm.length > 2) {
      console.log('Búsqueda predictiva:', this.searchTerm);
      // Aquí podrías mostrar sugerencias en tiempo real
    }
  }

  onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.onSearch(event);
    }
  }

  private navigateToProfile(username: string) {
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
}
