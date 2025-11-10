import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AdminComentariosDTO } from '../../pages/panel-admin/comentarios/admin-comentarios.dto';

@Injectable({ providedIn: 'root' })
export class DenunciasService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/api/admin`;
  private readonly resourceUrl = `${this.baseUrl}/denuncias`;

  obtenerDenuncias(): Observable<AdminComentariosDTO> {
    return this.http.get<AdminComentariosDTO>(this.resourceUrl);
  }

  rechazarDenuncia(idComentario: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.resourceUrl}/rechazar`, null, {
      params: { idComentario }
    });
  }
}
