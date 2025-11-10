
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import Swal from 'sweetalert2';

import { DataTableComponent, TableColumn, TableAction } from '../../../components/data-table/data-table.component';
import { SearchBarComponent } from '../../../components/search-bar/search-bar.component';
import { FiltersComponent, Filter } from '../../../components/filters/filters.component';
import { PaginationComponent } from '../../../components/pagination/pagination.component';
import { FormsModule } from '@angular/forms'; 
import { FormInputComponent, FormSelectComponent, FormButtonComponent, FormTextComponent } from "../../../components/form/form-components.component";
import { AdminUsuariosService } from '../../../services/panel-admin/admin-usuarios.service';

interface SelectOption { value: string; label: string; }
type NuevoUsuarioField = 'usuario' | 'nombre' | 'email' | 'password' | 'password2' | 'tipoUsuario';
type EditarUsuarioFieldWithError = 'usuario' | 'email';


@Component({
  selector: 'admin-usuarios-page',
  standalone: true,
  imports: [
    FormsModule,
    SearchBarComponent,
    FiltersComponent,
    DataTableComponent,
    PaginationComponent,
    FormInputComponent,
    FormSelectComponent,
    FormButtonComponent
],
  templateUrl: "./admin-usuarios.component.html",
  styleUrls: ["./admin-usuarios.component.css"]
})
export class AdminUsuariosPage implements OnInit {

  private readonly adminUsuariosService = inject(AdminUsuariosService);

  private readonly tiposUsuarioCatalogo = signal<SelectOption[]>([]);
  tiposUsuario = computed<SelectOption[]>(() => this.tiposUsuarioCatalogo());


  usuarios = signal<any[]>([]);

  search = signal('');
  page = signal(1);
  pageSize = 10;

