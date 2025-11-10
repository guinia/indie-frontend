export interface UsuarioBusquedaDTO {
  id: string;
  username: string;
  nombreUsuario: string;
  apellidoUsuario: string;
  nombreCompleto: string;
  emailUsuario: string;
  descripcionUsuario?: string;
  tipoUsuario?: string;
  subTipoUsuario?: string;
  deletedAt?: Date | string | null;
}

export interface EventoBusquedaDTO {
  id: string;
  tituloEvento: string;
  descripcionEvento?: string;
  fechaHoraEvento: string; // LocalDateTime serializado como string
  ubicacionEvento?: string;
  nombreOrganizador: string;
  usernameOrganizador: string;
}

export interface ResultadoBusquedaDTO {
  usuarios: UsuarioBusquedaDTO[];
  eventos: EventoBusquedaDTO[];
  totalUsuarios: number;
  totalEventos: number;
  terminoBuscado: string;
}

// Interface para compatibilidad con el componente actual
export interface SearchSuggestion {
  id: string;
  text: string;
  type: 'user' | 'event' | 'location';
  username?: string;
  realName?: string;
  description?: string;
  organizerName?: string;
  organizerUsername?: string;
  eventDate?: string;
  location?: string;
  // Nombre del tipo de usuario (rol) si aplica
  tipoUsuario?: string;
  subTipoUsuario?: string;
}