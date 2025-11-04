import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize, take } from 'rxjs/operators';

import {
  AdminDashboardReport,
  AdminReportesService,
  SerieTemporal,
  TopEvento,
  TopUsuario,
  FormatoExportacionAdmin
} from '../../../services/panel-admin/admin-reportes.service';
import { exportAdminDashboardToStyledExcel } from '../../../shared/utils/excel-export.util';
import {
  ConfiguracionItemDTO,
  ConfiguracionSistemaService
} from '../../../services/panel-admin/configuracion-sistema.service';

interface AdminReportVisibility {
  usuariosCreados: boolean;
  iniciosSesion: boolean;
  comentarios: boolean;
  eventosPublicados: boolean;
  topEventos: boolean;
  topUsuarios: boolean;
}

@Component({
  selector: 'admin-reportes-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './reportes.component.html',
  styleUrls: ['./reportes.component.css']
})
export class ReportesPage implements OnInit {
  fechaInicio = '';
  fechaFin = '';
  isLoading = false;
  error: string | null = null;
  reporte: AdminDashboardReport | null = null;
  reportConfigReady = false;
  reportVisibility: AdminReportVisibility = {
    usuariosCreados: true,
    iniciosSesion: true,
    comentarios: true,
    eventosPublicados: true,
    topEventos: true,
    topUsuarios: true
  };
  
  // Opciones de agrupación
  tipoAgrupacion: 'detallada' | 'meses' | 'anios' = 'detallada';
  
  // Datos procesados para diferentes agrupaciones
  datosOriginales: AdminDashboardReport | null = null;
  
  // Control de disponibilidad de vistas según rango de fechas
  vistaDetalladaDisponible = true;
  vistaMesesDisponible = true;

  // Estados de exportación
  isExporting = false;
  exportError: string | null = null;
  
  // Exportación
  formatoExportacion: FormatoExportacionAdmin = 'pdf';
  mostrarOpcionesExportacion = false;
  
  // Formatos de exportación disponibles
  formatosExportacion = [
    { valor: 'pdf' as FormatoExportacionAdmin, nombre: 'PDF', icono: 'bi-file-earmark-pdf', descripcion: 'Documento PDF' },
    { valor: 'csv' as FormatoExportacionAdmin, nombre: 'CSV', icono: 'bi-file-earmark-spreadsheet', descripcion: 'Archivo CSV' },
    { valor: 'excel' as FormatoExportacionAdmin, nombre: 'Excel', icono: 'bi-file-earmark-excel', descripcion: 'Hoja con estilos' }
  ];

  constructor(
    private readonly adminReportesService: AdminReportesService,
    private readonly configuracionSistemaService: ConfiguracionSistemaService
  ) {}

  ngOnInit(): void {
    this.definirFechasIniciales();
    this.cargarConfiguracionReportes();
  }

  onGenerar(): void {
    this.obtenerReporte();
  }

  /**
   * Cambia el tipo de agrupación
   */
  cambiarAgrupacion(tipo: 'detallada' | 'meses' | 'anios'): void {
    // Verificar si la vista solicitada está disponible
    if (tipo === 'detallada' && !this.vistaDetalladaDisponible) {
      return; // No permitir cambio a vista detallada si está deshabilitada
    }
    
    if (tipo === 'meses' && !this.vistaMesesDisponible) {
      return; // No permitir cambio a vista por meses si está deshabilitada
    }
    
    this.tipoAgrupacion = tipo;
    if (this.datosOriginales) {
      this.procesarDatosSegunAgrupacion();
    }
  }

  /**
   * Determina automáticamente el tipo de agrupación según el rango de fechas
   */
  private determinarAgrupacionAutomatica(): 'detallada' | 'meses' | 'anios' {
    if (!this.fechaInicio || !this.fechaFin) {
      return 'detallada';
    }

    const inicio = new Date(this.fechaInicio);
    const fin = new Date(this.fechaFin);
    const diferenciaDias = Math.abs((fin.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24));
    const diferenciaAnios = (fin.getFullYear() - inicio.getFullYear());

    // Actualizar disponibilidad de vistas
    this.actualizarDisponibilidadVistas(diferenciaDias, diferenciaAnios);

    // Si el rango contempla más de un año O más de 12 meses (365 días), agrupar por años
    if (diferenciaAnios > 1 || (diferenciaAnios === 1 && fin.getMonth() > inicio.getMonth()) || diferenciaDias > 365) {
      return 'anios';
    }

    // Si el rango incluye más de 30 días (más de un mes), agrupar por meses
    if (diferenciaDias > 30) {
      return 'meses';
    }

    return 'detallada';
  }

