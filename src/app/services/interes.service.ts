import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of, catchError, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { UserService } from './user.service';
export interface UsuarioResumen { id: string; nombreUsuario?: string; username?: string }

interface InteresResponse {
  success: boolean;
  message?: string;
  data?: {
    marcado?: boolean;
    quitado?: boolean;
    interesado?: boolean;
    cantidadInteresados?: number;
  };
}

@Injectable({
  providedIn: 'root'
})
export class InteresService {
  private apiUrl = `${environment.apiUrl}/api/eventos/interes`;
  // Caches e in-flight requests para reducir llamadas repetidas
  private countCache = new Map<string, { v: number; t: number }>();
  private statusCache = new Map<string, { v: { interesado: boolean; cantidadInteresados: number }; t: number }>();
  private inflightCount = new Map<string, Observable<number>>();
  private inflightStatus = new Map<string, Observable<{interesado: boolean, cantidadInteresados: number}>>();
  private readonly TTL_MS = 30000; // 30s
  constructor(
    private http: HttpClient,
    private userService: UserService
  ) { }

  // ======= Métodos cacheados para reducir llamadas =======
  obtenerCantidadInteresadosCached(idEvento: string): Observable<number> {
    const now = Date.now();
    const cached = this.countCache.get(idEvento);
    if (cached && (now - cached.t) < this.TTL_MS) {
      return of(cached.v);
    }
    const inflight = this.inflightCount.get(idEvento);
    if (inflight) return inflight;
    const req = this.obtenerCantidadInteresados(idEvento).pipe(
      map(val => { this.countCache.set(idEvento, { v: val, t: Date.now() }); this.inflightCount.delete(idEvento); return val; }),
      catchError(() => { this.inflightCount.delete(idEvento); return of(0); })
    );
    this.inflightCount.set(idEvento, req);
    return req;
  }

  consultarEstadoCached(idEvento: string): Observable<{interesado: boolean, cantidadInteresados: number}> {
    const now = Date.now();
    const cached = this.statusCache.get(idEvento);
    if (cached && (now - cached.t) < this.TTL_MS) {
      return of(cached.v);
    }
    const inflight = this.inflightStatus.get(idEvento);
    if (inflight) return inflight;
    const req = this.consultarEstado(idEvento).pipe(
      map(val => { this.statusCache.set(idEvento, { v: val, t: Date.now() }); this.inflightStatus.delete(idEvento); return val; }),
      catchError(() => { this.inflightStatus.delete(idEvento); return of({ interesado: false, cantidadInteresados: 0 }); })
    );
    this.inflightStatus.set(idEvento, req);
    return req;
  }

  /**
   * Marca interés en un evento
   * @param idEvento ID del evento
   * @returns Observable con la respuesta del servidor
   */
  marcarInteres(idEvento: string): Observable<{marcado: boolean, cantidadInteresados: number}> {
    // Obtener el ID del usuario utilizando el UserService
    const userId = this.userService.getIdUsuarioActual();
    if (!userId) {
      return of({ marcado: false, cantidadInteresados: 0 });
    }

    const headers = new HttpHeaders().set('X-User-Id', userId);
    
    return this.http.post<InteresResponse>(`${this.apiUrl}/${idEvento}/marcar`, {}, { headers })
      .pipe(
        map(response => {
          if (response.success && response.data) {
            return {
              marcado: response.data.marcado || false,
              cantidadInteresados: response.data.cantidadInteresados || 0
            };
          }
          return { marcado: false, cantidadInteresados: 0 };
        }),
        catchError(error => {
          console.error('Error al marcar interés:', error);
          return of({ marcado: false, cantidadInteresados: 0 });
        })
      );
  }

