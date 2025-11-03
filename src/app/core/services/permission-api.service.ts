import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class PermissionApiService {
  private baseUrl = `${environment.apiUrl}/api/usuario`;
  constructor(private http: HttpClient, private auth: AuthService) {}

  private authHeaders(): HttpHeaders {
    const token = this.auth.getToken();
    let headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    if (token) headers = headers.set('Authorization', `Bearer ${token}`);
    return headers;
  }

  myPermissions(): Observable<{ permisos: string[] }> {
    return this.http.get<{ permisos: string[] }>(`${this.baseUrl}/me/permisos`, { headers: this.authHeaders() });
  }

  permissionsOf(userId: string): Observable<{ permisos: string[] }> {
    return this.http.get<{ permisos: string[] }>(`${this.baseUrl}/${userId}/permisos`, { headers: this.authHeaders() });
  }
}

