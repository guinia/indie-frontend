export interface MetricaDTO {
  nombreMetrica: string;
  valor: number;
  unidadMedida: string;
  fechaMetrica: string;
  fecha?: string; // Para agrupación por día
  mes?: number; // Para agrupación por mes
  anio?: number;
  metadatos?: string;
}

export interface EventoPopularDTO {
  eventoId: string;
  tituloEvento: string;
  descripcionEvento: string;
  cantidadInteresados: number;
  fechaEvento: string;
  ubicacionEvento: string;
  esColaborador: boolean;
}

export interface ResumenMetricasDTO {
  totalVisualizaciones: number;
  totalUsuariosInteresados: number;
  totalSeguidoresNuevos: number;
  totalEventos: number;
  promedioVisualizacionesDiarias: number;
  promedioInteresadosPorEvento: number;
}

export interface ReporteUsuarioDTO {
  usuarioId: string;
  nombreUsuario: string;
  username: string;
  fechaInicio: string;
  fechaFin: string;
  tipoAgrupacion: 'DIA' | 'MES';
  visualizacionesPerfil: MetricaDTO[];
  usuariosInteresados: MetricaDTO[];
  eventosMasPopulares: EventoPopularDTO[];
  seguidoresNuevos: MetricaDTO[];
  resumen: ResumenMetricasDTO;
}

export interface SolicitudReporteDTO {
  fechaInicio: string;
  fechaFin: string;
  tipoReporte?: string;
  formato?: string;
  incluirGraficos?: boolean;
  limitEventosPopulares?: number;
  ordenarPor?: 'cantidadInteresados' | 'fechaEvento';
  direccionOrden?: 'ASC' | 'DESC';
  ordenSecundario?: 'fechaEvento' | 'cantidadInteresados';
  direccionOrdenSecundario?: 'ASC' | 'DESC';
}

export interface VisualizacionPerfilRequest {
  usuarioVisitadoId: string;
}

export interface ReporteExportacionDTO {
  fecha: string;
  nombreMetrica: string;
  valorMetrica: number;
  unidadMedida: string;
  descripcionMetrica: string;
}

export type FormatoExportacion = 'excel' | 'pdf';

export interface SolicitudExportacionDTO {
  formato: FormatoExportacion;
  fechaInicio?: string;
  fechaFin?: string;
}