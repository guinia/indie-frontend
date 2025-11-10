import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';

export type EstadoColaboracion =
  | 'BORRADOR'
  | 'PENDIENTE'
  | 'ACEPTADA'
  | 'RECHAZADA'
  | 'CANCELADA';

export interface ColaboracionApiModel {
  id: string;
  estado: EstadoColaboracion;
  idEvento: any;
  idUsuario: any;
  fechaAltaColaboracion?: string;
  fechaBajaColaboracion?: string;
  [key: string]: any;
}

@Injectable({ providedIn: 'root' })
export class ColaboracionApiService {
  private readonly baseUrl = `${environment.apiUrl}/api/colaboracion`;

  constructor(private http: HttpClient) {}

  buscarPorUsuarioEventoEstado(
    usuarioId: string,
    eventoId: string,
    estado: EstadoColaboracion
  ): Observable<ColaboracionApiModel> {
    const params = new HttpParams()
      .set('usuarioId', usuarioId)
      .set('eventoId', eventoId)
      .set('estado', estado);

    return this.http.get<ColaboracionApiModel>(`${this.baseUrl}/buscar`, { params }).pipe(
      catchError(err => {
        if (err?.status === 404) {
          return throwError(() => new Error('COLABORACION_NO_ENCONTRADA'));
        }
        return throwError(() => err);
      })
    );
  }

  actualizarEstado(
    colaboracion: ColaboracionApiModel,
    nuevoEstado: EstadoColaboracion
  ): Observable<ColaboracionApiModel> {
    const payload: ColaboracionApiModel = {
      ...colaboracion,
      estado: nuevoEstado
    };
    return this.http.put<ColaboracionApiModel>(`${this.baseUrl}/${colaboracion.id}`, payload);
  }

  renunciar(eventoId: string): Observable<ColaboracionApiModel> {
    const params = new HttpParams().set('eventoId', eventoId);
    return this.http.post<ColaboracionApiModel>(`${this.baseUrl}/renunciar`, null, { params });
  }
}
