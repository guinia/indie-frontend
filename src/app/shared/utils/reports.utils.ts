/**
 * Utilidades para el módulo de reportes
 */

/**
 * Formatea una fecha para ser enviada al backend en formato ISO
 */
export function formatDateForAPI(date: Date): string {
  return date.toISOString().split('T')[0];
}

/**
 * Formatea una fecha para mostrar en la UI
 */
export function formatDateForDisplay(date: string | Date): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  return dateObj.toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

/**
 * Calcula la diferencia en días entre dos fechas
 */
export function daysBetween(startDate: string | Date, endDate: string | Date): number {
  const start = typeof startDate === 'string' ? new Date(startDate) : startDate;
  const end = typeof endDate === 'string' ? new Date(endDate) : endDate;
  const diffTime = Math.abs(end.getTime() - start.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * Genera fechas para períodos predefinidos
 */
export function generatePeriodDates(period: 'last7days' | 'lastMonth' | 'last3Months'): { startDate: string, endDate: string } {
  const endDate = new Date();
  const startDate = new Date();

  switch (period) {
    case 'last7days':
      startDate.setDate(endDate.getDate() - 7);
      break;
    case 'lastMonth':
      startDate.setMonth(endDate.getMonth() - 1);
      break;
    case 'last3Months':
      startDate.setMonth(endDate.getMonth() - 3);
      break;
  }

  return {
    startDate: formatDateForAPI(startDate),
    endDate: formatDateForAPI(endDate)
  };
}

/**
 * Valida que las fechas sean correctas para reportes
 */
export function validateReportDates(startDate: string, endDate: string): { valid: boolean, error?: string } {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const now = new Date();

  if (start > end) {
    return { valid: false, error: 'La fecha de inicio no puede ser mayor a la fecha de fin' };
  }

  if (start > now) {
    return { valid: false, error: 'La fecha de inicio no puede ser futura' };
  }

  if (end > now) {
    return { valid: false, error: 'La fecha de fin no puede ser futura' };
  }

  const maxDays = 365; // Máximo 1 año
  if (daysBetween(start, end) > maxDays) {
    return { valid: false, error: `El período no puede ser mayor a ${maxDays} días` };
  }

  return { valid: true };
}

/**
 * Formatea números grandes para mostrar en las métricas
 */
export function formatMetricValue(value: number): string {
  if (value >= 1000000) {
    return (value / 1000000).toFixed(1) + 'M';
  } else if (value >= 1000) {
    return (value / 1000).toFixed(1) + 'K';
  }
  return value.toString();
}

/**
 * Calcula el porcentaje de crecimiento entre dos valores
 */
export function calculateGrowthPercentage(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

/**
 * Obtiene el color para mostrar el crecimiento (verde para positivo, rojo para negativo)
 */
export function getGrowthColor(percentage: number): string {
  if (percentage > 0) return '#28a745'; // Verde
  if (percentage < 0) return '#dc3545'; // Rojo
  return '#6c757d'; // Gris neutro
}

/**
 * Agrupa métricas por período (día, semana, mes)
 */
export function groupMetricsByPeriod(metrics: any[], period: 'day' | 'week' | 'month'): any[] {
  // Esta función se puede expandir según las necesidades específicas de agrupación
  return metrics; // Por ahora retorna las métricas sin cambios
}