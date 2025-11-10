import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { ReportesService } from '../../services/reportes.service';
import { AuthService } from '../../core/services/auth.service';
import { NotifyService } from '../../core/services/notify.service';
import {
  ConfiguracionItemDTO,
  ConfiguracionSistemaService
} from '../../services/panel-admin/configuracion-sistema.service';
import { 
  ReporteUsuarioDTO, 
  MetricaDTO, 
  EventoPopularDTO, 
  ResumenMetricasDTO,
  SolicitudReporteDTO,
  FormatoExportacion 
} from '../../core/models/reportes.model';
import { exportUserReportToStyledExcel } from '../../shared/utils/excel-export.util';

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

interface UserReportVisibility {
  visualizaciones: boolean;
  seguidores: boolean;
  interesados: boolean;
  eventos: boolean;
  topEventos: boolean;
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
  
  // Configuración
  private readonly LIMITE_EVENTOS_POPULARES = 5;
  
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
  reportConfigReady = false;
  reportVisibility: UserReportVisibility = {
    visualizaciones: true,
    seguidores: true,
    interesados: true,
    eventos: true,
    topEventos: true
  };
  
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
  
  // Control de agrupación por años y meses
  agruparPorAnios = false;
  agruparPorMeses = false;
  
  // Control de disponibilidad de vistas según rango de fechas
  vistaDetalladaDisponible = true;
  vistaMesesDisponible = true;

  constructor(
    private reportesService: ReportesService,
    private authService: AuthService,
    private notifyService: NotifyService,
    private configuracionSistemaService: ConfiguracionSistemaService
  ) {}

