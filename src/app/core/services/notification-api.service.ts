import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { NotificacionDto } from '../models/notification.models';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class NotificationApiService {
  private baseUrl = `${environment.apiUrl}/api/notificacion`;

  constructor(private http: HttpClient, private auth: AuthService) {}

  private authHeaders(): HttpHeaders {
    const token = this.auth.getToken();
    let headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    if (token) headers = headers.set('Authorization', `Bearer ${token}`);
    return headers;
  }

  getUnread(): Observable<NotificacionDto[]> {
    return this.http.get<NotificacionDto[]>(`${this.baseUrl}/unread`, { headers: this.authHeaders() });
  }

  getRecent(limit = 6): Observable<NotificacionDto[]> {
    return this.http.get<NotificacionDto[]>(`${this.baseUrl}/recent`, {
      headers: this.authHeaders(),
      params: { limit: String(limit) }
    });
  }

  markRead(ids: string[]): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/mark-read`, { ids }, { headers: this.authHeaders() });
  }

  checkProximidadNow(): Observable<{ generated: number }> {
    return this.http.get<{ generated: number }>(`${this.baseUrl}/check-proximidad`, { headers: this.authHeaders() });
  }
}
