
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import Swal from 'sweetalert2';

import { DataTableComponent, TableColumn, TableAction } from '../../../components/data-table/data-table.component';
import { Filter, FiltersComponent } from '../../../components/filters/filters.component';
import { PaginationComponent } from "../../../components/pagination/pagination.component";
import { SearchBarComponent } from "../../../components/search-bar/search-bar.component";
import { FormsModule } from '@angular/forms';
import { FormInputComponent, FormButtonComponent, FormSelectComponent, FormTextComponent } from "../../../components/form/form-components.component";
import { AdminUsuariosService } from '../../../services/panel-admin/admin-usuarios.service';

@Component({
  selector: 'admin-tipos-usuario-page',
  standalone: true,
  imports: [DataTableComponent, PaginationComponent, SearchBarComponent, FiltersComponent, FormInputComponent, FormButtonComponent, FormsModule, FormSelectComponent],
  templateUrl: "./admin-tipos-usuario.component.html",
  styleUrl: "./admin-tipos-usuario.component.css"
})
export class AdminTiposUsuarioPage implements OnInit {

  private readonly adminUsuariosService = inject(AdminUsuariosService);

  tiposUsuario = signal<any[]>([]);

  search = signal('');
  page = signal(1);
  pageSize = 10;

  filters = signal<Filter[]>([
      {
        placeholder: 'Estado',
        value: '',
        options: [
          { value: 'Activo', label: 'Activo' },
          { value: 'De baja', label: 'De baja' }
        ]
      }
    ]);

  columns: TableColumn[] = [
    { key: 'tipoUsuario', label: 'Tipo de usuario' },
    { key: 'cantidadUsuarios', label: 'Cantidad de usuarios' },
    { key: 'fechaAlta', label: 'Fecha de alta' },
    { key: 'estado', label: 'Estado', type: 'badge', width: '100px' },
    { key: 'acciones', label: 'Acciones', type: 'actions', width: '120px' }
  ];

  actions: TableAction[] = [
    { src: 'assets/icons/edit.svg', label: 'Editar', action: 'edit', isButton: false },
  ];

  ngOnInit(): void {
    this.cargarTiposUsuario();
  }

  private cargarTiposUsuario(): void {
    this.adminUsuariosService.obtenerTiposUsuario().subscribe({
      next: (tipos: any[]) => {
        const normalizados = (tipos ?? []).map((tipo: any) => {
          const nombre = (tipo?.nombreTipoUsuario ?? tipo?.tipoUsuario ?? '').toString();
          return {
            ...tipo,
            nombreTipoUsuario: nombre,
            tipoUsuario: nombre
          };
        });

        this.tiposUsuario.set(normalizados);
        this.page.set(1);
      },
      error: (error) => console.error('Error al cargar tipos de usuario', error)
    });
  }

  filteredData = computed(() => {
    const term = this.search().toLowerCase();
    const [estadoFilter] = this.filters();

    return this.tiposUsuario().filter(tipo => {
      const nombreTipo = (tipo?.nombreTipoUsuario ?? tipo?.tipoUsuario ?? '').toString().toLowerCase();
      const matchesSearch =
        !term ||
        nombreTipo.includes(term);

      const matchesEstado =
        !estadoFilter.value || tipo.estado === estadoFilter.value;

      return matchesSearch && matchesEstado;
    });
  });
  ;

  totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredData().length / this.pageSize))
  );

  paginatedData = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return this.filteredData().slice(start, start + this.pageSize);
  });

  onFilters(newFilters: Filter[]) {
    this.filters.set(newFilters);
    this.page.set(1); // resetea pagina al cambiar filtro
  }

  onSearch(term: string) {
    this.search.set(term);
    this.page.set(1);
  }

  onPage(newPage: number) {
    this.page.set(newPage);
  }

  onAction(event: {action: string, item: any}) {
    switch(event.action) {
      case 'edit':
        this.onEditTipoUsuario(event.item);
        break;
    }
  }
  
  showAddTipoUsuarioForm = false;

  showEditTipoUsuarioForm = false;

  showDeleteTipoUsuarioForm = false;

  nuevoTipoUsuario = {
    nombreTipoUsuario: '',
    estado: 'Activo' as 'Activo' | 'De baja'
  };

  estados = [
    { value: 'Activo', label: 'Activo' },
    { value: 'De baja', label: 'De baja' }
  ];

  onAddTipoUsuario() {

    this.nuevoTipoUsuario = {
      nombreTipoUsuario: '',
      estado: 'Activo'
    };

    this.showAddTipoUsuarioForm = true;
  }

  guardarNuevoTipoUsuario() {

    const dtoCrearTipoUsuario = {
      nombreTipoUsuario: this.nuevoTipoUsuario.nombreTipoUsuario,
      subtipos: [this.nuevoTipoUsuario.nombreTipoUsuario].filter(Boolean),
      estado: this.nuevoTipoUsuario.estado,
    };

    this.adminUsuariosService.crearTipoUsuario(dtoCrearTipoUsuario).subscribe({
      next: () => {
        this.cargarTiposUsuario();
        this.showAddTipoUsuarioForm = false;
        Swal.fire({
          icon: 'success',
          title: 'Tipo de usuario creado',
          text: `Se creo el tipo de usuario ${dtoCrearTipoUsuario.nombreTipoUsuario}.`,
          showConfirmButton: false,
          timer: 2000,
          width: '28em'
        });
      },
      error: (error) => {
        const mensaje = this.resolveTipoUsuarioError(error, 'Ocurrio un error al crear el tipo de usuario.');
        Swal.fire({
          icon: 'error',
          title: 'No se pudo crear el tipo de usuario',
          text: mensaje,
          confirmButtonText: 'Aceptar',
          confirmButtonColor: '#C567FF'
        });
      }
    });
  }

  onEditTipoUsuario(tipo: any) {
    this.nuevoTipoUsuario = {
      nombreTipoUsuario: tipo?.nombreTipoUsuario ?? tipo?.tipoUsuario ?? '',
      estado: tipo?.estado ?? 'Activo'
    };

    this.showEditTipoUsuarioForm = true;
  }

  guardarTipoUsuario() {

    const dtoEditarTipoUsuario = {
      nombreTipoUsuario: this.nuevoTipoUsuario.nombreTipoUsuario,
      subtipos: [this.nuevoTipoUsuario.nombreTipoUsuario].filter(Boolean),
      estado: this.nuevoTipoUsuario.estado,
    };

    this.adminUsuariosService.actualizarTipoUsuario(dtoEditarTipoUsuario.nombreTipoUsuario, dtoEditarTipoUsuario).subscribe({
      next: () => {
        this.cargarTiposUsuario();
        this.showEditTipoUsuarioForm = false;
        Swal.fire({
          icon: 'success',
          title: 'Tipo de usuario actualizado',
          text: `Se actualizo el tipo de usuario ${dtoEditarTipoUsuario.nombreTipoUsuario}.`,
          showConfirmButton: false,
          timer: 2000,
          width: '28em'
        });
      },
      error: (error) => {
        const mensaje = this.resolveTipoUsuarioError(error, 'Ocurrio un error al actualizar el tipo de usuario.');
        Swal.fire({
          icon: 'error',
          title: 'No se pudo actualizar el tipo de usuario',
          text: mensaje,
          confirmButtonText: 'Aceptar',
          confirmButtonColor: '#C567FF'
        });
      }
    });
  }

  private resolveTipoUsuarioError(error: unknown, defaultMessage: string): string {
    if (!error) {
      return defaultMessage;
    }

    const maybeHttpError = error as { status?: number; error?: any; message?: string };
    const payload = maybeHttpError?.error ?? maybeHttpError;
    const duplicateMessage = 'El tipo de usuario ya se encuentra en uso.';

    const errorCode = this.extractErrorCode(payload);
    if (errorCode === 'USER_TYPE_ALREADY_EXISTS' || errorCode === 'TIPO_USUARIO_ALREADY_EXISTS' || errorCode === 'TYPE_ALREADY_EXISTS') {
      return duplicateMessage;
    }

    const backendMessage = this.extractBackendMessage(payload);
    if (backendMessage) {
      const normalized = backendMessage.toLowerCase();
      if (normalized.includes('tipo') && normalized.includes('usuario') && normalized.includes('existe')) {
        return duplicateMessage;
      }
      return backendMessage;
    }

    if (typeof maybeHttpError?.message === 'string') {
      const normalized = maybeHttpError.message.toLowerCase();
      if (normalized.includes('tipo') && normalized.includes('usuario') && normalized.includes('existe')) {
        return duplicateMessage;
      }
      return maybeHttpError.message;
    }

    return defaultMessage;
  }

  private extractBackendMessage(payload: unknown): string | undefined {
    if (!payload) {
      return undefined;
    }
    if (typeof payload === 'string') {
      return payload;
    }
    const asRecord = payload as Record<string, unknown>;
    const maybeMessage =
      asRecord['message'] ??
      asRecord['mensaje'] ??
      asRecord['detail'] ??
      asRecord['detalle'] ??
      asRecord['error'];
    return typeof maybeMessage === 'string' ? maybeMessage : undefined;
  }

  private extractErrorCode(payload: unknown): string | undefined {
    if (!payload || typeof payload !== 'object') {
      return undefined;
    }
    const asRecord = payload as Record<string, unknown>;
    const maybeCode = asRecord['code'] ?? asRecord['codigo'] ?? asRecord['errorCode'];
    return typeof maybeCode === 'string' ? maybeCode.toUpperCase() : undefined;
  }
}
