import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, Subject, debounceTime, distinctUntilChanged, switchMap, of, forkJoin } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { 
  ResultadoBusquedaDTO, 
  UsuarioBusquedaDTO, 
  EventoBusquedaDTO 
} from '../core/models/busqueda.model';
import { EventoService, EventoResponse } from './evento.service';
import { AdminUsuariosService } from './panel-admin/admin-usuarios.service';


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
  // Nombre del tipo de usuario (rol) si aplica
  tipoUsuario?: string;
  subTipoUsuario?: string;
}

@Injectable({
  providedIn: 'root'
})
export class SearchService {
  private readonly apiUrl = 'http://localhost:8080/api/busqueda';
  private searchSubject = new Subject<string>();

  constructor(
    private http: HttpClient, 
    private eventoService: EventoService,
    private adminUsuariosService: AdminUsuariosService
  ) { }

  /**
   * Verifica si un usuario está dado de baja (filtro de seguridad adicional)
   */
  private isUserDeleted(usuario: UsuarioBusquedaDTO): boolean {
    return usuario.deletedAt != null;
  }

  /**
   * Filtra usuarios que no estén dados de baja (filtro de seguridad adicional)
   */
  private filterActiveUsers(usuarios: UsuarioBusquedaDTO[]): UsuarioBusquedaDTO[] {
    return usuarios.filter(usuario => !this.isUserDeleted(usuario));
  }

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

  // Búsqueda real conectada al backend - usando eventos publicados
  private performSearch(term: string): Observable<SearchSuggestion[]> {
    console.log('SearchService.performSearch llamado con:', term);
    
    if (!term || term.length < 2) {
      console.log('Término muy corto, retornando array vacío');
      return of([]);
    }

    // Para el dropdown rápido también usamos eventos publicados
    const usuariosParams = new HttpParams()
      .set('q', term)
      .set('tipo', 'usuarios')
      .set('limite', '3');

    const busquedaUsuarios = this.http.get<ResultadoBusquedaDTO>(`${this.apiUrl}`, { params: usuariosParams });
    const busquedaEventos = this.obtenerEventosPublicadosConBusqueda(term);

    return forkJoin({
      usuarios: busquedaUsuarios,
      eventos: busquedaEventos
    }).pipe(
      map(results => {
        // Filtrar usuarios dados de baja como medida de seguridad adicional
        const usuariosActivos = this.filterActiveUsers(results.usuarios.usuarios || []);
        
        // Combinar resultados limitados para el dropdown
        const resultadoCombinado: ResultadoBusquedaDTO = {
          usuarios: usuariosActivos.slice(0, 3),
          eventos: (results.eventos.eventos || []).slice(0, 3),
          totalUsuarios: usuariosActivos.length,
          totalEventos: results.eventos.totalEventos || 0,
          terminoBuscado: term
        };

        return this.convertToSuggestions(resultadoCombinado);
      }),
      catchError(error => {
        console.error('Error en búsqueda rápida:', error);
        return of([]); // Retornar array vacío en caso de error
      })
    );
  }

  // Búsqueda expandida para la página de resultados - usando eventos publicados
  private performSearchExpanded(term: string): Observable<SearchSuggestion[]> {
    console.log('SearchService.performSearchExpanded llamado con:', term);
    
    if (!term || term.length < 2) {
      console.log('Término muy corto, retornando array vacío');
      return of([]);
    }

    // Búsqueda separada: usuarios del endpoint general, eventos solo publicados
    const usuariosParams = new HttpParams()
      .set('q', term)
      .set('tipo', 'usuarios')
      .set('limite', '25');

    const busquedaUsuarios = this.http.get<ResultadoBusquedaDTO>(`${this.apiUrl}`, { params: usuariosParams });
    const busquedaEventos = this.obtenerEventosPublicadosConBusqueda(term);

    return forkJoin({
      usuarios: busquedaUsuarios,
      eventos: busquedaEventos
    }).pipe(
      map(results => {
        console.log('Respuesta usuarios:', results.usuarios);
        console.log('Respuesta eventos publicados:', results.eventos);

        // Filtrar usuarios dados de baja como medida de seguridad adicional
        const usuariosActivos = this.filterActiveUsers(results.usuarios.usuarios || []);

        // Combinar resultados
        const resultadoCombinado: ResultadoBusquedaDTO = {
          usuarios: usuariosActivos,
          eventos: results.eventos.eventos || [],
          totalUsuarios: usuariosActivos.length,
          totalEventos: results.eventos.totalEventos || 0,
          terminoBuscado: term
        };

        return this.convertToSuggestions(resultadoCombinado);
      }),
      catchError(error => {
        console.error('Error en búsqueda expandida separada:', error);
        return of([]);
      })
    );
  }

