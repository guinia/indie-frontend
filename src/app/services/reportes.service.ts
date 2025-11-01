import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, catchError, throwError } from 'rxjs';
import { ReporteUsuarioDTO, SolicitudReporteDTO, VisualizacionPerfilRequest, FormatoExportacion } from '../core/models/reportes.model';

@Injectable({
  providedIn: 'root'
})
export class ReportesService {
  private baseUrl = 'http://localhost:8080/api/reportes';

  constructor(private http: HttpClient) {}

  /**
   * Obtiene los headers con el token de autorización
   */
  private getAuthHeaders(): HttpHeaders {
    const token = localStorage.getItem('authToken');
    return new HttpHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    });
  }

  /**
   * Obtiene los headers para descargas de archivos
   */
  private getDownloadHeaders(): HttpHeaders {
    const token = localStorage.getItem('authToken');
    return new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
  }

  /**
   * Genera un reporte completo de usuario con fechas específicas
   */
  generarReporteUsuario(usuarioId: string, solicitud: SolicitudReporteDTO): Observable<ReporteUsuarioDTO> {
    const headers = this.getAuthHeaders();
    
    // Asegurar que el límite de eventos populares esté definido
    const solicitudCompleta = {
      ...solicitud,
      limitEventosPopulares: solicitud.limitEventosPopulares || 5,
      ordenarPor: solicitud.ordenarPor || 'cantidadInteresados',
      direccionOrden: solicitud.direccionOrden || 'DESC',
      ordenSecundario: solicitud.ordenSecundario || 'fechaEvento',
      direccionOrdenSecundario: solicitud.direccionOrdenSecundario || 'DESC'
    };
    
    return this.http.post<ReporteUsuarioDTO>(
      `${this.baseUrl}/usuario/${usuarioId}`,
      solicitudCompleta,
      { headers }
    ).pipe(
      catchError(this.handleError)
    );
  }

  /**
   * Genera un reporte simple con parámetros de consulta
   */
  generarReporteSimple(
    usuarioId: string, 
    fechaInicio: string, 
    fechaFin: string, 
    incluirGraficos: boolean = true,
    limitEventosPopulares: number = 5
  ): Observable<ReporteUsuarioDTO> {
    const headers = this.getAuthHeaders();
    
    let params = new HttpParams()
      .set('fechaInicio', fechaInicio)
      .set('fechaFin', fechaFin)
      .set('incluirGraficos', incluirGraficos.toString())
      .set('limitEventosPopulares', limitEventosPopulares.toString())
      .set('ordenarPor', 'cantidadInteresados')
      .set('direccionOrden', 'DESC')
      .set('ordenSecundario', 'fechaEvento')
      .set('direccionOrdenSecundario', 'DESC');

    return this.http.get<ReporteUsuarioDTO>(
      `${this.baseUrl}/usuario/${usuarioId}`,
      { headers, params }
    ).pipe(
      catchError(this.handleError)
    );
  }

  /**
   * Genera un reporte del último mes
   */
  generarReporteUltimoMes(usuarioId: string, limitEventosPopulares: number = 5): Observable<ReporteUsuarioDTO> {
    const headers = this.getAuthHeaders();
    
    let params = new HttpParams()
      .set('limitEventosPopulares', limitEventosPopulares.toString())
      .set('ordenarPor', 'cantidadInteresados')
      .set('direccionOrden', 'DESC')
      .set('ordenSecundario', 'fechaEvento')
      .set('direccionOrdenSecundario', 'DESC');
    
    return this.http.get<ReporteUsuarioDTO>(
      `${this.baseUrl}/usuario/${usuarioId}/ultimo-mes`,
      { headers, params }
    ).pipe(
      catchError(this.handleError)
    );
  }

  /**
   * Genera un reporte de los últimos 7 días
   */
  generarReporteUltimos7Dias(usuarioId: string, limitEventosPopulares: number = 5): Observable<ReporteUsuarioDTO> {
    const headers = this.getAuthHeaders();
    
    let params = new HttpParams()
      .set('limitEventosPopulares', limitEventosPopulares.toString())
      .set('ordenarPor', 'cantidadInteresados')
      .set('direccionOrden', 'DESC')
      .set('ordenSecundario', 'fechaEvento')
      .set('direccionOrdenSecundario', 'DESC');
    
    return this.http.get<ReporteUsuarioDTO>(
      `${this.baseUrl}/usuario/${usuarioId}/ultimos-7-dias`,
      { headers, params }
    ).pipe(
      catchError(this.handleError)
    );
  }

  /**
   * Registra una visualización de perfil
   */
  registrarVisualizacionPerfil(usuarioVisitadoId: string): Observable<void> {
    const headers = this.getAuthHeaders();
    
    return this.http.post<void>(
      `${this.baseUrl}/visualizacion-perfil/${usuarioVisitadoId}`,
      {},
      { headers }
    ).pipe(
      catchError(this.handleError)
    );
  }

  // ==================== MÉTODOS DE EXPORTACIÓN ====================

  /**
   * Exporta el reporte a formato Excel
   */
  private exportarExcel(
    usuarioId: string, 
    fechaInicio?: string, 
    fechaFin?: string
  ): Observable<Blob> {
    const headers = this.getDownloadHeaders();
    
    let params = new HttpParams();
    if (fechaInicio) params = params.set('fechaInicio', fechaInicio);
    if (fechaFin) params = params.set('fechaFin', fechaFin);

    return this.http.get(
      `${this.baseUrl}/usuario/${usuarioId}/exportar/excel`,
      { 
        headers, 
        params, 
        responseType: 'blob' 
      }
    ).pipe(
      catchError(this.handleError)
    );
  }

  /**
   * Exporta el reporte a formato PDF
   */
  private exportarPDF(
    usuarioId: string, 
    fechaInicio?: string, 
    fechaFin?: string
  ): Observable<Blob> {
    const headers = this.getDownloadHeaders();
    
    let params = new HttpParams();
    if (fechaInicio) params = params.set('fechaInicio', fechaInicio);
    if (fechaFin) params = params.set('fechaFin', fechaFin);

    return this.http.get(
      `${this.baseUrl}/usuario/${usuarioId}/exportar/pdf`,
      { 
        headers, 
        params, 
        responseType: 'blob' 
      }
    ).pipe(
      catchError(this.handleError)
    );
  }

  /**
   * Método genérico para exportar en cualquier formato
   */
  exportarReporte(
    usuarioId: string,
    formato: FormatoExportacion,
    fechaInicio?: string,
    fechaFin?: string
  ): Observable<Blob> {
    switch (formato) {
      case 'excel':
        return this.exportarExcel(usuarioId, fechaInicio, fechaFin);
      case 'pdf':
        return this.exportarPDF(usuarioId, fechaInicio, fechaFin);
      default:
        return throwError(() => new Error('Formato de exportación no válido'));
    }
  }

  /**
   * Descarga un archivo desde un Blob
   */
  descargarArchivo(blob: Blob, nombreArchivo: string): void {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nombreArchivo;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  }

  /**
   * Genera nombre de archivo basado en formato y fechas
   */
  generarNombreArchivo(
    formato: FormatoExportacion,
    usuarioId: string,
    fechaInicio?: string,
    fechaFin?: string
  ): string {
    const extension = this.getExtensionPorFormato(formato);
    const fechaActual = new Date().toISOString().split('T')[0];
    
    let nombre = `reporte_${usuarioId}`;
    
    if (fechaInicio && fechaFin) {
      nombre += `_${fechaInicio}_${fechaFin}`;
    } else {
      nombre += `_${fechaActual}`;
    }
    
    return `${nombre}.${extension}`;
  }

  /**
   * Obtiene la extensión del archivo según el formato
   */
  private getExtensionPorFormato(formato: FormatoExportacion): string {
    switch (formato) {
      case 'excel': return 'xlsx';
      case 'pdf': return 'pdf';
      default: return 'txt';
    }
  }

  /**
   * Obtiene el tipo MIME según el formato
   */
  private getMimeTypePorFormato(formato: FormatoExportacion): string {
    switch (formato) {
      case 'excel': return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      case 'pdf': return 'application/pdf';
      default: return 'application/octet-stream';
    }
  }

  /**
   * Manejo de errores HTTP
   */
  private handleError(error: any): Observable<never> {
    console.error('Error en ReportesService:', error);
    
    let errorMessage = 'Ha ocurrido un error inesperado';
    
    if (error.error?.message) {
      errorMessage = error.error.message;
    } else if (error.status === 401) {
      errorMessage = 'No autorizado. Por favor, inicia sesión nuevamente.';
    } else if (error.status === 403) {
      errorMessage = 'No tienes permisos para acceder a estos reportes.';
    } else if (error.status === 404) {
      errorMessage = 'Usuario no encontrado.';
    } else if (error.status === 0) {
      errorMessage = 'No se puede conectar con el servidor.';
    }
    
    return throwError(() => new Error(errorMessage));
  }
}