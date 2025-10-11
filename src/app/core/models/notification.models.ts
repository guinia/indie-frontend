export interface NotificacionDto {
  id: string;
  contenidoNotificacion: string;
  createdAt?: string;
  actionUrl?: string;
  tipo?: string;
  // otros campos del backend se ignoran para este uso simple
}
