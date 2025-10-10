export interface AdminComentarioDenunciaDTO {
  usuarioDenunciante: string;
  usuarioDenunciado: string;
  comentario: string;
  idComentario: string;
  motivoDenuncia: string;
  fechaDenuncia: string;
}

export interface AdminComentariosDTO {
  denuncias: AdminComentarioDenunciaDTO[];
}
