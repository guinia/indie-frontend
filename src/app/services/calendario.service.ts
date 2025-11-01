import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { 
  Calendario, 
  BloquearFechasDTO, 
  FechaBloqueadaResponseDTO, 
  ActualizarFechaBloqueadaDTO 
} from '../core/models/calendario.model';

@Injectable({
  providedIn: 'root'
})
export class CalendarioService {
  private apiUrl = 'http://localhost:8080/api/calendario';

  constructor(private http: HttpClient) {
  }

  // ==================== CALENDARIO ====================
  
  /**
   * Obtener calendario por username
   */
  obtenerCalendarioPorUsername(username: string): Observable<Calendario> {
    return this.http.get<Calendario>(`${this.apiUrl}/usuario/${username}`);
  }

  /**
   * Obtener calendario por ID de usuario (usando endpoint DTO para evitar referencias circulares)
   */
  obtenerCalendarioPorUsuarioId(usuarioId: string | null): Observable<Calendario> {
    if (!usuarioId) {
      throw new Error('ID de usuario es requerido');
    }
    
    const url = `${this.apiUrl}/dto/usuario/id/${usuarioId}`;
    console.log('Obteniendo calendario DTO para usuario ID:', usuarioId);
    
    return this.http.get<Calendario>(url).pipe(
      catchError(error => {
        console.error('Error al obtener calendario DTO:', error);
        throw error;
      })
    );
  }

  /**
   * Obtener calendario por ID del calendario directamente (usando endpoint DTO)
   */
  obtenerCalendarioPorCalendarioId(calendarioId: string | null): Observable<Calendario> {
    if (!calendarioId) {
      throw new Error('ID del calendario es requerido');
    }
    
    const url = `${this.apiUrl}/dto/${calendarioId}`;
    console.log('Obteniendo calendario DTO para calendario ID:', calendarioId);
    
    return this.http.get<Calendario>(url).pipe(
      catchError(error => {
        console.error('Error al obtener calendario DTO por ID:', error);
        throw error;
      })
    );
  }

  /**
   * Obtener calendario DTO por username (sin referencias circulares)
   */
  obtenerCalendarioDTOPorUsername(username: string): Observable<Calendario> {
    const url = `${this.apiUrl}/dto/usuario/${username}`;
    return this.http.get<Calendario>(url).pipe(
      catchError(error => {
        console.error('Error al obtener calendario DTO por username:', error);
        throw error;
      })
    );
  }

  // ==================== FECHAS BLOQUEADAS ====================

  /**
   * Obtener todas las fechas bloqueadas por calendario ID
   */
  obtenerFechasBloqueadas(calendarioId: string): Observable<FechaBloqueadaResponseDTO[]> {
    const url = `${this.apiUrl}/calendario/${calendarioId}`;
    
    return this.http.get<FechaBloqueadaResponseDTO[]>(url).pipe(
      catchError(error => {
        console.error('Error al obtener fechas bloqueadas:', error);
        throw error;
      })
    );
  }

  /**
   * Bloquear un rango de fechas
   */
  bloquearFechas(dto: BloquearFechasDTO): Observable<FechaBloqueadaResponseDTO> {
    const url = `${this.apiUrl}/fechas-bloqueadas`;
    
    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };
    
