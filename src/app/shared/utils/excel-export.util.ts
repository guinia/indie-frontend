import * as XLSX from 'xlsx-js-style';
import { ReporteUsuarioDTO, MetricaDTO } from '../../core/models/reportes.model';

function normalizeMetricName(name: string): string {
  return (name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]+/g, '').trim();
}

function descriptionFor(metricName: string): string {
  const key = normalizeMetricName(metricName);
  switch (key) {
    case 'visualizaciones del perfil':
    case 'visualizaciones perfil':
    case 'visualizaciones':
      return 'Número de veces que se visualizó el perfil';
    case 'seguidores nuevos':
    case 'nuevos seguidores':
      return 'Nuevos seguidores adquiridos';
    case 'usuarios interesados':
    case 'interesados':
      return 'Usuarios que mostraron interés en eventos';
    default:
      return metricName;
  }
}

export function exportUserReportToStyledExcel(reporte: ReporteUsuarioDTO, fileName: string): void {
  const header = ['Fecha', 'Métrica', 'Valor', 'Unidad', 'Descripción'];

  const rows: any[][] = [header];

  const pushMetrics = (metrics: MetricaDTO[]) => {
    for (const m of metrics || []) {
      const fecha = (m.fecha || m.fechaMetrica) ? new Date(m.fecha || m.fechaMetrica).toISOString().split('T')[0] : '';
      rows.push([
        fecha,
        m.nombreMetrica,
        m.valor,
        m.unidadMedida,
        descriptionFor(m.nombreMetrica)
      ]);
    }
  };

  pushMetrics(reporte.visualizacionesPerfil || []);
  pushMetrics(reporte.seguidoresNuevos || []);
  pushMetrics(reporte.usuariosInteresados || []);
  // Crear hoja
  const ws: any = XLSX.utils.aoa_to_sheet(rows);

  // Anchos de columna
  ws['!cols'] = [
    { wch: 12 }, // Fecha
    { wch: 26 }, // Métrica
    { wch: 10 }, // Valor
    { wch: 14 }, // Unidad
    { wch: 48 }  // Descripción
  ];

  // Estilo de cabecera (fila 1)
  const headerStyle = {
    font: { bold: true, color: { rgb: 'FFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: '6B3ACC' } },
    alignment: { vertical: 'center' as const, horizontal: 'center' as const, wrapText: true },
    border: {
      top: { style: 'thin', color: { rgb: 'FFFFFF' } },
      bottom: { style: 'thin', color: { rgb: 'FFFFFF' } },
      left: { style: 'thin', color: { rgb: 'FFFFFF' } },
      right: { style: 'thin', color: { rgb: 'FFFFFF' } }
    }
  } as any;

  const headerRange = XLSX.utils.decode_range(`A1:${XLSX.utils.encode_col(header.length - 1)}1`);
  for (let C = headerRange.s.c; C <= headerRange.e.c; ++C) {
    const cellRef = XLSX.utils.encode_cell({ r: 0, c: C });
    const cell = ws[cellRef] || (ws[cellRef] = { t: 's', v: header[C] });
    (cell as any).s = headerStyle;
  }

  // Estilo filas de datos (bordes suaves y alineación)
  const dataRange = XLSX.utils.decode_range(`A2:${XLSX.utils.encode_col(header.length - 1)}${rows.length}`);
  for (let R = dataRange.s.r; R <= dataRange.e.r; ++R) {
    for (let C = dataRange.s.c; C <= dataRange.e.c; ++C) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[cellRef];
      if (!cell) continue;
      (cell as any).s = {
        alignment: { vertical: 'center', horizontal: C === 2 ? 'right' : 'left', wrapText: true },
        border: {
          top: { style: 'hair', color: { rgb: 'CCCCCC' } },
          bottom: { style: 'hair', color: { rgb: 'CCCCCC' } },
          left: { style: 'hair', color: { rgb: 'CCCCCC' } },
          right: { style: 'hair', color: { rgb: 'CCCCCC' } }
        }
      } as any;
    }
  }

  // Ajustar altura básica para header
  (ws as any)['!rows'] = [{ hpt: 22 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Reporte');
  XLSX.writeFile(wb, fileName || 'reporte.xlsx', { bookType: 'xlsx', cellStyles: true });
}

// ===================== ADMIN EXCEL =====================
import { AdminDashboardReport, TopEvento, TopUsuario, SerieTemporal } from '../../services/panel-admin/admin-reportes.service';

function sumSerie(serie: SerieTemporal[] | undefined): number {
  return (serie || []).reduce((acc, s) => acc + (Number(s?.valor) || 0), 0);
}

export function exportAdminDashboardToStyledExcel(rep: AdminDashboardReport, fileName: string): void {
  const rows: any[][] = [];

  const addBlank = () => rows.push(['']);
  const addTitle = (text: string) => rows.push([text]);
  const addHeader = (cols: string[]) => rows.push(cols);
  const addRow = (cols: any[]) => rows.push(cols);

  // Título y metadatos
  addTitle('== REPORTE DE ADMINISTRADOR - DASHBOARD INDIE ==');
  addRow(['Generado', new Date().toISOString().slice(0, 10)]);
  addRow(['Período', `${rep.fechaInicio} - ${rep.fechaFin}`]);
  addBlank();

  // Resumen ejecutivo
  addTitle('SECCIÓN  RESUMEN EJECUTIVO');
  addHeader(['Métrica', 'Valor', 'Descripción']);
  addRow(['Total de inicios de sesión', rep.totalIniciosSesion, 'Número total de sesiones iniciadas en el período']);
  addRow(['Usuarios nuevos', sumSerie(rep.usuariosCreadosSerie), 'Nuevos usuarios registrados en el período']);
  addRow(['Eventos publicados', sumSerie(rep.eventosPublicadosSerie), 'Eventos creados en el período']);
  addRow(['Comentarios', sumSerie(rep.comentariosSerie), 'Comentarios publicados en el período']);
  addBlank();

  // Tabla helper para series
  const pushSerie = (titulo: string, serie?: SerieTemporal[]) => {
    addTitle(`SECCIÓN  ${titulo.toUpperCase()}`);
    addHeader(['Período', 'Cantidad']);
    for (const s of serie || []) {
      addRow([s.label || s.fecha, s.valor]);
    }
    addBlank();
  };

  pushSerie('USUARIOS CREADOS POR PERÍODO', rep.usuariosCreadosSerie);
  pushSerie('EVENTOS PUBLICADOS POR PERÍODO', rep.eventosPublicadosSerie);
  pushSerie('COMENTARIOS PUBLICADOS POR PERÍODO', rep.comentariosSerie);

  // Top eventos
  addTitle('SECCIÓN  TOP EVENTOS MÁS POPULARES');
  addHeader(['Título', 'Interesados', 'Fecha del evento', 'Ubicación']);
  for (const ev of rep.eventosTop || []) {
    addRow([ev.titulo, ev.interesados, ev.fechaEvento, ev.ubicacion]);
  }
  addBlank();

  // Top usuarios
  addTitle('SECCIÓN  TOP USUARIOS');
  addHeader(['Usuario', 'Seguidores']);
  for (const u of rep.usuariosTop || []) {
    addRow([u.username || u.nombre, u.seguidores]);
  }
  // Crear hoja y estilos
  // Crear hoja y estilos
  const ws: any = XLSX.utils.aoa_to_sheet(rows);
  // Anchos generosos
  ws['!cols'] = [
    { wch: 28 }, // col A
    { wch: 22 }, // col B
    { wch: 18 }, // col C
    { wch: 26 }, // col D
    { wch: 18 }, // col E
  ];

  // Estilos: título principal y secciones
  const purple = '6B3ACC';
  const titleStyle = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 12 }, fill: { patternType: 'solid', fgColor: { rgb: purple } } } as any;
  const sectionStyle = { font: { bold: true, color: { rgb: purple } } } as any;
  const headerStyle = { font: { bold: true, color: { rgb: 'FFFFFF' } }, fill: { patternType: 'solid', fgColor: { rgb: purple } } } as any;

  // Aplicar estilos por filas
  let r = 0;
  const setRowStyle = (rowIndex: number, colCount: number, style: any) => {
    for (let c = 0; c < colCount; c++) {
      const cellRef = XLSX.utils.encode_cell({ r: rowIndex, c });
      const cell = ws[cellRef];
      if (!cell) continue;
      (cell as any).s = { ...(cell as any).s, ...style };
    }
  };

  // Fila 1: título
  setRowStyle(0, 5, titleStyle);

  // Buscar filas que son secciones (empiezan con 'SECCIÓN') y headers (3 columnas exactas o 2..)
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i]?.[0];
    if (typeof a === 'string' && a.startsWith('SECCIÓN')) {
      setRowStyle(i, 5, sectionStyle);
      continue;
    }
    // headers de tablas: si la fila tiene strings y coincide con nuestras cabeceras comunes
    const joined = (rows[i] || []).join('|').toLowerCase();
    if (joined.includes('métrica|valor|descripción') || joined.includes('período|cantidad') || joined.includes('título|interesados')) {
      setRowStyle(i, 5, headerStyle);
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Reporte Admin');
  XLSX.writeFile(wb, fileName || 'reporte_admin.xlsx', { bookType: 'xlsx', cellStyles: true });
}
