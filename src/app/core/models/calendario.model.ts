export interface Calendario {
  id: string;
  zonaHoraria: string;
  fechas?: FechaCalendarioDTO[];  // Cambiado para usar DTO
  fechasCalendario?: FechaCalendario[];  // Mantener por compatibilidad
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string;
}

export interface FechaCalendario {
  id: string;
  idCalendario: Calendario;
  idEvento?: any; 
  fechaDesde: string; 
  fechaHasta: string; 
  horaDesde?: string; 
  horaHasta?: string; 
  todoElDia: boolean;
  motivo?: string;
  createdAt?: string;
  updatedAt?: string; 
  deletedAt?: string; 
}

// DTO que coincide con el backend
export interface FechaCalendarioDTO {
  id: string;
  fechaDesde: string;  // LocalDate
  fechaHasta: string;  // LocalDate
  horaDesde?: string;  // LocalTime
  horaHasta?: string;  // LocalTime
  todoElDia: boolean;
  motivo?: string;
  
  // Información del evento (si aplica)
  eventoId?: string;
  eventoTitulo?: string;
  eventoDescripcion?: string;
  eventoFechaHora?: string;  // LocalDateTime
  eventoUbicacion?: string;
  eventoUsuarioId?: string;
  eventoUsuarioNombre?: string;
  eventoUsername?: string;
  
  // Tipo de entrada
  tipo: string; // "EVENTO" o "BLOQUEO"
}

export interface BloquearFechasDTO {
  calendarioId: string;
  fechaInicio: string; 
  fechaFin: string; 
  horaInicio?: string; 
  horaFin?: string; 
  motivo?: string;
  todoElDia?: boolean;
}

export interface ActualizarFechaBloqueadaDTO {
  fechaInicio?: string; // LocalDate como string (YYYY-MM-DD)
  fechaFin?: string; // LocalDate como string (YYYY-MM-DD)
  horaInicio?: string; // LocalTime como string (HH:mm:ss)
  horaFin?: string; // LocalTime como string (HH:mm:ss)
  motivo?: string;
}

export interface FechaBloqueadaResponseDTO {
  id: string;
  calendarioId: string;
  fechaInicio: string; // LocalDate como string (YYYY-MM-DD)
  fechaFin: string; // LocalDate como string (YYYY-MM-DD)
  horaInicio?: string; // LocalTime como string (HH:mm:ss)
  horaFin?: string; // LocalTime como string (HH:mm:ss)
  todoElDia?: boolean;
  motivo?: string;
  fechaCreacion: string; // LocalDateTime como string
  fechaModificacion: string; // LocalDateTime como string
  activo: boolean;
}