  ngOnInit(): void {
    this.inicializarFechas();
    this.cargarConfiguracionReportes();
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
      // Para períodos predefinidos, actualizar disponibilidad
      this.actualizarDisponibilidadVistasPorPeriodo();
      this.cargarReporteSegunPeriodo();
    }
  }

  /**
   * Actualiza la disponibilidad de vistas para períodos predefinidos
   */
  private actualizarDisponibilidadVistasPorPeriodo(): void {
    const periodo = this.periodosDisponibles.find(p => p.valor === this.periodoSeleccionado);
    
    if (periodo) {
      const dias = periodo.dias;
      
      // Vista detallada solo disponible si el período es <= 30 días
      this.vistaDetalladaDisponible = dias <= 30;
      
      // Vista por meses disponible si el período es > 7 días Y <= 365 días (12 meses)
      this.vistaMesesDisponible = dias > 7 && dias <= 365;

      // Ajustar vista actual si es necesario
      if (!this.vistaDetalladaDisponible && !this.agruparPorMeses && !this.agruparPorAnios) {
        if (this.vistaMesesDisponible) {
          this.agruparPorMeses = true;
        } else {
          this.agruparPorAnios = true;
        }
      }

      if (!this.vistaMesesDisponible && this.agruparPorMeses) {
        this.agruparPorMeses = false;
        if (!this.vistaDetalladaDisponible) {
          this.agruparPorAnios = true;
        }
      }
    } else {
      // Período personalizado o desconocido, permitir todas las vistas inicialmente
      this.vistaDetalladaDisponible = true;
      this.vistaMesesDisponible = true;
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
        observable = this.reportesService.generarReporteUltimos7Dias(this.usuarioId, this.LIMITE_EVENTOS_POPULARES);
        break;
      case 'ultimo-mes':
        observable = this.reportesService.generarReporteUltimoMes(this.usuarioId, this.LIMITE_EVENTOS_POPULARES);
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
          this.fechaFin,
          true,
          this.LIMITE_EVENTOS_POPULARES
        );
        break;
      default:
        this.isLoading = false;
        return;
    }

    observable.pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (reporte) => {
          // Aplicar ordenamiento a los eventos más populares
          if (reporte.eventosMasPopulares && reporte.eventosMasPopulares.length > 0) {
            reporte.eventosMasPopulares = this.ordenarEventosPopulares(reporte.eventosMasPopulares);
          }
          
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

    // Actualizar disponibilidad de vistas antes de cargar el reporte
    this.actualizarDisponibilidadVistasPorRango();

    this.cargarReporteSegunPeriodo();
  }

  /**
   * Actualiza la disponibilidad de las vistas según el rango de fechas seleccionado
   */
  private actualizarDisponibilidadVistasPorRango(): void {
    if (!this.fechaInicio || !this.fechaFin) {
      this.vistaDetalladaDisponible = true;
      this.vistaMesesDisponible = true;
      return;
    }

    const inicio = new Date(this.fechaInicio);
    const fin = new Date(this.fechaFin);
    const diferenciaDias = Math.abs((fin.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24));

    // Vista detallada solo disponible si el rango es <= 30 días
    this.vistaDetalladaDisponible = diferenciaDias <= 30;
    
    // Vista por meses disponible si el rango es > 7 días Y <= 365 días (12 meses)
    this.vistaMesesDisponible = diferenciaDias > 7 && diferenciaDias <= 365;

    // Si la vista detallada no está disponible y está activa, cambiar automáticamente
    if (!this.vistaDetalladaDisponible && !this.agruparPorMeses && !this.agruparPorAnios) {
      if (this.vistaMesesDisponible) {
        this.agruparPorMeses = true;
      } else {
        this.agruparPorAnios = true;
      }
    }

    // Si la vista por meses no está disponible y está activa, cambiar a vista detallada o años
    if (!this.vistaMesesDisponible && this.agruparPorMeses) {
      this.agruparPorMeses = false;
      if (this.vistaDetalladaDisponible) {
        // Cambiar a vista detallada
      } else {
        this.agruparPorAnios = true;
      }
    }
  }

  /**
   * Procesa los datos del reporte para los gráficos
   */
  private procesarDatosParaGraficos(): void {
    if (!this.reporte) return;

    if (this.agruparPorAnios) {
      // Procesar con agrupación por años
      this.datosVisualizaciones = this.agruparPorAnio(this.reporte.visualizacionesPerfil);
      this.datosSeguidores = this.agruparPorAnio(this.reporte.seguidoresNuevos);
      this.datosInteresados = this.agruparPorAnio(this.reporte.usuariosInteresados);
    } else if (this.agruparPorMeses) {
      // Procesar con agrupación por meses
      this.datosVisualizaciones = this.agruparPorMes(this.reporte.visualizacionesPerfil);
      this.datosSeguidores = this.agruparPorMes(this.reporte.seguidoresNuevos);
      this.datosInteresados = this.agruparPorMes(this.reporte.usuariosInteresados);
    } else {
      // Procesar normal (por día/mes según viene del backend)
      this.datosVisualizaciones = this.reporte.visualizacionesPerfil.map(metrica => ({
        label: this.formatearLabelPorTipo(metrica),
        value: metrica.valor,
        fecha: metrica.fecha || metrica.fechaMetrica
      }));

      this.datosSeguidores = this.reporte.seguidoresNuevos.map(metrica => ({
        label: this.formatearLabelPorTipo(metrica),
        value: metrica.valor,
        fecha: metrica.fecha || metrica.fechaMetrica
      }));

      this.datosInteresados = this.reporte.usuariosInteresados.map(metrica => ({
        label: this.formatearLabelPorTipo(metrica),
        value: metrica.valor,
        fecha: metrica.fecha || metrica.fechaMetrica
      }));
    }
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
   * Ordena los eventos más populares por cantidad de interesados (DESC) y luego por fecha de evento más reciente
   */
  private ordenarEventosPopulares(eventos: EventoPopularDTO[]): EventoPopularDTO[] {
    return eventos.sort((a, b) => {
      // Primero ordenar por cantidad de interesados (descendente)
      if (a.cantidadInteresados !== b.cantidadInteresados) {
        return b.cantidadInteresados - a.cantidadInteresados;
      }
      
      // Si tienen la misma cantidad de interesados, ordenar por fecha de evento más reciente (planificación)
      const fechaA = this.parsearFechaEvento(a.fechaEvento);
      const fechaB = this.parsearFechaEvento(b.fechaEvento);
      
      // Validar fechas
      if (isNaN(fechaA.getTime()) || isNaN(fechaB.getTime())) {
        return 0;
      }
      
      return fechaB.getTime() - fechaA.getTime();
    });
  }

  /**
   * Parsea una fecha en formato "DD/MM/YYYY HH:mm" a objeto Date
   */
  private parsearFechaEvento(fechaStr: string): Date {
    // Formato esperado: "25/10/2025 13:15"
    if (fechaStr.includes('/')) {
      const [fechaParte, horaParte] = fechaStr.split(' ');
      const [dia, mes, anio] = fechaParte.split('/');
      const [hora, minuto] = (horaParte || '00:00').split(':');
      
      // Crear fecha con formato correcto (mes - 1 porque Date usa 0-11 para meses)
      return new Date(
        parseInt(anio), 
        parseInt(mes) - 1, 
        parseInt(dia), 
        parseInt(hora), 
        parseInt(minuto)
      );
    }
    
    // Si no está en el formato esperado, intentar parseo directo
    return new Date(fechaStr);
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

  shouldMostrarResumen(): boolean {
    return (
      this.reportVisibility.visualizaciones ||
      this.reportVisibility.seguidores ||
      this.reportVisibility.interesados ||
      this.reportVisibility.eventos
    );
  }

  shouldMostrarCharts(): boolean {
    return (
      (this.reportVisibility.visualizaciones && this.datosVisualizaciones.length > 0) ||
      (this.reportVisibility.seguidores && this.datosSeguidores.length > 0) ||
      (this.reportVisibility.interesados && this.datosInteresados.length > 0)
    );
  }

  private cargarConfiguracionReportes(): void {
    this.configuracionSistemaService
      .obtenerConfiguraciones()
      .pipe(takeUntil(this.destroy$))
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
      if (this.esConfigAdministrador(parsed.categoria, parsed.nombre)) {
        continue;
      }

      const descriptor = `${parsed.categoria} ${parsed.nombre}`;
      if (this.coincideConPatron(descriptor, [['visualizacion'], ['perfil', 'visualizacion'], ['visita', 'perfil']])) {
        this.reportVisibility.visualizaciones = !!item.activo;
        continue;
      }
      if (this.coincideConPatron(descriptor, [['seguidor'], ['seguimiento']])) {
        this.reportVisibility.seguidores = !!item.activo;
        continue;
      }
      if (this.coincideConPatron(descriptor, [['interesad'], ['interes']])) {
        this.reportVisibility.interesados = !!item.activo;
        continue;
      }
      if (this.coincideConPatron(descriptor, [['evento', 'total'], ['resumen', 'evento'], ['evento', 'general'], ['metricas', 'evento']])) {
        this.reportVisibility.eventos = !!item.activo;
        continue;
      }
      if (this.coincideConPatron(descriptor, [['top', 'evento'], ['evento', 'popular'], ['evento', 'interes'], ['ranking', 'evento'], ['evento', 'destacado']])) {
        this.reportVisibility.topEventos = !!item.activo;
      }
    }
  }

  private parseReportConfigName(nombre?: string): { categoria: string; nombre: string } | null {
    if (!nombre || !nombre.startsWith('Reportes - ')) {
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

    // Si el formato es Excel, generamos un XLSX con estilo en el cliente
    if (formatoFinal === 'excel') {
      const nombreArchivo = this.reportesService.generarNombreArchivo(
        formatoFinal,
        this.usuarioId!,
        fechaInicio,
        fechaFin
      );
      try {
        exportUserReportToStyledExcel(this.reporte!, nombreArchivo);
        this.notifyService.success(`Reporte exportado como EXCEL estilizado`);
        this.isExporting = false;
        this.mostrarOpcionesExportacion = false;
        return;
      } catch (e) {
        console.error('Fallo exportación Excel local, usando backend como fallback', e);
        // Fallback al backend por si el navegador bloquea descarga o falla la lib
      }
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
   * Alterna la agrupación por años
   */
  toggleAgruparPorAnios(): void {
    this.agruparPorAnios = !this.agruparPorAnios;
    this.agruparPorMeses = false; // Desactivar meses si se activa años
    if (this.reporte) {
      this.procesarDatosParaGraficos();
    }
  }

  /**
   * Alterna la agrupación por meses
   */
  toggleAgruparPorMeses(): void {
    // Verificar si la vista por meses está disponible
    if (!this.vistaMesesDisponible) {
      return;
    }
    
    this.agruparPorMeses = !this.agruparPorMeses;
    this.agruparPorAnios = false; // Desactivar años si se activa meses
    if (this.reporte) {
      this.procesarDatosParaGraficos();
    }
  }

  /**
   * Cambia a vista detallada
   */
  cambiarAVistaDetallada(): void {
    // Verificar si la vista detallada está disponible
    if (!this.vistaDetalladaDisponible) {
      return;
    }
    
    this.agruparPorAnios = false;
    this.agruparPorMeses = false;
    if (this.reporte) {
      this.procesarDatosParaGraficos();
    }
  }

  /**
   * Agrupa métricas por año
   */
  private agruparPorAnio(metricas: MetricaDTO[]): ChartDataPoint[] {
    const metricasPorAnio = new Map<string, number>();
    
    metricas.forEach(metrica => {
      let anio: string | null = null;
      
      // Extraer el año de diferentes fuentes
      if (metrica.anio) {
        // Caso 1: Tiene el campo anio directamente
        anio = metrica.anio.toString();
      } else if (metrica.fecha) {
        // Caso 2: Tiene fecha específica
        const fecha = new Date(metrica.fecha);
        if (!isNaN(fecha.getTime())) {
          anio = fecha.getFullYear().toString();
        }
      } else if (metrica.fechaMetrica) {
        // Caso 3: Usar fechaMetrica como fallback
        const fecha = new Date(metrica.fechaMetrica);
        if (!isNaN(fecha.getTime())) {
          anio = fecha.getFullYear().toString();
        }
      }
      
      // Si se pudo extraer el año, sumar el valor
      if (anio) {
        const valorActual = metricasPorAnio.get(anio) || 0;
        metricasPorAnio.set(anio, valorActual + metrica.valor);
      }
    });

    // Convertir el Map a array y ordenar por año
    return Array.from(metricasPorAnio.entries())
      .map(([anio, valor]) => ({
        label: anio,
        value: valor,
        fecha: `${anio}-01-01` // Fecha representativa del año
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  /**
   * Agrupa métricas por mes
   */
  private agruparPorMes(metricas: MetricaDTO[]): ChartDataPoint[] {
    const metricasPorMes = new Map<string, number>();
    
    metricas.forEach(metrica => {
      let fecha: Date | null = null;
      
      // Extraer la fecha de diferentes fuentes
      if (metrica.fecha) {
        fecha = new Date(metrica.fecha);
      } else if (metrica.fechaMetrica) {
        fecha = new Date(metrica.fechaMetrica);
      } else if (metrica.mes && metrica.anio) {
        fecha = new Date(metrica.anio, metrica.mes - 1);
      }
      
      if (fecha && !isNaN(fecha.getTime())) {
        const anio = fecha.getFullYear();
        const mes = fecha.getMonth();
        const claveYMes = `${anio}-${String(mes + 1).padStart(2, '0')}`;
        
        const valorActual = metricasPorMes.get(claveYMes) || 0;
        metricasPorMes.set(claveYMes, valorActual + metrica.valor);
      }
    });

    // Convertir el Map a array y ordenar por fecha
    return Array.from(metricasPorMes.entries())
      .map(([claveYMes, valor]) => {
        const [anio, mes] = claveYMes.split('-');
        const fecha = new Date(parseInt(anio), parseInt(mes) - 1);
        return {
          label: fecha.toLocaleDateString('es-ES', { month: 'short', year: 'numeric' }),
          value: valor,
          fecha: `${anio}-${mes}-01`
        };
      })
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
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