  private readonly emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  private readonly passwordPatternRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w\s]).+$/;

  private nuevoUsuarioTouched: Record<NuevoUsuarioField, boolean> = {
    usuario: false,
    nombre: false,
    email: false,
    password: false,
    password2: false,
    tipoUsuario: false
  };

  nuevoUsuarioErrores: Record<NuevoUsuarioField, string> = {
    usuario: '',
    nombre: '',
    email: '',
    password: '',
    password2: '',
    tipoUsuario: ''
  };

  editarUsuarioErrores: Record<EditarUsuarioFieldWithError, string> = {
    usuario: '',
    email: ''
  };

  get isNuevoUsuarioFormValid(): boolean {
    return [
      this.isNombreUsuarioValido(this.nuevoUsuario.usuario),
      this.isNombreValido(this.nuevoUsuario.nombre),
      this.isEmailValido(this.nuevoUsuario.email),
      this.isPasswordValida(this.nuevoUsuario.password),
      this.isConfirmacionPasswordValida(this.nuevoUsuario.password2),
      this.isTipoUsuarioValido(this.nuevoUsuario.tipoUsuario)
    ].every(Boolean);
  }

  filters = signal<Filter[]>([
    {
      placeholder: 'Tipo de usuario',
      value: '',
      options: [
        { value: 'Administrador', label: 'Administrador' },
        { value: 'Fan', label: 'Fan' },
        { value: 'Artista', label: 'Artista' },
        { value: 'Establecimiento', label: 'Establecimiento' }
      ]
    },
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
    { key: 'nombre', label: 'Nombre'},
    { key: 'nombreUsuario', label: 'Nombre de usuario'},
    { key: 'email', label: 'Email'},
    { key: 'tipoUsuario', label: 'Tipo de usuario'},
    { key: 'estado', label: 'Estado', type: 'badge', width: '90px' },
    { key: 'acciones', label: 'Acciones', type: 'actions', width: '120px' }
  ];

  actions: TableAction[] = [
  { src: '/assets/icons/edit.svg', label: 'Editar', action: 'edit', isButton: false },
  ];


  ngOnInit(): void {
    this.cargarUsuarios();
    this.cargarTiposUsuario();
  }

  private cargarUsuarios(): void {
    this.adminUsuariosService.obtenerUsuarios().subscribe({
      next: (usuarios: any[]) => {
        this.usuarios.set(usuarios ?? []);
        this.page.set(1);
      },
      error: (error) => console.error('Error al cargar usuarios', error)
    });
  }

  private cargarTiposUsuario(): void {
    this.adminUsuariosService.obtenerTiposUsuario().subscribe({
      next: (tipos: any[]) => {
        const catalogo: SelectOption[] = (tipos ?? []).map((tipo: any) => {
          const nombre = (tipo?.nombreTipoUsuario ?? tipo?.tipoUsuario ?? '').toString();
          return {
            value: nombre,
            label: nombre
          };
        });

        this.tiposUsuarioCatalogo.set(catalogo);

        const [tipoFilter, estadoFilter] = this.filters();
        const updatedTipoOptions = catalogo.map(({ value, label }) => ({ value, label }));
        const selectedTipo = tipoFilter?.value ?? '';
        const tipoValue = updatedTipoOptions.some(option => option.value === selectedTipo) ? selectedTipo : '';

        const tipoFilterActual = tipoFilter ?? { placeholder: 'Tipo de usuario', value: '', options: [] };
        const estadoFilterActual = estadoFilter ?? { placeholder: 'Estado', value: '', options: this.estado };

        this.filters.set([
          { ...tipoFilterActual, value: tipoValue, options: updatedTipoOptions },
          { ...estadoFilterActual },
        ]);

        this.nuevoUsuario.subtipoUsuario = this.nuevoUsuario.tipoUsuario || '';
        this.editarUsuario.subtipoUsuario = this.editarUsuario.tipoUsuario || '';
      },
      error: (error) => console.error('Error al cargar tipos de usuario', error)
    });
  }

  filteredData = computed(() => {
    const term = this.search().toLowerCase();
    const [tipoUsuarioFilter, estadoFilter] = this.filters();

    return this.usuarios().filter(u => {
      const matchesSearch =
        (u.nombre ?? '').toLowerCase().includes(term) ||
        (u.nombreUsuario ?? '').toLowerCase().includes(term) ||
        (u.email ?? '').toLowerCase().includes(term);

      const matchesTipo =
        !tipoUsuarioFilter.value || u.tipoUsuario === tipoUsuarioFilter.value;

      const matchesEstado =
        !estadoFilter.value || u.estado === estadoFilter.value;

      return matchesSearch && matchesTipo && matchesEstado;
    });
  });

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
        this.onEditUser(event.item);
        break;
    }
  }

  showAddUserForm = false;

  showEditUserForm = false;

  nuevoUsuario = {
    usuario: '',
    nombre: '',
    email: '',
    tipoUsuario: '',
    subtipoUsuario: '',
    password: '',
    password2: '',
    estado: 'Activo'
  };

  editarUsuario = {
    usuario: '',
    nombre: '',
    email: '',
    tipoUsuario: '',
    subtipoUsuario: '',
    estado: ''
  };



  estado = [
    { value: 'Activo', label: 'Activo' },
    { value: 'De baja', label: 'De baja' }
  ];
  
  onTipoUsuarioChangeNuevo(tipo: string): void {
    this.nuevoUsuario.tipoUsuario = tipo;
    this.nuevoUsuario.subtipoUsuario = tipo;
    this.onNuevoUsuarioInput('tipoUsuario');
  }

  onTipoUsuarioChangeEditar(tipo: string): void {
    this.editarUsuario.tipoUsuario = tipo;
    this.editarUsuario.subtipoUsuario = tipo;
  }

  onAddUser() {

    this.nuevoUsuario = {
      usuario: '',
      nombre: '',
      email: '',
      tipoUsuario: '',
      subtipoUsuario: '',
      password: '',
      password2: '',
      estado: 'Activo'
    };

    this.resetNuevoUsuarioValidation();
    this.showAddUserForm = true;

  }
  
  guardarNuevoUsuario() {
    if (!this.isNuevoUsuarioFormValid) {
      this.markAllNuevoUsuarioFieldsTouched();
      this.validateAllNuevoUsuarioFields();
      return;
    }

    const subtipo = this.nuevoUsuario.tipoUsuario;
    const dtoCrearUsuario = {
      usuario: this.nuevoUsuario.usuario.trim(),
      nombre: this.nuevoUsuario.nombre.trim(),
      email: this.nuevoUsuario.email.trim(),
      tipoUsuario: this.nuevoUsuario.tipoUsuario,
      subtipoUsuario: subtipo,
      password: this.nuevoUsuario.password,
      estado: this.nuevoUsuario.estado
    };

    this.adminUsuariosService.crearUsuario(dtoCrearUsuario).subscribe({
      next: () => {
        this.cargarUsuarios();
        this.cancelarNuevoUsuario();
        Swal.fire({
          icon: 'success',
          title: 'Se ha añadido un usuario exitosamente',
          timer: 2000,
          showConfirmButton: false
        });
      },
      error: (error) => {
        const mensaje = this.resolveUsuarioError(error, 'Ocurrió un error al crear el usuario.');
        Swal.fire({
          icon: 'error',
          title: 'No se pudo crear el usuario',
          text: mensaje,
          confirmButtonText: 'Aceptar'
        });
      }
    });
  }

  onEditUser(user: any) {
    this.resetEditarUsuarioErrors();

    this.editarUsuario.usuario = user.nombreUsuario;
    this.editarUsuario.nombre = user.nombre;
    this.editarUsuario.email = user.email;
    this.editarUsuario.tipoUsuario = user.tipoUsuario;
    this.editarUsuario.subtipoUsuario = user.tipoUsuario || '';
    this.editarUsuario.estado = user.estado;

    this.showEditUserForm = true;
    
  }

  guardarUsuario() {
    this.resetEditarUsuarioErrors();

    const subtipo = this.editarUsuario.tipoUsuario;
    const dtoEditarUsuario = {
      usuario: this.editarUsuario.usuario,
      nombre: this.editarUsuario.nombre,
      email: this.editarUsuario.email,
      tipoUsuario: this.editarUsuario.tipoUsuario,
      subtipoUsuario: subtipo,
      estado: this.editarUsuario.estado
    };

    this.adminUsuariosService.actualizarUsuario(dtoEditarUsuario.email, dtoEditarUsuario).subscribe({
      next: () => {
        this.cargarUsuarios();
        this.showEditUserForm = false;
        Swal.fire({
          icon: 'success',
          title: 'Se ha actualizado el usuario exitosamente',
          timer: 2000,
          showConfirmButton: false
        });
      },
      error: (error) => {
        const field = this.resolveEditarUsuarioFieldError(error);
        let mensaje = this.resolveUsuarioError(error, 'Ocurrio un error al actualizar el usuario.');

        if (field === 'email') {
          mensaje = 'El email ya se encuentra en uso.';
        } else if (field === 'usuario') {
          mensaje = 'El nombre de usuario ya se encuentra en uso.';
        }

        if (field) {
          this.editarUsuarioErrores[field] = mensaje;
        }

        Swal.fire({
          icon: 'error',
          title: 'No se pudo actualizar el usuario',
          text: mensaje,
          confirmButtonText: 'Aceptar'
        });
      }
    });
  }

  cancelarNuevoUsuario(): void {
    this.showAddUserForm = false;
    this.resetNuevoUsuarioValidation();
  }

  private resetEditarUsuarioErrors(): void {
    (Object.keys(this.editarUsuarioErrores) as EditarUsuarioFieldWithError[]).forEach((field) => {
      this.editarUsuarioErrores[field] = '';
    });
  }

  onNuevoUsuarioInput(field: NuevoUsuarioField): void {
    this.nuevoUsuarioTouched[field] = true;
    this.validateNuevoUsuarioField(field);
    if (field === 'password') {
      this.validateNuevoUsuarioField('password2');
    }
  }

  shouldShowNuevoUsuarioError(field: NuevoUsuarioField): boolean {
    return this.nuevoUsuarioTouched[field] && !!this.nuevoUsuarioErrores[field];
  }

  onEditarUsuarioInput(field: EditarUsuarioFieldWithError): void {
    this.editarUsuarioErrores[field] = '';
  }

  shouldShowEditarUsuarioError(field: EditarUsuarioFieldWithError): boolean {
    return !!this.editarUsuarioErrores[field];
  }

  private resetNuevoUsuarioValidation(): void {
    (Object.keys(this.nuevoUsuarioTouched) as NuevoUsuarioField[]).forEach((field) => {
      this.nuevoUsuarioTouched[field] = false;
      this.nuevoUsuarioErrores[field] = '';
    });
  }

  private validateAllNuevoUsuarioFields(): void {
    (Object.keys(this.nuevoUsuarioErrores) as NuevoUsuarioField[]).forEach((field) => {
      this.validateNuevoUsuarioField(field);
    });
  }

  private validateNuevoUsuarioField(field: NuevoUsuarioField): void {
    switch (field) {
      case 'usuario':
        this.nuevoUsuarioErrores.usuario = this.isNombreUsuarioValido(this.nuevoUsuario.usuario)
          ? ''
          : 'El nombre de usuario debe tener al menos 3 caracteres.';
        break;
      case 'nombre':
        this.nuevoUsuarioErrores.nombre = this.isNombreValido(this.nuevoUsuario.nombre)
          ? ''
          : 'El nombre debe tener al menos 3 caracteres.';
        break;
      case 'email': {
        const email = this.nuevoUsuario.email.trim();
        this.nuevoUsuarioErrores.email = email && this.isEmailValido(email)
          ? ''
          : 'Formato de email inválido. Ejemplo: usuario@ejemplo.com';
        break;
      }
      case 'password': {
        const password = this.nuevoUsuario.password || '';
        const mensajes = this.obtenerErroresPassword(password);
        this.nuevoUsuarioErrores.password = mensajes.join('\n');
        break;
      }
      case 'password2': {
        const confirmacion = this.nuevoUsuario.password2 || '';
        if (!confirmacion) {
          this.nuevoUsuarioErrores.password2 = 'Debes repetir la contraseña.';
        } else if (confirmacion !== (this.nuevoUsuario.password || '')) {
          this.nuevoUsuarioErrores.password2 = 'Las contraseñas no coinciden.';
        } else {
          this.nuevoUsuarioErrores.password2 = '';
        }
        break;
      }
      case 'tipoUsuario':
        this.nuevoUsuarioErrores.tipoUsuario = this.isTipoUsuarioValido(this.nuevoUsuario.tipoUsuario)
          ? ''
          : 'Selecciona un tipo de usuario.';
        break;
    }
  }

  private markAllNuevoUsuarioFieldsTouched(): void {
    (Object.keys(this.nuevoUsuarioTouched) as NuevoUsuarioField[]).forEach((field) => {
      this.nuevoUsuarioTouched[field] = true;
    });
  }

  private isNombreUsuarioValido(value: string): boolean {
    return value.trim().length >= 3;
  }

  private isNombreValido(value: string): boolean {
    return value.trim().length >= 3;
  }

  private isEmailValido(value: string): boolean {
    return this.emailRegex.test(value.trim());
  }

  private isPasswordValida(value: string): boolean {
    return this.obtenerErroresPassword(value || '').length === 0;
  }

  private isConfirmacionPasswordValida(value: string): boolean {
    return !!value && value === (this.nuevoUsuario.password || '');
  }

  private isTipoUsuarioValido(value: string): boolean {
    return value.trim().length > 0;
  }

  private obtenerErroresPassword(password: string): string[] {
    const errores: string[] = [];
    if (!password || password.length < 8) {
      errores.push('La contraseña debe tener al menos 8 caracteres.');
    }
    if (!this.passwordPatternRegex.test(password || '')) {
      errores.push('La contraseña debe incluir al menos una letra mayúscula, una minúscula, un número y un carácter especial.');
    }
    return errores;
  }

  private resolveEditarUsuarioFieldError(error: unknown): EditarUsuarioFieldWithError | undefined {
    if (!error) {
      return undefined;
    }

    const maybeHttpError = error as { status?: number; error?: any; message?: string };
    const payload = maybeHttpError?.error ?? maybeHttpError;

    const errorCode = this.extractErrorCode(payload);
    if (errorCode === 'EMAIL_ALREADY_EXISTS') {
      return 'email';
    }
    if (errorCode === 'USERNAME_ALREADY_EXISTS' || errorCode === 'USER_ALREADY_EXISTS') {
      return 'usuario';
    }

    const backendMessage = this.extractBackendMessage(payload);
    if (backendMessage) {
      const normalized = backendMessage.toLowerCase();
      if (normalized.includes('correo') || normalized.includes('email')) {
        return 'email';
      }
      if (normalized.includes('usuario')) {
        return 'usuario';
      }
    }

    if (typeof maybeHttpError?.message === 'string') {
      const normalized = maybeHttpError.message.toLowerCase();
      if (normalized.includes('correo') || normalized.includes('email')) {
        return 'email';
      }
      if (normalized.includes('usuario')) {
        return 'usuario';
      }
    }

    return undefined;
  }

  private resolveUsuarioError(error: unknown, defaultMessage: string): string {
    if (!error) {
      return defaultMessage;
    }

    const maybeHttpError = error as { status?: number; error?: any; message?: string };
    const payload = maybeHttpError?.error ?? maybeHttpError;

    const errorCode = this.extractErrorCode(payload);
    if (errorCode === 'EMAIL_ALREADY_EXISTS') {
      return 'El email ya está registrado.';
    }
    if (errorCode === 'USERNAME_ALREADY_EXISTS' || errorCode === 'USER_ALREADY_EXISTS') {
      return 'El usuario ya está registrado.';
    }

    const backendMessage = this.extractBackendMessage(payload);
    if (backendMessage) {
      const normalized = backendMessage.toLowerCase();
      if (normalized.includes('correo') || normalized.includes('email')) {
        return 'El email ya está registrado.';
      }
      if (normalized.includes('usuario')) {
        return 'El usuario ya está registrado.';
      }
      return backendMessage;
    }

    if (maybeHttpError?.status === 409) {
      return 'El usuario o el email ya están registrados.';
    }

    if (maybeHttpError?.message) {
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





