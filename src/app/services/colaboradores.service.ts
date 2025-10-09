import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, throwError, of, tap, forkJoin } from 'rxjs';
import { Usuario } from '../core/models/usuario.model';

@Injectable({ providedIn: 'root' })
export class ColaboradoresService {
  private apiUrl = 'http://localhost:8080/api/usuario';
  
  constructor(private http: HttpClient) {}
  
  /**
   * Obtiene los datos de un usuario por su ID
   * @param userId ID del usuario a buscar
   * @returns Observable con los datos del usuario o un error si no se encuentra
   */
  obtenerUsuarioPorId(userId: string): Observable<Usuario> {
    console.log('Obteniendo usuario por ID:', userId);
    const url = `${this.apiUrl}/${userId}`;
    
    return this.http.get<Usuario>(url).pipe(
      catchError((error: HttpErrorResponse) => {
        console.error('Error al obtener usuario por ID:', error);
        
        // En caso de error, devolver un usuario con información mínima
        return of({
          id: userId,
          emailUsuario: '',
          username: 'Usuario no disponible',
          nombreUsuario: 'Usuario no disponible'
        } as Usuario);
      })
    );
  }
  
  /**
   * Busca usuarios por nombre de usuario parcial
   * @param username texto parcial para buscar usuarios
   * @returns Observable con la lista de usuarios que coinciden
   */
  // Cache de búsquedas recientes para optimizar rendimiento
  private cacheResultados: { [key: string]: Usuario[] } = {};
  
  buscarUsuariosPorUsername(username: string): Observable<Usuario[]> {
    // Usamos cache para términos de búsqueda recientes
    const cacheKey = username.toLowerCase();
    if (this.cacheResultados[cacheKey]) {
      console.log('Usando resultados en caché para:', username);
      return of(this.cacheResultados[cacheKey]);
    }
    
    const url = `${this.apiUrl}/buscar`;
    
    return this.http.get<Usuario[]>(url, { 
      params: { username } 
    }).pipe(
      catchError((error: HttpErrorResponse) => {
        console.error('Error en búsqueda de usuarios:', error.status);
        return of([]);
      }),
      // Almacenar resultados en cache
      tap(usuarios => {
        if (Array.isArray(usuarios)) {
          this.cacheResultados[cacheKey] = usuarios;
          
          // Limitar el tamaño de la cache (mantener solo últimos 10 términos)
          const cacheKeys = Object.keys(this.cacheResultados);
          if (cacheKeys.length > 10) {
            delete this.cacheResultados[cacheKeys[0]];
          }
        }
      })
    );
  }
  
  /**
   * Obtiene datos de varios usuarios por sus IDs
   * @param userIds Lista de IDs de usuarios a buscar
   * @returns Observable con array de usuarios en el mismo orden que los IDs
   */
  obtenerUsuariosPorIds(userIds: string[]): Observable<Usuario[]> {
    console.log('Obteniendo múltiples usuarios por IDs:', userIds);
    
    if (!userIds || userIds.length === 0) {
      return of([]);
    }
    
    // Crear un observable por cada ID de usuario
    const observables = userIds.map(userId => this.obtenerUsuarioPorId(userId));
    
    // Combinar todos los observables y emitir cuando todos completen
    return forkJoin(observables);
  }
}