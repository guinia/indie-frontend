import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

export interface NotificationPreferenceItem {
  tipo: string;
  enabled: boolean;
  // Opcional: preferencia del usuario para recibir por email (si el admin lo permite)
  email?: boolean;
}

export interface NotificationPreferencesResponse {
  items: NotificationPreferenceItem[];
}

@Injectable({ providedIn: 'root' })
export class NotificationPreferencesApiService {
  private baseUrl = `${environment.apiUrl}/api/notificacion/preferencias`;
  constructor(private http: HttpClient, private auth: AuthService) {}

  private authHeaders(): HttpHeaders {
    const token = this.auth.getToken();
    let headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    if (token) headers = headers.set('Authorization', `Bearer ${token}`);
    return headers;
  }

  getMine(): Observable<NotificationPreferencesResponse> {
    return this.http.get<NotificationPreferencesResponse>(`${this.baseUrl}/mias`, { headers: this.authHeaders() });
  }

  updateMine(items: NotificationPreferenceItem[]): Observable<NotificationPreferencesResponse> {
    // Enviamos los campos extra (por ejemplo, email) si existen; el backend puede ignorarlos si no los soporta
    return this.http.put<NotificationPreferencesResponse>(`${this.baseUrl}/mias`, { items }, { headers: this.authHeaders() });
  }
}

