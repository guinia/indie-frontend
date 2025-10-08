import { Injectable } from '@angular/core';
import { Observable, Subject, debounceTime, distinctUntilChanged, switchMap, of } from 'rxjs';

export interface SearchSuggestion {
  id: string;
  text: string;
  type: 'user' | 'event' | 'location';
  username?: string; // Para usuarios
  realName?: string; // Nombre real del usuario
}

@Injectable({
  providedIn: 'root'
})
export class SearchService {
  private searchSubject = new Subject<string>();

  constructor() { }

  // Búsqueda con debounce para texto predictivo
  search$ = this.searchSubject.pipe(
    debounceTime(300), // Espera 300ms después del último keystroke
    distinctUntilChanged(), // Solo busca si el término cambió
    switchMap(term => this.performSearch(term))
  );

  // Método público para iniciar una búsqueda
  search(term: string): void {
    console.log('SearchService.search llamado con:', term); // Debug log
    this.searchSubject.next(term);
  }

  // Simulación de búsqueda - aquí conectarías con tu API
  private performSearch(term: string): Observable<SearchSuggestion[]> {
    console.log('SearchService.performSearch llamado con:', term); // Debug log
    
    if (!term || term.length < 2) {
      console.log('Término muy corto, retornando array vacío'); // Debug log
      return of([]);
    }

    // Simulación de datos de usuarios más realistas
    const mockUsers: SearchSuggestion[] = [
      { id: '1', text: '@manolo123', type: 'user', username: 'manolo123', realName: 'Manuel López' },
      { id: '2', text: '@maria_garcia', type: 'user', username: 'maria_garcia', realName: 'María García' },
      { id: '3', text: '@martin_rock', type: 'user', username: 'martin_rock', realName: 'Martín Rockero' },
      { id: '4', text: '@marcos_dj', type: 'user', username: 'marcos_dj', realName: 'Marcos DJ' },
      { id: '5', text: '@macarena_singer', type: 'user', username: 'macarena_singer', realName: 'Macarena Cantante' },
      { id: '6', text: '@juan_perez', type: 'user', username: 'juan_perez', realName: 'Juan Pérez' },
      { id: '7', text: '@carlos_music', type: 'user', username: 'carlos_music', realName: 'Carlos Musician' },
      { id: '8', text: '@ana_singer', type: 'user', username: 'ana_singer', realName: 'Ana Singer' },
      { id: '9', text: '@rock_band_2025', type: 'user', username: 'rock_band_2025', realName: 'Rock Band 2025' },
      { id: '10', text: '@dj_electronico', type: 'user', username: 'dj_electronico', realName: 'DJ Electrónico' },
      { id: '11', text: '@cantante_indie', type: 'user', username: 'cantante_indie', realName: 'Cantante Indie' },
      { id: '12', text: '@artista_visual', type: 'user', username: 'artista_visual', realName: 'Artista Visual' },
      { id: '13', text: '@matias_bass', type: 'user', username: 'matias_bass', realName: 'Matías Bajista' },
      { id: '14', text: '@maximiliano_drums', type: 'user', username: 'maximiliano_drums', realName: 'Maximiliano Baterista' }
    ];

    const mockEvents: SearchSuggestion[] = [
      { id: '10', text: 'Festival de Rock Madrid 2025', type: 'event' },
      { id: '11', text: 'Concierto de Jazz en el Teatro', type: 'event' },
      { id: '12', text: 'Festival Indie Argentina', type: 'event' },
      { id: '13', text: 'Noche Electrónica Downtown', type: 'event' },
      { id: '14', text: 'Maratón Musical Benéfico', type: 'event' },
      { id: '15', text: 'Festival de Mariachi Guadalajara', type: 'event' },
      { id: '16', text: 'Rock en el Parque Central', type: 'event' },
      { id: '17', text: 'Concierto Acústico Café Central', type: 'event' },
      { id: '18', text: 'Festival de Metal Extremo', type: 'event' },
      { id: '19', text: 'Marathon de Techno 12 Horas', type: 'event' }
    ];

    const mockLocations: SearchSuggestion[] = [
      { id: '20', text: 'Buenos Aires, Argentina', type: 'location' },
      { id: '21', text: 'Córdoba, Argentina', type: 'location' },
      { id: '22', text: 'Rosario, Argentina', type: 'location' },
      { id: '23', text: 'Mendoza, Argentina', type: 'location' },
      { id: '24', text: 'Madrid, España', type: 'location' },
      { id: '25', text: 'Barcelona, España', type: 'location' },
      { id: '26', text: 'Ciudad de México, México', type: 'location' },
      { id: '27', text: 'Guadalajara, México', type: 'location' },
      { id: '28', text: 'Bogotá, Colombia', type: 'location' },
      { id: '29', text: 'Medellín, Colombia', type: 'location' }
    ];

    const allSuggestions = [...mockUsers, ...mockEvents, ...mockLocations];
    
    const filtered = allSuggestions.filter(suggestion => {
      const searchInText = suggestion.text.toLowerCase().includes(term.toLowerCase());
      const searchInUsername = suggestion.username?.toLowerCase().includes(term.toLowerCase());
      const searchInRealName = suggestion.realName?.toLowerCase().includes(term.toLowerCase());
      
      return searchInText || searchInUsername || searchInRealName;
    });

    // Priorizar usuarios que coincidan exactamente con el username
    const sortedResults = filtered.sort((a, b) => {
      if (a.type === 'user' && a.username === term.toLowerCase()) return -1;
      if (b.type === 'user' && b.username === term.toLowerCase()) return 1;
      if (a.type === 'user' && b.type !== 'user') return -1;
      if (b.type === 'user' && a.type !== 'user') return 1;
      return 0;
    });

    const finalResults = sortedResults.slice(0, 6); // Limitar a 6 resultados
    console.log('SearchService retornando resultados:', finalResults); // Debug log
    return of(finalResults);
  }

