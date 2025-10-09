export interface Calendario {
  id: string;
  zonaHoraria: string;
  fechasCalendario?: FechaCalendario[];
  createdAt?: string; // LocalDateTime serializado como string
  updatedAt?: string; // LocalDateTime serializado como string
  deletedAt?: string; // LocalDateTime serializado como string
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