import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface EventoResponse {
  id: string;
  titulo: string;
  descripcion: string;
  fecha: string;
  hora: string;
  ubicacion: string;
  creador: {
    id: string;
    username: string;
    nombreCompleto?: string;
  };
  colaborador?: {
    id: string;
    username: string;
    nombreCompleto?: string;
  };
  interesados: number;
  estado: 'BORRADOR' | 'CREADO' | 'PUBLICADO' | 'FINALIZADO';
  imagenes?: string[];
}

@Injectable({ providedIn: 'root' })
export class EventoService {
  private readonly baseApiUrl = `${environment.apiUrl}/api/eventos`; // Cambia el puerto si tu backend usa otro

  constructor(private http: HttpClient) {}

  crearEvento(evento: any): Observable<any> {
    return this.http.post(`${this.baseApiUrl}/crear`, evento);
  }
  
  actualizarEvento(id: string, evento: any): Observable<any> {
    return this.http.put(`${this.baseApiUrl}/actualizar/${id}`, evento);
  }

  guardarBorrador(evento: any): Observable<any> {
    return this.http.post(`${this.baseApiUrl}/borrador`, evento);
  }

  getBorradoresPorUsuario(idUsuario: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseApiUrl}/borradores?usuario=${idUsuario}`);
  }

  getEventoPorId(idEvento: string): Observable<any> {
    return this.http.get<any>(`${this.baseApiUrl}/detalle/${idEvento}`);
  }
  
  /**
   * Obtiene todos los eventos creados por el usuario actual
   */
  getEventosPorUsuarioActual(): Observable<EventoResponse[]> {
    return this.http.get<EventoResponse[]>(`${this.baseApiUrl}/mis-eventos`);
  }
  
  /**
   * Obtiene todos los eventos futuros de un usuario (como creador y como colaborador aceptado)
   * @param idUsuario ID del usuario
   * @returns Observable con la lista de eventos futuros
   */
  getEventosFuturosPorUsuario(idUsuario: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseApiUrl}/usuario/${idUsuario}/futuros`);
  }
  
  /**
   * Obtiene todos los eventos filtrados por estado
   */
  getEventosPorEstado(estado: string): Observable<EventoResponse[]> {
    return this.http.get<EventoResponse[]>(`${this.baseApiUrl}/mis-eventos?estado=${estado}`);
  }
  
  /**
   * Obtiene todos los eventos publicados creados por un usuario específico
   * usando el nuevo endpoint
   */
  getEventosPublicadosPorUsuario(idUsuario: string): Observable<EventoResponse[]> {
    return this.http.get<EventoResponse[]>(`${this.baseApiUrl}/usuario/${idUsuario}`);
  }

  /**
   * Obtiene los eventos publicados donde el usuario participa como colaborador (estado ACEPTADA)
   */
  getEventosComoColaborador(idUsuario: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseApiUrl}/colaborador/${idUsuario}`);
  }

  // Obtiene eventos publicados y futuros, globales (sin filtrar por usuario)
  getPublicadosFuturos(limit: number = 15): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseApiUrl}/upcoming?limit=${limit}`);
  }
  
  // Obtiene eventos publicados con fechas futuras (a partir de hoy)
  getProximosEventos(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseApiUrl}/proximos`);
  }

  // Dar de baja lógica un evento
  darDeBajaEvento(eventoId: string, usuarioId: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.baseApiUrl}/baja/${eventoId}?usuario=${usuarioId}`, {});
  }

  // Dar de baja lógica un borrador
  darDeBajaBorrador(eventoId: string, usuarioId: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.baseApiUrl}/baja-borrador/${eventoId}?usuario=${usuarioId}`, {});
  }
}
