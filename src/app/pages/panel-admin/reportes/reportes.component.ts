import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize, take } from 'rxjs/operators';

import {
  AdminDashboardReport,
  AdminReportesService,
  SerieTemporal,
  TopEvento,
  TopUsuario
} from '../../../services/panel-admin/admin-reportes.service';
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

    this.adminReportesService
      .obtenerReporteGeneral(this.fechaInicio, this.fechaFin)
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe({
        next: (reporte) => {
          this.reporte = reporte;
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
}