  /**
   * Actualiza la disponibilidad de las vistas según el rango de fechas
   */
  private actualizarDisponibilidadVistas(diferenciaDias: number, diferenciaAnios: number): void {
    // Vista detallada solo disponible si el rango es <= 30 días
    this.vistaDetalladaDisponible = diferenciaDias <= 30;
    
    // Vista por meses disponible si el rango es > 7 días Y <= 365 días (12 meses)
    this.vistaMesesDisponible = diferenciaDias > 7 && diferenciaDias <= 365;
  }

  /**
   * Procesa los datos según el tipo de agrupación seleccionado
   */
  private procesarDatosSegunAgrupacion(): void {
    if (!this.datosOriginales) return;

    switch (this.tipoAgrupacion) {
      case 'anios':
        this.reporte = {
          ...this.datosOriginales,
          usuariosCreadosSerie: this.agruparPorAnios(this.datosOriginales.usuariosCreadosSerie),
          comentariosSerie: this.agruparPorAnios(this.datosOriginales.comentariosSerie),
          eventosPublicadosSerie: this.agruparPorAnios(this.datosOriginales.eventosPublicadosSerie)
        };
        break;
      case 'meses':
        this.reporte = {
          ...this.datosOriginales,
          usuariosCreadosSerie: this.agruparPorMeses(this.datosOriginales.usuariosCreadosSerie),
          comentariosSerie: this.agruparPorMeses(this.datosOriginales.comentariosSerie),
          eventosPublicadosSerie: this.agruparPorMeses(this.datosOriginales.eventosPublicadosSerie)
        };
        break;
      default:
        this.reporte = { ...this.datosOriginales };
        break;
    }
  }

