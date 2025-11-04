import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

export interface NotificationPreferenceItem {
  tipo: string;
  enabled: boolean;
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
    return this.http.put<NotificationPreferencesResponse>(`${this.baseUrl}/mias`, { items }, { headers: this.authHeaders() });
  }
}

