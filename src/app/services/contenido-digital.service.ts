import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface ArchivoMeta {
  id: string;
  nombreArchivo: string;
  tipoArchivo: string;
  urlArchivo: string;
  idObjeto: string;
  titulo?: string;
  descripcion?: string;
  orden?: number;
}

@Injectable({ providedIn: 'root' })
export class ContenidoDigitalService {
  private baseUrl = `${environment.apiUrl}/api/archivo`;

  constructor(private http: HttpClient) {}

  listarPorUsuario(userId: string): Observable<ArchivoMeta[]> {
    return this.http.get<ArchivoMeta[]>(`${this.baseUrl}/por-usuario/${userId}`);
  }

  listarMios(): Observable<ArchivoMeta[]> {
    return this.http.get<ArchivoMeta[]>(`${this.baseUrl}/mis-contenidos`);
  }

  subir(file: File): Observable<ArchivoMeta> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<ArchivoMeta>(`${this.baseUrl}/mis-contenidos`, form);
  }

  eliminarMio(archivoId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/mis-contenidos/${archivoId}`);
  }

  actualizarMeta(archivoId: string, meta: { titulo?: string; descripcion?: string }) {
    return this.http.put<ArchivoMeta>(`${this.baseUrl}/mis-contenidos/${archivoId}/meta`, meta);
  }

  reordenar(ids: string[]) {
    return this.http.put(`${this.baseUrl}/mis-contenidos/reordenar`, { orden: ids });
  }

  getBytesUrl(archivoId: string): string {
    return `${this.baseUrl}/${archivoId}/bytes`;
  }

  getBytesBlob(archivoId: string) {
    return this.http.get(this.getBytesUrl(archivoId), { responseType: 'blob' });
  }
}
