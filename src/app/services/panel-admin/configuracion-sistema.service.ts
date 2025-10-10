import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ConfiguracionItemDTO {
  nombre: string;
  activo: boolean;
  valor?: number | string | null;
}

export interface ConfiguracionesDTO {
  items: ConfiguracionItemDTO[];
}

export interface PermisoAsignacionDTO {
  nombre: string;
  activo: boolean;
}

export interface PermisoUsuarioDTO {
  tipoUsuario: string;
  permisos: PermisoAsignacionDTO[];
}

export interface PermisosDTO {
  usuarios: PermisoUsuarioDTO[];
}

export interface ConfiguracionSistemaPayload {
  configuraciones: ConfiguracionesDTO;
  permisos: PermisosDTO;
}

@Injectable({ providedIn: 'root' })
export class ConfiguracionSistemaService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/api/admin/configuracion`;

  guardarConfiguraciones(payload: ConfiguracionSistemaPayload): Observable<unknown> {
    return this.http.put(this.baseUrl, payload);
  }

  obtenerConfiguraciones(): Observable<ConfiguracionSistemaPayload> {
    return this.http.get<ConfiguracionSistemaPayload>(this.baseUrl);
  }
}