  // Método para búsqueda global (usado en el header)
  globalSearch(term: string): Observable<any[]> {
    if (!term || term.length < 2) {
      return of([]);
    }

    // Aquí implementarías la búsqueda global en tu backend
    console.log('Realizando búsqueda global para:', term);
    
    // Simulación de resultados globales
    const mockResults = [
      { id: 1, title: 'Resultado 1', type: 'event' },
      { id: 2, title: 'Resultado 2', type: 'user' },
    ];

    return of(mockResults.filter(result => 
      result.title.toLowerCase().includes(term.toLowerCase())
    ));
  }

  // Método para obtener todos los resultados de búsqueda (para la página de resultados)
  getAllSearchResults(term: string): Observable<SearchSuggestion[]> {
    if (!term || term.length < 2) {
      return of([]);
    }

    console.log('Obteniendo todos los resultados para:', term);

    // Usar la misma lógica que performSearch pero sin límite
    return this.performSearchExpanded(term);
  }

  // Versión expandida de performSearch que retorna más resultados
  private performSearchExpanded(term: string): Observable<SearchSuggestion[]> {
    console.log('SearchService.performSearchExpanded llamado con:', term);
    
    if (!term || term.length < 2) {
      console.log('Término muy corto, retornando array vacío');
      return of([]);
    }

    // Usar los mismos datos que en performSearch
    const mockUsers: SearchSuggestion[] = [
      { id: '1', text: '@manolo123', type: 'user', username: 'manolo123', realName: 'Manuel López' },
      { id: '2', text: '@maria_garcia', type: 'user', username: 'maria_garcia', realName: 'María García' },
      { id: '3', text: '@martin_rock', type: 'user', username: 'martin_rock', realName: 'Martín Rockero' },
      { id: '4', text: '@marcos_dj', type: 'user', username: 'marcos_dj', realName: 'Marcos DJ' },
      { id: '5', text: '@macarena_singer', type: 'user', username: 'macarena_singer', realName: 'Macarena Cantante' },
      { id: '6', text: '@juan_perez', type: 'user', username: 'juan_perez', realName: 'Juan Pérez' },
      { id: '7', text: '@carlos_music', type: 'user', username: 'carlos_music', realName: 'Carlos Musician' },
      { id: '8', text: '@ana_singer', type: 'user', username: 'ana_singer', realName: 'Ana Singer' },
      { id: '9', text: '@rock_band_2025', type: 'user', username: 'rock_band_2025', realName: 'Rock Band 2025' },
      { id: '10', text: '@dj_electronico', type: 'user', username: 'dj_electronico', realName: 'DJ Electrónico' },
      { id: '11', text: '@cantante_indie', type: 'user', username: 'cantante_indie', realName: 'Cantante Indie' },
      { id: '12', text: '@artista_visual', type: 'user', username: 'artista_visual', realName: 'Artista Visual' },
      { id: '13', text: '@matias_bass', type: 'user', username: 'matias_bass', realName: 'Matías Bajista' },
      { id: '14', text: '@maximiliano_drums', type: 'user', username: 'maximiliano_drums', realName: 'Maximiliano Baterista' }
    ];

    const mockEvents: SearchSuggestion[] = [
      { id: '20', text: 'Festival de Rock Madrid 2025', type: 'event' },
      { id: '21', text: 'Concierto de Jazz en el Teatro', type: 'event' },
      { id: '22', text: 'Festival Indie Argentina', type: 'event' },
      { id: '23', text: 'Noche Electrónica Downtown', type: 'event' },
      { id: '24', text: 'Maratón Musical Benéfico', type: 'event' },
      { id: '25', text: 'Festival de Mariachi Guadalajara', type: 'event' },
      { id: '26', text: 'Rock en el Parque Central', type: 'event' },
      { id: '27', text: 'Concierto Acústico Café Central', type: 'event' },
      { id: '28', text: 'Festival de Metal Extremo', type: 'event' },
      { id: '29', text: 'Noche de Reggaeton Latino', type: 'event' },
      { id: '30', text: 'Concierto Sinfónico Beethoven', type: 'event' },
      { id: '31', text: 'Festival de Folk Tradicional', type: 'event' },
      { id: '32', text: 'Batalla de Freestyle Rap', type: 'event' },
      { id: '33', text: 'Concierto de Piano Clásico', type: 'event' },
      { id: '34', text: 'Festival de Cumbia Moderna', type: 'event' },
      { id: '35', text: 'Noche de Karaoke Amateur', type: 'event' },
      { id: '36', text: 'Concierto de Violín Virtuoso', type: 'event' },
      { id: '37', text: 'Festival de Salsa Internacional', type: 'event' },
      { id: '38', text: 'Marathon de Techno 12 Horas', type: 'event' },
      { id: '39', text: 'Concierto Tributo a Queen', type: 'event' },
      { id: '40', text: 'Festival de Blues del Delta', type: 'event' },
      { id: '41', text: 'Noche de Stand-up Musical', type: 'event' },
      { id: '42', text: 'Concierto de Guitarra Flamenca', type: 'event' },
      { id: '43', text: 'Festival de Hip Hop Underground', type: 'event' },
      { id: '44', text: 'Madrugada de House Music', type: 'event' },
      { id: '45', text: 'Concierto de Ópera en el Teatro', type: 'event' },
      { id: '46', text: 'Festival de Tango Argentino', type: 'event' },
      { id: '47', text: 'Noche de Covers de los 80s', type: 'event' },
      { id: '48', text: 'Concierto de Música Celta', type: 'event' },
      { id: '49', text: 'Festival de Trap Latino', type: 'event' }
    ];

    const mockLocations: SearchSuggestion[] = [
      { id: '50', text: 'Buenos Aires, Argentina', type: 'location' },
      { id: '51', text: 'Córdoba, Argentina', type: 'location' },
      { id: '52', text: 'Rosario, Argentina', type: 'location' },
      { id: '53', text: 'Mendoza, Argentina', type: 'location' },
      { id: '54', text: 'Mar del Plata, Argentina', type: 'location' },
      { id: '55', text: 'Salta, Argentina', type: 'location' },
      { id: '56', text: 'Madrid, España', type: 'location' },
      { id: '57', text: 'Barcelona, España', type: 'location' },
      { id: '58', text: 'Ciudad de México, México', type: 'location' },
      { id: '59', text: 'Guadalajara, México', type: 'location' },
      { id: '60', text: 'Bogotá, Colombia', type: 'location' },
      { id: '61', text: 'Medellín, Colombia', type: 'location' },
      { id: '62', text: 'Lima, Perú', type: 'location' },
      { id: '63', text: 'Santiago, Chile', type: 'location' },
      { id: '64', text: 'Montevideo, Uruguay', type: 'location' }
    ];

    const allSuggestions = [...mockUsers, ...mockEvents, ...mockLocations];
    
    const filtered = allSuggestions.filter(suggestion => {
      const searchInText = suggestion.text.toLowerCase().includes(term.toLowerCase());
      const searchInUsername = suggestion.username?.toLowerCase().includes(term.toLowerCase());
      const searchInRealName = suggestion.realName?.toLowerCase().includes(term.toLowerCase());
      
      return searchInText || searchInUsername || searchInRealName;
    });

    // Ordenar pero sin límite de resultados
    const sortedResults = filtered.sort((a, b) => {
      if (a.type === 'user' && a.username === term.toLowerCase()) return -1;
      if (b.type === 'user' && b.username === term.toLowerCase()) return 1;
      if (a.type === 'user' && b.type !== 'user') return -1;
      if (b.type === 'user' && a.type !== 'user') return 1;
      return 0;
    });

    console.log('SearchService retornando todos los resultados:', sortedResults);
    return of(sortedResults); // Retornar todos los resultados, sin límite
  }
}