import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface OperacionBDResponse {
  message?: string;
  mensaje?: string;
  detail?: string;
  detalle?: string;
  estado?: string;
}

@Injectable({ providedIn: 'root' })
export class BackupRecuperacionService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/api/admin/operacionesbd`;

  crearBackup(nombreOperacion: string): Observable<OperacionBDResponse> {
    return this.http.post<OperacionBDResponse>(`${this.baseUrl}/crear_backup`, { nombreOperacion });
  }

  restaurarBackup(nombreOperacion: string): Observable<OperacionBDResponse> {
    return this.http.post<OperacionBDResponse>(`${this.baseUrl}/restaurar_backup`, { nombreOperacion });
  }
}