  // Método para obtener eventos publicados y filtrarlos por término de búsqueda
  private obtenerEventosPublicadosConBusqueda(term: string): Observable<ResultadoBusquedaDTO> {
    console.log('Obteniendo eventos publicados para filtrar con término:', term);
    
    // Primero obtenemos todos los usuarios para luego obtener sus eventos publicados
    return this.http.get<ResultadoBusquedaDTO>(`${this.apiUrl}`, { 
      params: new HttpParams().set('q', '').set('tipo', 'usuarios').set('limite', '100') 
    }).pipe(
      switchMap(usuariosResponse => {
        const usuarios = usuariosResponse.usuarios || [];
        console.log(`Encontrados ${usuarios.length} usuarios, obteniendo sus eventos publicados...`);
        
        if (usuarios.length === 0) {
          return of({
            usuarios: [],
            eventos: [],
            totalUsuarios: 0,
            totalEventos: 0,
            terminoBuscado: term
          } as ResultadoBusquedaDTO);
        }

        // Obtener eventos publicados de todos los usuarios en paralelo
        const eventosObservables = usuarios.map(usuario => 
          this.eventoService.getEventosPublicadosPorUsuario(usuario.id).pipe(
            catchError(error => {
              console.warn(`Error al obtener eventos de usuario ${usuario.id}:`, error);
              return of([]);
            })
          )
        );

        return forkJoin(eventosObservables).pipe(
          map(eventosArrays => {
            // Combinar todos los eventos de todos los usuarios
            const todosEventos = eventosArrays.flat();
            console.log(` Total eventos publicados encontrados: ${todosEventos.length}`);
            
            // Filtrar eventos que coincidan con el término de búsqueda
            const eventosFiltrados = todosEventos.filter(evento => {
              const termLower = term.toLowerCase();
              return (
                evento.titulo?.toLowerCase().includes(termLower) ||
                evento.descripcion?.toLowerCase().includes(termLower) ||
                evento.ubicacion?.toLowerCase().includes(termLower) ||
                evento.creador?.username?.toLowerCase().includes(termLower) ||
                evento.creador?.nombreCompleto?.toLowerCase().includes(termLower)
              );
            });
            
            console.log(` Eventos filtrados por término '${term}': ${eventosFiltrados.length}`);
            
            // Convertir al formato esperado (EventoBusquedaDTO)
            const eventosConvertidos: EventoBusquedaDTO[] = eventosFiltrados.map(evento => ({
              id: evento.id,
              tituloEvento: evento.titulo,
              descripcionEvento: evento.descripcion,
              fechaHoraEvento: `${evento.fecha}T${evento.hora}`,
              ubicacionEvento: evento.ubicacion,
              nombreOrganizador: evento.creador?.nombreCompleto || 'Organizador desconocido',
              usernameOrganizador: evento.creador?.username || 'unknown'
            }));
            
            return {
              usuarios: [],
              eventos: eventosConvertidos,
              totalUsuarios: 0,
              totalEventos: eventosConvertidos.length,
              terminoBuscado: term
            } as ResultadoBusquedaDTO;
          })
        );
      }),
      catchError(error => {
        console.error('Error al obtener eventos publicados:', error);
        return of({
          usuarios: [],
          eventos: [],
          totalUsuarios: 0,
          totalEventos: 0,
          terminoBuscado: term
        } as ResultadoBusquedaDTO);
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
        ,
        tipoUsuario: usuario.tipoUsuario,
        subTipoUsuario: usuario.subTipoUsuario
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
    console.log('NUEVA ESTRATEGIA: Usando AdminUsuariosService para obtener usuarios con tipos completos');
    
    // NUEVA ESTRATEGIA: Usar AdminUsuariosService que devuelve usuarios con tipos completos
    return this.adminUsuariosService.obtenerUsuarios().pipe(
      map(usuariosCompletos => {
        console.log('Usuarios completos del AdminService:', usuariosCompletos);
        console.log(`Total usuarios recibidos: ${usuariosCompletos?.length || 0}`);
        
        // Primero filtrar por tipo de usuario
        let usuariosFiltrados = usuariosCompletos || [];
        
        // LOGGING DETALLADO: Mostrar estructura de cada usuario
        if (usuariosFiltrados.length > 0) {
          console.log('ANÁLISIS DETALLADO DE USUARIOS COMPLETOS:');
          usuariosFiltrados.slice(0, 3).forEach((usuario: any, index: number) => {
            console.log(`Usuario ${index + 1}:`, {
              id: usuario.id,
              username: usuario.username || usuario.nombreUsuario,
              email: usuario.email || usuario.emailUsuario,
              tipoUsuario: usuario.tipoUsuario,
              nombreTipoUsuario: usuario.nombreTipoUsuario,
              tipoUsuarioId: usuario.tipoUsuarioId,
              todasLasPropiedades: Object.keys(usuario),
              estructuraCompleta: JSON.stringify(usuario, null, 2)
            });
          });
          
          console.log(`Filtro objetivo: "${tipoUsuario}"`);
          
          // Filtrar por tipo de usuario
          usuariosFiltrados = usuariosFiltrados.filter((usuario: any) => {
            const tipoUsuario1 = usuario.tipoUsuario?.toLowerCase() || '';
            const nombreTipoUsuario = usuario.nombreTipoUsuario?.toLowerCase() || '';
            const targetTipo = tipoUsuario.toLowerCase();
            const coincide = tipoUsuario1 === targetTipo || nombreTipoUsuario === targetTipo;
            
            console.log(`Usuario "${usuario.username || usuario.nombreUsuario}": tipoUsuario="${tipoUsuario1}", nombreTipoUsuario="${nombreTipoUsuario}", coincide con "${targetTipo}": ${coincide}`);
            return coincide;
          });
          
          console.log(`Usuarios filtrados por tipo: ${usuariosFiltrados.length}`);
          
          // Si hay término de búsqueda, filtrar también por texto
          if (term && term.trim()) {
            const termLower = term.toLowerCase();
            usuariosFiltrados = usuariosFiltrados.filter((usuario: any) => {
              const username = (usuario.username || usuario.nombreUsuario || '').toLowerCase();
              const nombreCompleto = (usuario.nombreCompleto || usuario.nombreUsuario || '').toLowerCase();
              const email = (usuario.email || usuario.emailUsuario || '').toLowerCase();
              const descripcion = (usuario.descripcion || usuario.descripcionUsuario || '').toLowerCase();
              
              const coincide = username.includes(termLower) || 
                             nombreCompleto.includes(termLower) || 
                             email.includes(termLower) || 
                             descripcion.includes(termLower);
              
              console.log(`Filtro texto "${term}" en "${username}": ${coincide ? 'INCLUIDO' : 'EXCLUIDO'}`);
              return coincide;
            });
            
            console.log(`Usuarios filtrados por texto: ${usuariosFiltrados.length}`);
          }
        } else {
          console.log('⚠No se recibieron usuarios del AdminService');
        }
        
        // Convertir usuarios del AdminService al formato UsuarioBusquedaDTO
        const usuariosConvertidos: UsuarioBusquedaDTO[] = usuariosFiltrados.map((usuario: any) => {
          const tipoCanonCandidates = [
            typeof usuario.tipoUsuario === 'string' ? usuario.tipoUsuario : null,
            usuario.tipoUsuario?.nombreTipoUsuario,
            usuario.tipoUsuario?.tipoUsuario,
            usuario.nombreTipoUsuario
          ];
          const tipoCanon = (tipoCanonCandidates.find((valor: any) => !!(valor && valor.toString().trim())) || '').toString().trim();
          return {
            id: usuario.id,
            username: usuario.username || usuario.nombreUsuario || '',
            nombreUsuario: usuario.nombreUsuario || '',
            apellidoUsuario: usuario.apellidoUsuario || '',
            nombreCompleto: usuario.nombreCompleto || `${usuario.nombreUsuario || ''} ${usuario.apellidoUsuario || ''}`.trim(),
            emailUsuario: usuario.email || usuario.emailUsuario || '',
            descripcionUsuario: usuario.descripcion || usuario.descripcionUsuario || null,
            tipoUsuario: tipoCanon,
            subTipoUsuario: tipoCanon || null
          };
        });
        
        console.log(`Usuarios convertidos finales: ${usuariosConvertidos.length}`);
        
        // Crear resultado en formato ResultadoBusquedaDTO
        const resultadoFiltrado: ResultadoBusquedaDTO = {
          usuarios: usuariosConvertidos,
          eventos: [], // No incluir eventos cuando filtramos por tipo de usuario
          totalUsuarios: usuariosConvertidos.length,
          totalEventos: 0,
          terminoBuscado: term
        };
        
        return this.convertToSuggestions(resultadoFiltrado);
      }),
      catchError(error => {
        console.error('Error al obtener usuarios del AdminService:', error);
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
      map(result => this.filterActiveUsers(result.usuarios)),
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

