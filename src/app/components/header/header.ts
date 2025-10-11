import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { Dropdown } from "../dropdown/dropdown";
import { Filter } from "../filter/filter";
import { SearchService } from '../../services/search.service';
import { ChatServiceFacade } from '../../services/chat.service';
import { NotificationService } from '../../services/notification.service';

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

  // Notificaciones dropdown
  showNotif = false;
  recentNotifs: { id: string; contenidoNotificacion: string; createdAt?: string; actionUrl?: string }[] = [];
  loadingNotifs = false;

  constructor(
    private router: Router,
    private searchService: SearchService,
    public chatFacade: ChatServiceFacade,
    public notif: NotificationService
  ) {}

  ngOnInit(): void {
    this.chatFacade.loadChats();
    this.chatFacade.startAutoRefresh(4000);
    this.notif.startPolling(7000);
  }

  ngOnDestroy(): void {
    if (this.searchSubscription) {
      this.searchSubscription.unsubscribe();
    }
  }

  onSearch(event: Event): void {
    event.preventDefault();
    if (this.searchTerm.trim()) {
      // Navegar a la página de resultados de búsqueda
      this.router.navigate(['/search-results'], {
        queryParams: { q: this.searchTerm.trim() }
      });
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

  onSearchInput(): void {
    // Funcionalidad de búsqueda predictiva/autocompletar
    if (this.searchTerm.length > 2) {
      console.log('Búsqueda predictiva:', this.searchTerm);
      // Aquí podrías mostrar sugerencias en tiempo real
    }
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.onSearch(event);
    }
  }

  private navigateToProfile(username: string): void {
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

  toggleNotifMenu() {
    this.showNotif = !this.showNotif;
    if (this.showNotif) this.loadRecentNotifs();
  }

  private loadRecentNotifs() {
    this.loadingNotifs = true;
    this.notif.getRecent(6).subscribe((list: any[]) => {
      this.recentNotifs = (list || []).slice(0, 6);
      this.loadingNotifs = false;
    }, () => { this.loadingNotifs = false; });
  }

  openNotification(n: { actionUrl?: string }) {
    const url = n?.actionUrl || '/configuracion-profile/notificaciones';
    this.showNotif = false;
    this.router.navigateByUrl(url);
  }
}
