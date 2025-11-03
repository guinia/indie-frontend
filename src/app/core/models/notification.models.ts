export interface NotificacionDto {
  id: string;
  contenidoNotificacion: string;
  createdAt?: string;
  actionUrl?: string;
  tipo?: string;
  idEvento?: string;
  // Estado de lectura (opcional; derivado si no viene del backend)
  leida?: boolean;
  // Información del usuario que generó la notificación
  usuarioEmisor?: {
    id: string;
    username?: string;
    nombreUsuario?: string;
  };
  // Información del evento/contenido relacionado
  eventoRelacionado?: {
    id: string;
    titulo?: string;
  };
  // otros campos del backend se ignoran para este uso simple
}
