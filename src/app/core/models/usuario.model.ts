import { SubTipoUsuario } from "./subTipoUsuario.model";
import { TipoUsuario } from "./tipoUsuario.model";

export interface Usuario {
  id: string;
  emailUsuario: string;
  password?: string;
  newPassword?: string;
  confirmPassword?: string;
  nombreUsuario?: string;
  tipoUsuario?: TipoUsuario;
  subTipoUsuario?: SubTipoUsuario;
  descripcionUsuario?: string;
  apellidoUsuario?: string;
  username?: string;
  fechaVerificacion?: Date;
  youtubeUsuario?: string;
  spotifyUsuario?: string;
  instagramUsuario?: string;
  ubicacion?: string;
  sitioWeb?: string;
}
