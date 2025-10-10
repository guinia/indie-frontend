import { TipoUsuario } from "./tipoUsuario.model";

export interface SubTipoUsuario {
    id: string;
    createdAt?: string;
    updatedAt?: string;
    deletedAt?: string | null;
    nombreSubTipoUsuario: string;
    nombreTipoUsuario: string;
    tipoUsuario?: TipoUsuario;
}