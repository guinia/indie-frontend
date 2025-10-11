import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { ReportesService } from '../../services/reportes.service';
import { AuthService } from '../../core/services/auth.service';
import { NotifyService } from '../../core/services/notify.service';
import { 
  ReporteUsuarioDTO, 
  MetricaDTO, 
  EventoPopularDTO, 
  ResumenMetricasDTO,
  SolicitudReporteDTO,
  FormatoExportacion 
} from '../../core/models/reportes.model';

interface ChartDataPoint {
  label: string;
  value: number;
  fecha?: string;
}

interface PeriodoReporte {
  nombre: string;
  valor: string;
  dias: number;
}

@Component({
  selector: 'app-reportes',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './reportes.html',
  styleUrl: './reportes.scss'
})
export class Reportes implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  
  // Estados de carga
  isLoading = false;
  error: string | null = null;
  
  // Estados de exportación
  isExporting = false;
  exportError: string | null = null;
  
  // Datos del reporte
  reporte: ReporteUsuarioDTO | null = null;
  usuarioId: string | null = null;
  
  // Período seleccionado
  periodoSeleccionado: string = 'ultimo-mes';
  fechaInicio: string = '';
  fechaFin: string = '';
  
  // Exportación
  formatoExportacion: FormatoExportacion = 'pdf';
  mostrarOpcionesExportacion = false;
  
  // Períodos predefinidos
  periodosDisponibles: PeriodoReporte[] = [
    { nombre: 'Últimos 7 días', valor: 'ultimos-7-dias', dias: 7 },
    { nombre: 'Último mes', valor: 'ultimo-mes', dias: 30 },
    { nombre: 'Personalizado', valor: 'personalizado', dias: 0 }
  ];

  // Formatos de exportación disponibles
  formatosExportacion = [
    { valor: 'pdf' as FormatoExportacion, nombre: 'PDF', icono: 'bi-file-earmark-pdf', descripcion: 'Documento PDF' },
    { valor: 'excel' as FormatoExportacion, nombre: 'Excel', icono: 'bi-file-earmark-excel', descripcion: 'Hoja de cálculo' }
  ];
  
  // Datos procesados para gráficos
  datosVisualizaciones: ChartDataPoint[] = [];
  datosSeguidores: ChartDataPoint[] = [];
  datosInteresados: ChartDataPoint[] = [];

  constructor(
    private reportesService: ReportesService,
    private authService: AuthService,
    private notifyService: NotifyService
  ) {}

  ngOnInit(): void {
    this.inicializarFechas();
    this.obtenerUsuarioActual();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * Inicializa las fechas por defecto
   */
  private inicializarFechas(): void {
    const hoy = new Date();
    const hace30Dias = new Date();
    hace30Dias.setDate(hoy.getDate() - 30);
    
    this.fechaFin = this.formatearFechaParaInput(hoy);
    this.fechaInicio = this.formatearFechaParaInput(hace30Dias);
  }

  /**
   * Obtiene el usuario actual y carga el reporte
   */
  private obtenerUsuarioActual(): void {
    const currentUser = this.authService.getCurrentUser();
    if (currentUser?.id) {
      this.usuarioId = currentUser.id;
      this.cargarReporteSegunPeriodo();
    } else {
      this.error = 'No se pudo obtener la información del usuario';
    }
  }

  /**
   * Maneja el cambio de período
   */
  onPeriodoChange(): void {
    if (this.periodoSeleccionado !== 'personalizado') {
      this.cargarReporteSegunPeriodo();
    }
  }

  /**
   * Carga el reporte según el período seleccionado
   */
  cargarReporteSegunPeriodo(): void {
    if (!this.usuarioId) return;

    this.isLoading = true;
    this.error = null;

    let observable;

    switch (this.periodoSeleccionado) {
      case 'ultimos-7-dias':
        observable = this.reportesService.generarReporteUltimos7Dias(this.usuarioId);
        break;
      case 'ultimo-mes':
        observable = this.reportesService.generarReporteUltimoMes(this.usuarioId);
        break;
      case 'personalizado':
        if (!this.fechaInicio || !this.fechaFin) {
          this.isLoading = false;
          this.error = 'Por favor, selecciona las fechas de inicio y fin';
          return;
        }
        observable = this.reportesService.generarReporteSimple(
          this.usuarioId,
          this.fechaInicio,
          this.fechaFin
        );
        break;
      default:
        this.isLoading = false;
        return;
    }

    observable.pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (reporte) => {
          this.reporte = reporte;
          this.procesarDatosParaGraficos();
          this.isLoading = false;
        },
        error: (error) => {
          console.error('Error al cargar reporte:', error);
          this.error = error.message || 'Error al cargar el reporte';
          this.isLoading = false;
          if (this.error) {
            this.notifyService.error(this.error);
          }
        }
      });
  }

  /**
   * Genera reporte personalizado
   */
  generarReportePersonalizado(): void {
    if (!this.fechaInicio || !this.fechaFin) {
      this.notifyService.error('Por favor, selecciona las fechas de inicio y fin');
      return;
    }

    if (new Date(this.fechaInicio) > new Date(this.fechaFin)) {
      this.notifyService.error('La fecha de inicio no puede ser mayor a la fecha de fin');
      return;
    }

    this.cargarReporteSegunPeriodo();
  }

  /**
   * Procesa los datos del reporte para los gráficos
   */
  private procesarDatosParaGraficos(): void {
    if (!this.reporte) return;

    // Procesar visualizaciones
    this.datosVisualizaciones = this.reporte.visualizacionesPerfil.map(metrica => ({
      label: this.formatearLabelPorTipo(metrica),
      value: metrica.valor,
      fecha: metrica.fecha
    }));

    // Procesar seguidores nuevos
    this.datosSeguidores = this.reporte.seguidoresNuevos.map(metrica => ({
      label: this.formatearLabelPorTipo(metrica),
      value: metrica.valor,
      fecha: metrica.fecha
    }));

    // Procesar usuarios interesados
    this.datosInteresados = this.reporte.usuariosInteresados.map(metrica => ({
      label: this.formatearLabelPorTipo(metrica),
      value: metrica.valor,
      fecha: metrica.fecha
    }));
  }

  /**
   * Formatea el label según el tipo de agrupación
   */
  private formatearLabelPorTipo(metrica: MetricaDTO): string {
    if (metrica.fecha) {
      // Agrupación por día
      const fecha = new Date(metrica.fecha);
      return fecha.toLocaleDateString('es-ES', { 
        day: '2-digit', 
        month: 'short' 
      });
    } else if (metrica.mes && metrica.anio) {
      // Agrupación por mes
      const fecha = new Date(metrica.anio, metrica.mes - 1);
      return fecha.toLocaleDateString('es-ES', { 
        month: 'short', 
        year: 'numeric' 
      });
    }
    return 'N/A';
  }

  /**
   * Obtiene el valor máximo para escalar los gráficos
   */
  getMaxValue(datos: ChartDataPoint[]): number {
    const max = Math.max(...datos.map(d => d.value));
    return max > 0 ? max : 1;
  }

  /**
   * Calcula la altura de la barra para el gráfico
   */
  getBarHeight(value: number, maxValue: number): number {
    return maxValue > 0 ? (value / maxValue) * 100 : 0;
  }

  /**
   * Formatea fecha para input type="date"
   */
  private formatearFechaParaInput(fecha: Date): string {
    return fecha.toISOString().split('T')[0];
  }

  /**
   * Reintenta cargar el reporte
   */
  reintentar(): void {
    this.error = null;
    this.cargarReporteSegunPeriodo();
  }

  /**
   * Obtiene el total de un tipo de métrica
   */
  getTotalMetrica(metricas: MetricaDTO[]): number {
    return metricas.reduce((total, metrica) => total + metrica.valor, 0);
  }

  /**
   * Verifica si hay datos para mostrar
   */
  get tieneDatos(): boolean {
    return !!(this.reporte && (
      this.reporte.visualizacionesPerfil.length > 0 ||
      this.reporte.seguidoresNuevos.length > 0 ||
      this.reporte.usuariosInteresados.length > 0 ||
      this.reporte.eventosMasPopulares.length > 0
    ));
  }

  // ==================== MÉTODOS DE EXPORTACIÓN ====================

  /**
   * Alterna la visibilidad de las opciones de exportación
   */
  toggleOpcionesExportacion(): void {
    this.mostrarOpcionesExportacion = !this.mostrarOpcionesExportacion;
  }

  /**
   * Exporta el reporte en el formato seleccionado
   */
  exportarReporte(formato?: FormatoExportacion): void {
    if (!this.usuarioId || !this.reporte) {
      this.notifyService.error('No hay datos para exportar');
      return;
    }

    const formatoFinal = formato || this.formatoExportacion;
    
    this.isExporting = true;
    this.exportError = null;

    // Determinar fechas para la exportación
    let fechaInicio: string | undefined;
    let fechaFin: string | undefined;

    if (this.periodoSeleccionado === 'personalizado') {
      fechaInicio = this.fechaInicio;
      fechaFin = this.fechaFin;
    } else {
      fechaInicio = this.reporte.fechaInicio;
      fechaFin = this.reporte.fechaFin;
    }

    this.reportesService.exportarReporte(this.usuarioId, formatoFinal, fechaInicio, fechaFin)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob: Blob) => {
          const nombreArchivo = this.reportesService.generarNombreArchivo(
            formatoFinal,
            this.usuarioId!,
            fechaInicio,
            fechaFin
          );
          
          this.reportesService.descargarArchivo(blob, nombreArchivo);
          
          this.notifyService.success(`Reporte exportado como ${formatoFinal.toUpperCase()}`);
          this.isExporting = false;
          this.mostrarOpcionesExportacion = false;
        },
        error: (error) => {
          console.error('Error al exportar reporte:', error);
          this.exportError = error.message || 'Error al exportar el reporte';
          this.notifyService.error(this.exportError || 'Error al exportar el reporte');
          this.isExporting = false;
        }
      });
  }

  /**
   * Exporta directamente en un formato específico
   */
  exportarFormato(formato: FormatoExportacion): void {
    this.formatoExportacion = formato;
    this.exportarReporte(formato);
  }

  /**
   * Obtiene el icono para el formato de exportación
   */
  getIconoFormato(formato: FormatoExportacion): string {
    const formatoInfo = this.formatosExportacion.find(f => f.valor === formato);
    return formatoInfo?.icono || 'bi-file-earmark';
  }

  /**
   * Obtiene la descripción para el formato de exportación
   */
  getDescripcionFormato(formato: FormatoExportacion): string {
    const formatoInfo = this.formatosExportacion.find(f => f.valor === formato);
    return formatoInfo?.descripcion || 'Archivo de datos';
  }

  /**
   * Verifica si se puede exportar
   */
  get puedeExportar(): boolean {
    return !!(this.usuarioId && this.reporte && this.tieneDatos && !this.isLoading);
  }

  /**
   * Cierra el dropdown de exportación cuando se hace clic fuera
   */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    const target = event.target as HTMLElement;
    const exportSection = target.closest('[data-export-section]');
    
    if (!exportSection && this.mostrarOpcionesExportacion) {
      this.mostrarOpcionesExportacion = false;
    }
  }
}