  /**
   * Agrupa una serie temporal por años
   */
  private agruparPorAnios(serie: SerieTemporal[]): SerieTemporal[] {
    const agrupados = new Map<string, number>();
    
    serie.forEach(item => {
      const fecha = new Date(item.fecha);
      if (!isNaN(fecha.getTime())) {
        const anio = fecha.getFullYear().toString();
        const valorActual = agrupados.get(anio) || 0;
        agrupados.set(anio, valorActual + item.valor);
      }
    });

    return Array.from(agrupados.entries())
      .map(([anio, valor]) => ({
        fecha: `${anio}-01-01`,
        label: anio,
        valor: valor
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  /**
   * Agrupa una serie temporal por meses
   */
  private agruparPorMeses(serie: SerieTemporal[]): SerieTemporal[] {
    const agrupados = new Map<string, number>();
    
    serie.forEach(item => {
      const fecha = new Date(item.fecha);
      if (!isNaN(fecha.getTime())) {
        const anio = fecha.getFullYear();
        const mes = fecha.getMonth();
        const claveYMes = `${anio}-${String(mes + 1).padStart(2, '0')}`;
        
        const valorActual = agrupados.get(claveYMes) || 0;
        agrupados.set(claveYMes, valorActual + item.valor);
      }
    });

    return Array.from(agrupados.entries())
      .map(([claveYMes, valor]) => {
        const [anio, mes] = claveYMes.split('-');
        const fecha = new Date(parseInt(anio), parseInt(mes) - 1);
        return {
          fecha: `${anio}-${mes}-01`,
          label: fecha.toLocaleDateString('es-ES', { month: 'short', year: 'numeric' }),
          valor: valor
        };
      })
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
  }

  getLinePoints(data: SerieTemporal[]): string {
    if (!data.length) {
      return '';
    }

    const max = this.getMaxValue(data);
    if (max === 0) {
      return data.map((_, index) => this.crearPunto(index, data.length, 0)).join(' ');
    }

    return data
      .map((dato, index) => {
        const porcentaje = (dato.valor / max) * 100;
        return this.crearPunto(index, data.length, porcentaje);
      })
      .join(' ');
  }

  getPointCoordinate(data: SerieTemporal[], index: number, axis: 'x' | 'y'): number {
    if (!data.length) {
      return 0;
    }

    if (axis === 'x') {
      return data.length > 1 ? (index / (data.length - 1)) * 100 : 50;
    }

    const max = this.getMaxValue(data);
    if (max === 0) {
      return 100;
    }

    return 100 - (data[index].valor / max) * 100;
  }

  getBarHeight(value: number, max: number): number {
    if (max === 0) {
      return 0;
    }

    return (value / max) * 100;
  }

  getMaxValue(data: SerieTemporal[]): number {
    return data.reduce((max, item) => Math.max(max, item.valor), 0);
  }

  getTotalSerie(data: SerieTemporal[]): number {
    return data.reduce((total, item) => total + item.valor, 0);
  }

  trackEvento(_: number, evento: TopEvento): string {
    return evento.eventoId;
  }

  trackUsuario(_: number, usuario: TopUsuario): string {
    return usuario.usuarioId;
  }

  trackTemporal(_: number, item: SerieTemporal): string {
    return item.label;
  }

  getAxisLabelTransform(index: number, total: number): string {
    if (total <= 1) {
      return 'translateX(-50%)';
    }

    if (index === 0) {
      return 'translateX(0)';
    }

    if (index === total - 1) {
      return 'translateX(-100%)';
    }

    return 'translateX(-50%)';
  }

  formatearFechaEvento(fechaIso: string): string {
    if (!fechaIso) {
      return '';
    }

    const fecha = new Date(fechaIso);
    if (Number.isNaN(fecha.getTime())) {
      return fechaIso;
    }

    const dia = String(fecha.getDate()).padStart(2, '0');
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const anio = fecha.getFullYear();

    return `${dia}/${mes}/${anio}`;
  }

  private obtenerReporte(): void {
    if (!this.fechaInicio || !this.fechaFin) {
      this.error = 'Selecciona un rango de fechas valido.';
      return;
    }

    this.isLoading = true;
    this.error = null;

    this.reporte = null;
    this.datosOriginales = null;

    // Determinar agrupación automática basada en el rango de fechas
    this.tipoAgrupacion = this.determinarAgrupacionAutomatica();

    this.adminReportesService
      .obtenerReporteGeneral(this.fechaInicio, this.fechaFin)
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe({
        next: (reporte) => {
          this.datosOriginales = reporte;
          this.procesarDatosSegunAgrupacion();
        },
        error: (error) => {
          this.error = error.message || 'No se pudo cargar el reporte.';
        }
      });
  }

  private definirFechasIniciales(): void {
    const hoy = new Date();
    const haceTreintaDias = new Date();
    haceTreintaDias.setDate(hoy.getDate() - 30);

    this.fechaFin = this.formatearFecha(hoy);
    this.fechaInicio = this.formatearFecha(haceTreintaDias);
  }

  private formatearFecha(fecha: Date): string {
    const year = fecha.getFullYear();
    const month = String(fecha.getMonth() + 1).padStart(2, '0');
    const day = String(fecha.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  shouldShowSummarySection(): boolean {
    return this.reportVisibility.usuariosCreados || this.reportVisibility.iniciosSesion;
  }

  shouldShowChartsSection(): boolean {
    return this.reportVisibility.comentarios || this.reportVisibility.eventosPublicados;
  }

  shouldShowListsSection(): boolean {
    return this.reportVisibility.topEventos || this.reportVisibility.topUsuarios;
  }

  private cargarConfiguracionReportes(): void {
    this.configuracionSistemaService
      .obtenerConfiguraciones()
      .pipe(take(1))
      .subscribe({
        next: (payload) => {
          const items = payload?.configuraciones?.items ?? [];
          this.aplicarConfiguracionReportes(items);
          this.reportConfigReady = true;
        },
        error: (error) => {
          console.error('Error cargando configuracion de reportes', error);
          this.reportConfigReady = true;
        }
      });
  }

  private aplicarConfiguracionReportes(items: ConfiguracionItemDTO[]): void {
    for (const item of items) {
      const parsed = this.parseReportConfigName(item.nombre);
      if (!parsed) {
        continue;
      }

      if (!this.esConfigAdministrador(parsed.categoria, parsed.nombre)) {
        continue;
      }

      const descriptor = `${parsed.categoria} ${parsed.nombre}`;
      if (this.coincideConPatron(descriptor, [['usuario', 'cread'], ['alta', 'usuario']])) {
        this.reportVisibility.usuariosCreados = !!item.activo;
        continue;
      }
      if (this.coincideConPatron(descriptor, [['inicio', 'sesion'], ['autentic']])) {
        this.reportVisibility.iniciosSesion = !!item.activo;
        continue;
      }
      if (this.coincideConPatron(descriptor, [['comentario']])) {
        this.reportVisibility.comentarios = !!item.activo;
        continue;
      }
      if (this.coincideConPatron(descriptor, [['evento', 'public'], ['evento', 'cread']])) {
        this.reportVisibility.eventosPublicados = !!item.activo;
        continue;
      }
      if (this.coincideConPatron(descriptor, [['top', 'evento'], ['evento', 'interes'], ['evento', 'popular'], ['ranking', 'evento'], ['evento', 'destacado']])) {
        this.reportVisibility.topEventos = !!item.activo;
        continue;
      }
      if (this.coincideConPatron(descriptor, [['top', 'usuario'], ['usuario', 'seguidor'], ['usuario', 'popular'], ['ranking', 'usuario'], ['usuario', 'relevante']])) {
        this.reportVisibility.topUsuarios = !!item.activo;
      }
    }
  }

  private parseReportConfigName(nombre?: string): { categoria: string; nombre: string } | null {
    if (!nombre) {
      return null;
    }
    if (!nombre.startsWith('Reportes - ')) {
      return null;
    }
    const remainder = nombre.substring('Reportes - '.length);
    const segments = remainder.split(' - ').map((segment) => segment.trim()).filter(Boolean);
    if (!segments.length) {
      return null;
    }
    const categoria = segments.shift() ?? '';
    const nombreConfiguracion = segments.join(' - ') || categoria;
    return { categoria, nombre: nombreConfiguracion };
  }

  private esConfigAdministrador(categoria: string, nombre: string): boolean {
    const normalized = this.normalizar(`${categoria} ${nombre ?? ''}`);
    return normalized.includes('admin');
  }

  private coincideConPatron(texto: string, patrones: string[][]): boolean {
    const normalized = this.normalizar(texto);
    return patrones.some((pattern) => pattern.every((token) => normalized.includes(token)));
  }

  private normalizar(texto: string): string {
    return texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  private crearPunto(index: number, length: number, valorPorcentaje: number): string {
    const x = length > 1 ? (index / (length - 1)) * 100 : 50;
    const y = 100 - valorPorcentaje;

    return `${x},${y}`;
  }

  // ==================== MÉTODOS DE EXPORTACIÓN ====================

  /**
   * Verifica si se puede exportar
   */
  get puedeExportar(): boolean {
    return !!(this.fechaInicio && this.fechaFin && this.reporte && !this.isLoading);
  }

  /**
   * Alterna la visibilidad de las opciones de exportación
   */
  toggleOpcionesExportacion(): void {
    this.mostrarOpcionesExportacion = !this.mostrarOpcionesExportacion;
  }

  /**
   * Exporta el reporte en el formato seleccionado
   */
  exportarReporte(formato?: FormatoExportacionAdmin): void {
    if (!this.fechaInicio || !this.fechaFin || !this.reporte) {
      this.exportError = 'No hay datos para exportar';
      return;
    }

    const formatoFinal = formato || this.formatoExportacion;
    
    this.isExporting = true;
    this.exportError = null;

    // Excel estilizado (cliente) para evitar símbolos raros y mejorar visual
    if (formatoFinal === 'excel') {
      try {
        const nombre = this.adminReportesService.generarNombreArchivo('excel', this.fechaInicio, this.fechaFin);
        exportAdminDashboardToStyledExcel(this.reporte, nombre);
        this.mostrarOpcionesExportacion = false;
        this.isExporting = false;
        return;
      } catch (e) {
        console.error('Fallo Excel local, se intenta CSV del backend como fallback', e);
        // continuar para llamar al backend abajo
      }
    }

    this.adminReportesService.exportarReporte(formatoFinal, this.fechaInicio, this.fechaFin)
      .pipe(finalize(() => (this.isExporting = false)))
      .subscribe({
        next: (blob: Blob) => {
          const nombreArchivo = this.adminReportesService.generarNombreArchivo(
            formatoFinal,
            this.fechaInicio,
            this.fechaFin
          );
          
          this.adminReportesService.descargarArchivo(blob, nombreArchivo);
          
          // Mostrar mensaje de éxito (si tienes un servicio de notificaciones)
          console.log(`Reporte exportado como ${formatoFinal.toUpperCase()}`);
          this.mostrarOpcionesExportacion = false;
        },
        error: (error) => {
          console.error('Error al exportar reporte:', error);
          this.exportError = error.message || 'Error al exportar el reporte';
        }
      });
  }

  /**
   * Exporta directamente en un formato específico
   */
  exportarFormato(formato: FormatoExportacionAdmin): void {
    this.formatoExportacion = formato;
    this.exportarReporte(formato);
  }

  /**
   * Obtiene el icono para el formato de exportación
   */
  getIconoFormato(formato: FormatoExportacionAdmin): string {
    const formatoInfo = this.formatosExportacion.find(f => f.valor === formato);
    return formatoInfo?.icono || 'bi-file-earmark';
  }

  /**
   * Obtiene la descripción para el formato de exportación
   */
  getDescripcionFormato(formato: FormatoExportacionAdmin): string {
    const formatoInfo = this.formatosExportacion.find(f => f.valor === formato);
    return formatoInfo?.descripcion || 'Archivo de datos';
  }
}
