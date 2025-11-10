import { Component, computed, inject, signal } from '@angular/core';
import Swal from 'sweetalert2';

import { DataTableComponent, TableColumn, TableAction } from '../../../components/data-table/data-table.component';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { CommentsService } from '../../../services/comments.service';
import { DenunciasService } from '../../../services/panel-admin/denuncias.service';
import { firstValueFrom } from 'rxjs';
import { AdminComentarioDenunciaDTO } from './admin-comentarios.dto';

@Component({
  selector: 'admin-comentarios-page',
  standalone: true,
  imports: [DataTableComponent, PaginationComponent],
  templateUrl: './admin-comentarios.component.html',
  styleUrls: ['./admin-comentarios.component.css']
})
export class AdminComentariosPage {
  private readonly pageSize = 8;
  private readonly commentsService = inject(CommentsService);
  private readonly denunciasService = inject(DenunciasService);

  private readonly denunciasSource = signal<AdminComentarioDenunciaDTO[]>([]);

  readonly page = signal(1);

  readonly columns: TableColumn[] = [
    { key: 'usuarioDenunciante', label: 'Usuario denunciante', width: '200px' },
    { key: 'usuarioDenunciado', label: 'Usuario denunciado', width: '200px' },
    { key: 'comentario', label: 'Comentario' },
    { key: 'motivoDenuncia', label: 'Motivo de denuncia' },
    { key: 'fechaDenuncia', label: 'Fecha de denuncia', width: '160px' },
    { key: 'acciones', label: 'Resolver', type: 'actions', width: '160px' }
  ];

  readonly actions: TableAction[] = [
    { label: 'Resolver', action: 'resolve', isButton: true }
  ];

  readonly paginatedDenuncias = computed(() => {
    const currentPage = this.page();
    const data = this.denunciasSource();
    const start = (currentPage - 1) * this.pageSize;
    return data.slice(start, start + this.pageSize);
  });

  readonly totalPages = computed(() => {
    const total = this.denunciasSource().length;
    return total > 0 ? Math.ceil(total / this.pageSize) : 1;
  });

  ngOnInit(): void {
    this.cargarDenuncias();
  }

  private cargarDenuncias(): void {
    this.denunciasService.obtenerDenuncias().subscribe({
      next: (response) => {
        const denuncias = Array.isArray(response?.denuncias) ? response.denuncias : [];
        this.denunciasSource.set(denuncias);
        this.page.set(1);
      },
      error: (error) => {
        console.error('Error al cargar denuncias', error);
        this.denunciasSource.set([]);
        this.page.set(1);
      }
    });
  }

  onAction(event: { action: string; item: AdminComentarioDenunciaDTO }): void {
    if (!event?.action) {
      return;
    }

    switch (event.action) {
      case 'resolve':
        void this.resolveDenuncia(event.item);
        break;
      default:
        break;
    }
  }

  onPageChange(page: number): void {
    if (page >= 1 && page <= this.totalPages()) {
      this.page.set(page);
    }
  }

  private async resolveDenuncia(denuncia: AdminComentarioDenunciaDTO): Promise<void> {
    const result = await Swal.fire({
      title: '¿Cómo desea resolver la denuncia?',
      icon: 'question',
      showDenyButton: true,
      confirmButtonText: 'Eliminar Comentario',
      denyButtonText: 'Rechazar denuncia',
      confirmButtonColor: '#C567FF',
      denyButtonColor: '#2C2048',
      background: '#261C38',
      color: '#ffffff'
    });

    if (result.isConfirmed) {
      await this.eliminarComentario(denuncia);
      return;
    }

    if (result.isDenied) {
      await this.rechazarDenuncia(denuncia);
    }
  }

  private async eliminarComentario(denuncia: AdminComentarioDenunciaDTO): Promise<void> {
    try {
      await firstValueFrom(this.commentsService.eliminarComentario(denuncia.idComentario));
      this.denunciasSource.update((denuncias) => denuncias.filter((item) => item !== denuncia));
      this.ensureValidPage();

      await Swal.fire({
        icon: 'success',
        title: 'Comentario eliminado',
        text: `Se eliminara el comentario de ${denuncia.usuarioDenunciado}.`,
        background: '#261C38',
        color: '#ffffff',
        confirmButtonText: 'Aceptar',
        confirmButtonColor: '#C567FF'
      });
    } catch (error) {
      await Swal.fire({
        icon: 'error',
        title: 'No se pudo eliminar el comentario',
        text: this.resolveErrorMessage(error),
        background: '#261C38',
        color: '#ffffff',
        confirmButtonText: 'Aceptar',
        confirmButtonColor: '#C567FF'
      });
    }
  }

  private async rechazarDenuncia(denuncia: AdminComentarioDenunciaDTO): Promise<void> {
    try {
      await firstValueFrom(this.denunciasService.rechazarDenuncia(denuncia.idComentario));
      this.denunciasSource.update((denuncias) => denuncias.filter((item) => item !== denuncia));
      this.ensureValidPage();

      await Swal.fire({
        icon: 'info',
        title: 'Denuncia rechazada',
        text: `La denuncia de ${denuncia.usuarioDenunciante} fue rechazada.`,
        background: '#261C38',
        color: '#ffffff',
        confirmButtonText: 'Aceptar',
        confirmButtonColor: '#C567FF'
      });
    } catch (error) {
      await Swal.fire({
        icon: 'error',
        title: 'No se pudo rechazar la denuncia',
        text: this.resolveErrorMessage(error),
        background: '#261C38',
        color: '#ffffff',
        confirmButtonText: 'Aceptar',
        confirmButtonColor: '#C567FF'
      });
    }
  }

  private resolveErrorMessage(error: unknown): string {
    if (!error) {
      return 'Error desconocido.';
    }

    if (typeof error === 'string') {
      return error;
    }

    if (error instanceof Error && error.message) {
      return error.message;
    }

    const maybeHttpError = error as { error?: { message?: string; error?: string }; message?: string };
    if (maybeHttpError?.error?.message) {
      return String(maybeHttpError.error.message);
    }

    if (maybeHttpError?.error?.error) {
      return String(maybeHttpError.error.error);
    }

    if (maybeHttpError?.message) {
      return String(maybeHttpError.message);
    }

    return 'Error desconocido.';
  }

  private ensureValidPage(): void {
    const totalItems = this.denunciasSource().length;
    const totalPages = totalItems > 0 ? Math.ceil(totalItems / this.pageSize) : 1;
    if (this.page() > totalPages) {
      this.page.set(totalPages);
    }
  }
}