    return this.http.post<FechaBloqueadaResponseDTO>(url, dto, { 
      headers,
      observe: 'response' 
    }).pipe(
      map(response => {
        if (response.body) {
          return response.body;
        } else {
          return {
            id: `temp-${Date.now()}`,
            calendarioId: dto.calendarioId,
            fechaInicio: dto.fechaInicio,
            fechaFin: dto.fechaFin,
            motivo: dto.motivo
          } as FechaBloqueadaResponseDTO;
        }
      }),
      catchError(error => {
        console.error('Error detallado en bloquearFechas:', error);
        
        if (error.status === 200) {
          return of({
            id: `success-${Date.now()}`,
            calendarioId: dto.calendarioId,
            fechaInicio: dto.fechaInicio,
            fechaFin: dto.fechaFin,
            motivo: dto.motivo
          } as FechaBloqueadaResponseDTO);
        }
        
        throw error;
      })
    );
  }

  /**
   * Bloquear un rango de fechas (versión alternativa para manejar respuestas de texto)
   */
  bloquearFechasAlternative(dto: BloquearFechasDTO): Observable<FechaBloqueadaResponseDTO> {
    const url = `${this.apiUrl}/fechas-bloqueadas`;
    
    const headers = {
      'Content-Type': 'application/json'
    };
    
    return this.http.post(url, dto, { 
      headers,
      responseType: 'text' as const 
    }).pipe(
      map((response: string) => {
        try {
          const jsonResponse = JSON.parse(response);
          return jsonResponse as FechaBloqueadaResponseDTO;
        } catch (parseError) {
          return {
            id: `text-response-${Date.now()}`,
            calendarioId: dto.calendarioId,
            fechaInicio: dto.fechaInicio,
            fechaFin: dto.fechaFin,
            motivo: dto.motivo,
            fechaCreacion: new Date().toISOString(),
            fechaModificacion: new Date().toISOString(),
            activo: true
          } as FechaBloqueadaResponseDTO;
        }
      }),
      catchError((error: any) => {
        console.error('Error en método alternativo:', error);
        throw error;
      })
    );
  }
  obtenerFechasBloqueadasPorUsername(username: string): Observable<FechaBloqueadaResponseDTO[]> {
    return this.http.get<FechaBloqueadaResponseDTO[]>(`${this.apiUrl}/usuario/${username}/fechas-bloqueadas`);
  }

  /**
   * Obtener fechas bloqueadas en un rango específico
   */
  obtenerFechasBloqueadasEnRango(
    calendarioId: string, 
    fechaInicio: string, 
    fechaFin: string
  ): Observable<FechaBloqueadaResponseDTO[]> {
    const params = new HttpParams()
      .set('fechaInicio', fechaInicio)
      .set('fechaFin', fechaFin);
    
    return this.http.get<FechaBloqueadaResponseDTO[]>(
      `${this.apiUrl}/calendario/${calendarioId}/rango`, 
      { params }
    );
  }

  /**
   * Obtener fechas bloqueadas en rango por username
   */
  obtenerFechasBloqueadasEnRangoPorUsername(
    username: string, 
    fechaInicio: string, 
    fechaFin: string
  ): Observable<FechaBloqueadaResponseDTO[]> {
    const params = new HttpParams()
      .set('fechaInicio', fechaInicio)
      .set('fechaFin', fechaFin);
    
    return this.http.get<FechaBloqueadaResponseDTO[]>(
      `${this.apiUrl}/usuario/${username}/fechas-bloqueadas/rango`, 
      { params }
    );
  }

  /**
   * Verificar si una fecha está bloqueada
   */
  verificarFechaBloqueada(
    calendarioId: string, 
    fecha: string, 
    hora?: string
  ): Observable<boolean> {
    let params = new HttpParams().set('fecha', fecha);
    if (hora) {
      params = params.set('hora', hora);
    }
    
    return this.http.get<boolean>(
      `${this.apiUrl}/calendario/${calendarioId}/verificar`, 
      { params }
    );
  }

  /**
   * Verificar si una fecha está bloqueada por username
   */
  verificarFechaBloqueadaPorUsername(
    username: string, 
    fecha: string, 
    hora?: string
  ): Observable<boolean> {
    let params = new HttpParams().set('fecha', fecha);
    if (hora) {
      params = params.set('hora', hora);
    }
    
    return this.http.get<boolean>(
      `${this.apiUrl}/usuario/${username}/fechas-bloqueadas/verificar`, 
      { params }
    );
  }

  /**
   * Obtener una fecha bloqueada por ID
   */
  obtenerFechaBloqueadaPorId(id: string): Observable<FechaBloqueadaResponseDTO> {
    return this.http.get<FechaBloqueadaResponseDTO>(`${this.apiUrl}/${id}`);
  }

  /**
   * Actualizar una fecha bloqueada
   */
  actualizarFechaBloqueada(
    id: string, 
    dto: ActualizarFechaBloqueadaDTO
  ): Observable<FechaBloqueadaResponseDTO> {
    return this.http.put<FechaBloqueadaResponseDTO>(`${this.apiUrl}/${id}`, dto);
  }

  /**
   * Eliminar (desactivar) una fecha bloqueada
   */
  eliminarFechaBloqueada(id: string): Observable<void> {
    // Try different endpoint patterns based on backend REST structure
    const url = `${this.apiUrl}/${id}`;  // Match pattern used in obtenerFechaBloqueadaPorId and actualizarFechaBloqueada
    console.log('Eliminando fecha bloqueada:', id);
    console.log('URL DELETE:', url);
    
    return this.http.delete<void>(url).pipe(
      catchError(error => {
        console.error('Error en DELETE fecha bloqueada:', error);
        console.error('Status:', error.status);
        console.error('Message:', error.message);
        console.error('URL:', error.url);
        
        // If this pattern fails, try alternative endpoint
        if (error.status === 404) {
          console.log('Trying alternative endpoint pattern...');
          const alternativeUrl = `${this.apiUrl}/fechas-bloqueadas/${id}`;
          console.log('Alternative URL DELETE:', alternativeUrl);
          
          return this.http.delete<void>(alternativeUrl).pipe(
            catchError(altError => {
              console.error('Alternative endpoint also failed:', altError);
              throw altError;
            })
          );
        }
        
        throw error;
      })
    );
  }

  /**
   * Buscar fechas bloqueadas por motivo
   */
  buscarPorMotivo(calendarioId: string, motivo: string): Observable<FechaBloqueadaResponseDTO[]> {
    const params = new HttpParams().set('motivo', motivo);
    return this.http.get<FechaBloqueadaResponseDTO[]>(
      `${this.apiUrl}/calendario/${calendarioId}/buscar`, 
      { params }
    );
  }

  /**
   * Buscar fechas bloqueadas por motivo por username
   */
  buscarPorMotivoPorUsername(username: string, motivo: string): Observable<FechaBloqueadaResponseDTO[]> {
    const params = new HttpParams().set('motivo', motivo);
    return this.http.get<FechaBloqueadaResponseDTO[]>(
      `${this.apiUrl}/usuario/${username}/fechas-bloqueadas/buscar`, 
      { params }
    );
  }

  /**
   * Obtener fechas bloqueadas futuras
   */
  obtenerFechasBloqueadasFuturas(calendarioId: string): Observable<FechaBloqueadaResponseDTO[]> {
    return this.http.get<FechaBloqueadaResponseDTO[]>(
      `${this.apiUrl}/calendario/${calendarioId}/futuras`
    );
  }

  /**
   * Obtener fechas bloqueadas futuras por username
   */
  obtenerFechasBloqueadasFuturasPorUsername(username: string): Observable<FechaBloqueadaResponseDTO[]> {
    return this.http.get<FechaBloqueadaResponseDTO[]>(
      `${this.apiUrl}/usuario/${username}/fechas-bloqueadas/futuras`
    );
  }
}