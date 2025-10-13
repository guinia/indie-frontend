import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, Subject, debounceTime, distinctUntilChanged, switchMap, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { 
  ResultadoBusquedaDTO, 
  UsuarioBusquedaDTO, 
  EventoBusquedaDTO 
} from '../core/models/busqueda.model';


export interface SearchSuggestion {
  id: string;
  text: string;
  type: 'user' | 'event' | 'location';
  username?: string; // Para usuarios
  realName?: string; // Nombre real del usuario
  description?: string;
  organizerName?: string;
  organizerUsername?: string;
  eventDate?: string;
  location?: string;
}

@Injectable({
  providedIn: 'root'
})
export class SearchService {
  private readonly apiUrl = 'http://localhost:8080/api/busqueda';
  private searchSubject = new Subject<string>();

  constructor(private http: HttpClient) { }

  // Búsqueda con debounce para texto predictivo
  search$ = this.searchSubject.pipe(
    debounceTime(300), // Espera 300ms después del último keystroke
    distinctUntilChanged(), // Solo busca si el término cambió
    switchMap(term => this.performSearch(term))
  );

  // Método público para iniciar una búsqueda
  search(term: string): void {
    console.log('SearchService.search llamado con:', term);
    this.searchSubject.next(term);
  }

  // Búsqueda real conectada al backend
  private performSearch(term: string): Observable<SearchSuggestion[]> {
    console.log('SearchService.performSearch llamado con:', term);
    
    if (!term || term.length < 2) {
      console.log('Término muy corto, retornando array vacío');
      return of([]);
    }

    const params = new HttpParams()
      .set('q', term)
      .set('tipo', 'all')
      .set('limite', '6'); // Límite para sugerencias

    return this.http.get<ResultadoBusquedaDTO>(`${this.apiUrl}`, { params }).pipe(
      map(result => this.convertToSuggestions(result)),
      catchError(error => {
        console.error('Error en búsqueda:', error);
        return of([]); // Retornar array vacío en caso de error
      })
    );
  }

  // Búsqueda expandida para la página de resultados
  private performSearchExpanded(term: string): Observable<SearchSuggestion[]> {
    console.log('SearchService.performSearchExpanded llamado con:', term);
    
    if (!term || term.length < 2) {
      console.log('Término muy corto, retornando array vacío');
      return of([]);
    }

    const params = new HttpParams()
      .set('q', term)
      .set('tipo', 'all')
      .set('limite', '50'); // Límite mayor para página de resultados

    return this.http.get<ResultadoBusquedaDTO>(`${this.apiUrl}`, { params }).pipe(
      map(result => this.convertToSuggestions(result)),
      catchError(error => {
        console.error('Error en búsqueda expandida:', error);
        return of([]); // Retornar array vacío en caso de error
      })
    );
  }

  // Convertir respuesta del backend a SearchSuggestion[]
  private convertToSuggestions(resultado: ResultadoBusquedaDTO): SearchSuggestion[] {
    const suggestions: SearchSuggestion[] = [];

    // Convertir usuarios
    resultado.usuarios.forEach(usuario => {
      suggestions.push({
        id: usuario.id,
        text: `@${usuario.username}`,
        type: 'user',
        username: usuario.username,
        realName: usuario.nombreUsuario, // Solo mostrar el nombre, sin apellido
        description: usuario.descripcionUsuario
      });
    });

    // Convertir eventos
    resultado.eventos.forEach(evento => {
      suggestions.push({
        id: evento.id,
        text: evento.tituloEvento,
        type: 'event',
        description: evento.descripcionEvento,
        organizerName: evento.nombreOrganizador,
        organizerUsername: evento.usernameOrganizador,
        eventDate: evento.fechaHoraEvento,
        location: evento.ubicacionEvento
      });
    });

    console.log('Convertidos a suggestions:', suggestions);
    return suggestions;
  }

  // Método para búsqueda global (usado en el header)
  globalSearch(term: string): Observable<any[]> {
    if (!term || term.length < 2) {
      return of([]);
    }

    console.log('Realizando búsqueda global para:', term);
    
    const params = new HttpParams()
      .set('q', term)
      .set('tipo', 'all')
      .set('limite', '20');

    return this.http.get<ResultadoBusquedaDTO>(`${this.apiUrl}`, { params }).pipe(
      map(result => {
        // Convertir a formato más simple para búsqueda global
        const globalResults: any[] = [];
        
        result.usuarios.forEach(usuario => {
          globalResults.push({
            id: usuario.id,
            title: `@${usuario.username} (${usuario.nombreUsuario})`, // Solo mostrar el nombre, sin apellido
            type: 'user',
            username: usuario.username,
            description: usuario.descripcionUsuario
          });
        });

        result.eventos.forEach(evento => {
          globalResults.push({
            id: evento.id,
            title: evento.tituloEvento,
            type: 'event',
            description: evento.descripcionEvento,
            organizerName: evento.nombreOrganizador
          });
        });

        return globalResults;
      }),
      catchError(error => {
        console.error('Error en búsqueda global:', error);
        return of([]);
      })
    );
  }

  // Método para obtener todos los resultados de búsqueda (para la página de resultados)
  getAllSearchResults(term: string): Observable<SearchSuggestion[]> {
    if (!term || term.length < 2) {
      return of([]);
    }

    console.log('Obteniendo todos los resultados para:', term);
    return this.performSearchExpanded(term);
  }

  // Método para búsqueda con filtro de tipo de usuario
  getAllSearchResultsWithFilter(term: string, tipoUsuario: string): Observable<SearchSuggestion[]> {
    console.log('Buscando con filtro:', { term, tipoUsuario });
    
    const params = new HttpParams()
      .set('q', term || '')
      .set('tipoUsuario', tipoUsuario)
      .set('limite', '50');

    return this.http.get<ResultadoBusquedaDTO>(`${this.apiUrl}`, { params }).pipe(
      map(result => this.convertToSuggestions(result)),
      catchError(error => {
        console.error('Error en búsqueda con filtro:', error);
        return of([]);
      })
    );
  }

  // Métodos específicos para tipos de búsqueda
  
  // Buscar solo usuarios
  searchUsers(term: string, limit: number = 10): Observable<UsuarioBusquedaDTO[]> {
    if (!term || term.length < 2) {
      return of([]);
    }

    const params = new HttpParams()
      .set('q', term)
      .set('limite', limit.toString());

    return this.http.get<ResultadoBusquedaDTO>(`${this.apiUrl}/usuarios`, { params }).pipe(
      map(result => result.usuarios),
      catchError(error => {
        console.error('Error en búsqueda de usuarios:', error);
        return of([]);
      })
    );
  }

  // Buscar solo eventos
  searchEvents(term: string, limit: number = 10): Observable<EventoBusquedaDTO[]> {
    if (!term || term.length < 2) {
      return of([]);
    }

    const params = new HttpParams()
      .set('q', term)
      .set('limite', limit.toString());

    return this.http.get<ResultadoBusquedaDTO>(`${this.apiUrl}/eventos`, { params }).pipe(
      map(result => result.eventos),
      catchError(error => {
        console.error('Error en búsqueda de eventos:', error);
        return of([]);
      })
    );
  }
}

