import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';

export interface SerieTemporal {
  fecha: string;
  label: string;
  valor: number;
}

export interface TopEvento {
  eventoId: string;
  titulo: string;
  descripcion: string;
  interesados: number;
  fechaEvento: string;
  ubicacion: string;
}

export interface TopUsuario {
  usuarioId: string;
  nombre: string;
  username: string;
  seguidores: number;
}

export interface AdminDashboardReport {
  fechaInicio: string;
  fechaFin: string;
  usuariosCreadosSerie: SerieTemporal[];
  totalIniciosSesion: number;
  eventosTop: TopEvento[];
  usuariosTop: TopUsuario[];
  comentariosSerie: SerieTemporal[];
  eventosPublicadosSerie: SerieTemporal[];
}

@Injectable({
  providedIn: 'root'
})
export class AdminReportesService {
  private readonly baseUrl = 'http://localhost:8080/api/admin/reportes';
  private readonly usarMock = false;

  constructor(private readonly http: HttpClient) {}

  obtenerReporteGeneral(fechaInicio: string, fechaFin: string): Observable<AdminDashboardReport> {
    const params = new HttpParams()
      .set('fechaInicio', fechaInicio)
      .set('fechaFin', fechaFin);

    if (!this.usarMock) {
      return this.http
        .get<AdminDashboardReport>(`${this.baseUrl}/dashboard`, { params })
        .pipe(catchError((error) => throwError(() => new Error(this.mapearError(error)))));
    }

    const construirFecha = (offsetDias: number): string => {
      const base = new Date(fechaInicio);
      if (Number.isNaN(base.getTime())) {
        return fechaInicio;
      }
      const copia = new Date(base);
      copia.setDate(copia.getDate() + offsetDias);
      return copia.toISOString().split('T')[0];
    };

    const mock: AdminDashboardReport = {
      fechaInicio,
      fechaFin,
      usuariosCreadosSerie: [
        { fecha: construirFecha(0), label: 'Semana 1', valor: 12 },
        { fecha: construirFecha(7), label: 'Semana 2', valor: 18 },
        { fecha: construirFecha(14), label: 'Semana 3', valor: 16 },
        { fecha: construirFecha(21), label: 'Semana 4', valor: 24 },
        { fecha: construirFecha(28), label: 'Semana 5', valor: 20 }
      ],
      totalIniciosSesion: 3250,
      eventosTop: [
        {
          eventoId: 'EVT-100',
          titulo: 'Indie Sunset',
          descripcion: 'Festival acustico al atardecer.',
          interesados: 240,
          fechaEvento: '2025-03-18',
          ubicacion: 'Mar del Plata, AR'
        },
        {
          eventoId: 'EVT-101',
          titulo: 'Electro Night',
          descripcion: 'Fiesta electronica con DJs invitados.',
          interesados: 210,
          fechaEvento: '2025-03-09',
          ubicacion: 'Buenos Aires, AR'
        },
        {
          eventoId: 'EVT-102',
          titulo: 'Rock del Rio',
          descripcion: 'Recital de bandas emergentes.',
          interesados: 192,
          fechaEvento: '2025-03-23',
          ubicacion: 'Cordoba, AR'
        },
        {
          eventoId: 'EVT-103',
          titulo: 'Soul Sessions',
          descripcion: 'Encuentro intimista con artistas soul.',
          interesados: 175,
          fechaEvento: '2025-03-30',
          ubicacion: 'Rosario, AR'
        },
        {
          eventoId: 'EVT-104',
          titulo: 'Indie al Mediodia',
          descripcion: 'Ciclo de artistas independientes al aire libre.',
          interesados: 168,
          fechaEvento: '2025-04-05',
          ubicacion: 'La Plata, AR'
        }
      ],
      usuariosTop: [
        { usuarioId: 'USR-300', nombre: 'Luna Rivera', username: 'luna_rivera', seguidores: 9850 },
        { usuarioId: 'USR-301', nombre: 'Marco Duarte', username: 'marco_dj', seguidores: 9120 },
        { usuarioId: 'USR-302', nombre: 'Sophie Klein', username: 'sophie.voz', seguidores: 8705 },
        { usuarioId: 'USR-303', nombre: 'Estacion Indie', username: 'estacion_indie', seguidores: 8540 },
        { usuarioId: 'USR-304', nombre: 'Club Aurora', username: 'clubaurora', seguidores: 8420 }
      ],
      comentariosSerie: [
        { fecha: construirFecha(0), label: 'Semana 1', valor: 120 },
        { fecha: construirFecha(7), label: 'Semana 2', valor: 148 },
        { fecha: construirFecha(14), label: 'Semana 3', valor: 132 },
        { fecha: construirFecha(21), label: 'Semana 4', valor: 165 },
        { fecha: construirFecha(28), label: 'Semana 5', valor: 158 }
      ],
      eventosPublicadosSerie: [
        { fecha: construirFecha(0), label: 'Semana 1', valor: 18 },
        { fecha: construirFecha(7), label: 'Semana 2', valor: 21 },
        { fecha: construirFecha(14), label: 'Semana 3', valor: 19 },
        { fecha: construirFecha(21), label: 'Semana 4', valor: 24 },
        { fecha: construirFecha(28), label: 'Semana 5', valor: 22 }
      ]
    };

    return of(mock);
  }

  private mapearError(error: any): string {
    if (error?.status === 0) {
      return 'No se pudo contactar al servidor.';
    }

    if (error?.status === 401) {
      return 'No autorizado para ver los reportes.';
    }

    if (error?.status === 403) {
      return 'No tienes permisos para consultar estos datos.';
    }

    return 'Ocurrio un error al obtener el reporte.';
  }
}