  /**
   * Quita el interés en un evento
   * @param idEvento ID del evento
   * @returns Observable con la respuesta del servidor
   */
  quitarInteres(idEvento: string): Observable<{quitado: boolean, cantidadInteresados: number}> {
    // Obtener el ID del usuario utilizando el UserService
    const userId = this.userService.getIdUsuarioActual();
    if (!userId) {
      return of({ quitado: false, cantidadInteresados: 0 });
    }

    const headers = new HttpHeaders().set('X-User-Id', userId);
    
    return this.http.post<InteresResponse>(`${this.apiUrl}/${idEvento}/quitar`, {}, { headers })
      .pipe(
        map(response => {
          if (response.success && response.data) {
            return {
              quitado: response.data.quitado || false,
              cantidadInteresados: response.data.cantidadInteresados || 0
            };
          }
          return { quitado: false, cantidadInteresados: 0 };
        }),
        catchError(error => {
          console.error('Error al quitar interés:', error);
          return of({ quitado: false, cantidadInteresados: 0 });
        })
      );
  }

  /**
   * Obtiene el estado de interés en un evento
   * @param idEvento ID del evento
   * @returns Observable con el estado de interés y la cantidad de interesados
   */
  consultarEstado(idEvento: string): Observable<{interesado: boolean, cantidadInteresados: number}> {
    // Obtener el ID del usuario utilizando el UserService
    const userId = this.userService.getIdUsuarioActual();
    if (!userId) {
      return this.obtenerCantidadInteresados(idEvento).pipe(
        map(cantidad => ({ interesado: false, cantidadInteresados: cantidad }))
      );
    }

    const headers = new HttpHeaders().set('X-User-Id', userId);
    
    return this.http.get<InteresResponse>(`${this.apiUrl}/${idEvento}/estado`, { headers })
      .pipe(
        map(response => {
          if (response.success && response.data) {
            return {
              interesado: response.data.interesado || false,
              cantidadInteresados: response.data.cantidadInteresados || 0
            };
          }
          return { interesado: false, cantidadInteresados: 0 };
        }),
        catchError(error => {
          console.error('Error al consultar estado de interés:', error);
          return of({ interesado: false, cantidadInteresados: 0 });
        })
      );
  }

  /**
   * Obtiene la cantidad de interesados en un evento
   * @param idEvento ID del evento
   * @returns Observable con la cantidad de interesados
   */
  obtenerCantidadInteresados(idEvento: string): Observable<number> {
    return this.http.get<InteresResponse>(`${this.apiUrl}/${idEvento}/cantidad`)
      .pipe(
        map(response => {
          if (response.success && response.data) {
            return response.data.cantidadInteresados || 0;
          }
          return 0;
        }),
        catchError(error => {
          console.error('Error al obtener cantidad de interesados:', error);
          return of(0);
        })
      );
  }
  
  /**
   * Obtiene los eventos en los que un usuario está interesado
   * @param idUsuario ID del usuario
   * @returns Observable con la lista de eventos
   */
  obtenerEventosInteresados(idUsuario?: string): Observable<any[]> {
    // Si no se proporciona un ID de usuario, usar el usuario actual
    const userId = idUsuario || this.userService.getIdUsuarioActual();
    if (!userId) {
      return of([]);
    }
    
    return this.http.get<InteresResponse>(`${this.apiUrl}/usuario/${userId}`)
      .pipe(
        map(response => {
          if (response.success && response.data) {
            return response.data as any[] || [];
          }
          return [];
        }),
        catchError(error => {
          console.error('Error al obtener eventos interesados:', error);
          return of([]);
        })
      );
  }

  /**
   * Obtiene los usuarios interesados en un evento (solo intereses activos)
   * @param idEvento ID del evento
   */
  getUsuariosInteresados(idEvento: string): Observable<UsuarioResumen[]> {
    return this.http.get<InteresResponse>(`${this.apiUrl}/${idEvento}/usuarios`).pipe(
      map(response => {
        if (response.success && response.data) {
          return response.data as unknown as UsuarioResumen[];
        }
        return [] as UsuarioResumen[];
      }),
      catchError(err => {
        console.error('Error al obtener usuarios interesados:', err);
        return of([] as UsuarioResumen[]);
      })
    );
  }
}
