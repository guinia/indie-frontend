import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Ubicacion } from '../core/models/ubicacion.model';

@Injectable({ providedIn: 'root' })
export class UbicacionesService {
  private baseUrl = `${environment.apiUrl}/api/ubicaciones`;

  constructor(private http: HttpClient) {}

  listarMias(): Observable<Ubicacion[]> {
    return this.http.get<Ubicacion[]>(`${this.baseUrl}`);
    // El backend resuelve el usuario por el token
  }

  listarDeUsuario(userId: string): Observable<Ubicacion[]> {
    return this.http.get<Ubicacion[]>(`${this.baseUrl}/por-usuario/${userId}`);
  }

  crear(input: Partial<Ubicacion>): Observable<Ubicacion> {
    return this.http.post<Ubicacion>(`${this.baseUrl}`, input);
  }

  actualizar(id: string, input: Partial<Ubicacion>): Observable<Ubicacion> {
    return this.http.put<Ubicacion>(`${this.baseUrl}/${id}`, input);
  }

  eliminar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
