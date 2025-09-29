import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, HostListener, inject, OnInit } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

import { EventoService } from '../../services/evento.service';
import { CdkAutofill } from "@angular/cdk/text-field";
import { AuthService } from '../../core/services/auth.service';
import { ColaboradoresService } from '../../services/colaboradores.service';
import { Usuario } from '../../core/models/usuario.model';
import { NgZone } from '@angular/core';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-publicar-evento',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule],
  templateUrl: './publicar-evento.html',
  styleUrl: './publicar-evento.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})

export class PublicarEvento implements OnInit {
  borradores: any[] = [];
  borradorSeleccionado: any = null;
  currentUserId: string | null = null;
  draftId: string | null = null; // Track current draft ID
  
  // Variables para la búsqueda y gestión de colaboradores
  usuariosBuscados: Usuario[] = [];
  colaboradores: Usuario[] = [];
  mostrarResultados: boolean = false;
  cargandoUsuarios: boolean = false;
  isSaving: boolean = false; // Indicador de estado de guardado
  
  // Getters para la UI
  get colaboradoresCount(): number {
    return this.colaboradores ? this.colaboradores.length : 0;
  }
  
  get searchTerm(): string {
    return this.applyForm.get('usuarioSearch')?.value || '';
  }
  
  get isSearchTermTooShort(): boolean {
    const term = this.searchTerm;
    return term.length > 0 && term.length < 2;
  }
  
  onBorradorSelect(event: Event) {
    const id = (event.target as HTMLSelectElement).value;
    if (!id) {
      this.borradorSeleccionado = null;
      this.draftId = null; // Clear draft ID when no draft is selected
      this.applyForm.reset();
      // También limpiar la lista de colaboradores
      this.colaboradores = [];
      return;
    }
    // Limpiar los colaboradores antes de cargar el nuevo borrador
    this.colaboradores = [];
    console.log('Limpiando lista de colaboradores antes de cargar nuevo borrador');
    
    // Forzar la actualización de la vista después de limpiar los colaboradores
    this.zone.run(() => {
      this.cdr.markForCheck();
      this.cdr.detectChanges();
    });
    
    this.eventoService.getEventoPorId(id).subscribe({
      next: (evento) => {
        console.log('Borrador cargado:', evento);
        this.borradorSeleccionado = evento;
        this.draftId = evento.id; // Store the draft ID for updating
        this.applyForm.patchValue({
          nombreEvento: evento.titulo,
          fecha: evento.fechaHoraEvento ? evento.fechaHoraEvento.substring(0, 10) : '',
          hora: evento.fechaHoraEvento ? evento.fechaHoraEvento.substring(11, 16) : '',
          direccion: evento.ubicacion ? evento.ubicacion : '',
          descripcion: evento.descripcion ? evento.descripcion : ''
        });
        
        // Cargar los colaboradores del borrador seleccionado
        if (evento.colaboradoresIds && evento.colaboradoresIds.length > 0) {
          console.log('Cargando colaboradores del borrador:', evento.colaboradoresIds);
          
          // Para cada ID de colaborador, obtener los datos del usuario
          evento.colaboradoresIds.forEach((userId: string) => {
            this.obtenerDatosColaborador(userId);
          });
        } else {
          console.log('El borrador no tiene colaboradores');
        }
      },
      error: () => Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'No se pudo cargar el borrador',
        timer: 2000,
        showConfirmButton: false
      })
    });
  }

  applyForm = new FormGroup({
    nombreEvento: new FormControl(''),
    hora: new FormControl(''),
    fecha: new FormControl(''),
    direccion: new FormControl(''),
    descripcion: new FormControl(''),
    usuarioSearch: new FormControl('')
  });



  constructor(
    private eventoService: EventoService,
    private authService: AuthService,
    private colaboradoresService: ColaboradoresService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone,
    private elementRef: ElementRef
  ) {}
  
  @HostListener('document:click', ['$event'])
  clickAfuera(event: Event) {
    // Verificar si el clic fue dentro o fuera del componente de búsqueda
    if (this.mostrarResultados && !this.elementRef.nativeElement.querySelector('.search-container').contains(event.target)) {
      this.mostrarResultados = false;
      this.cdr.markForCheck();
    }
  }

  ngOnInit(): void {
    // Debugging
    console.log('Token almacenado:', this.authService.getToken());
    console.log('¿Usuario autenticado?', this.authService.isAuthenticated());
    console.log('Usuario actual:', this.authService.getCurrentUser());
    
    this.currentUserId = this.authService.getCurrentUserId();
    console.log('ID del usuario actual:', this.currentUserId);
    
    // Inicializar los arrays para evitar problemas con referencias nulas
    this.colaboradores = [];
    this.usuariosBuscados = [];
    
    if (!this.currentUserId) {
      // Si no hay usuario logueado, mostramos un mensaje de error
      // comentado para demo
      //this.popupService.show('No se ha detectado un usuario logueado. Por favor inicia sesión para publicar eventos.');
      // No asignamos un ID por defecto; bloqueamos acciones que requieren autenticación.
    }
    
    // Cargar borradores al iniciar el componente
    this.loadDrafts();
    
    // Configurar la búsqueda de usuarios
    this.applyForm.get('usuarioSearch')?.valueChanges
      .pipe(
        debounceTime(300), // esperar 300ms entre cada tecleo
        distinctUntilChanged() // solo si el valor cambió
      )
      .subscribe(value => {
        if (value && value.length >= 2) {
          this.buscarUsuarios(value);
        } else {
          this.usuariosBuscados = [];
          this.mostrarResultados = false;
        }
      });
  }
  
  // Métodos para gestionar la búsqueda y los colaboradores
  // Set para registrar términos de búsqueda en curso y evitar múltiples peticiones simultáneas
  private busquedasEnCurso = new Set<string>();
  
  buscarUsuarios(termino: string): void {
    this.cargandoUsuarios = true;
    this.mostrarResultados = true;
    
    // Verificar que el término tenga al menos 2 caracteres
    if (!termino || termino.length < 2) {
      this.cargandoUsuarios = false;
      return;
    }
    
    // Limpiar el término de búsqueda (eliminar espacios al inicio y final)
    const terminoLimpio = termino.trim();
    
    // Evitar búsquedas duplicadas en paralelo
    if (this.busquedasEnCurso.has(terminoLimpio)) {
      return;
    }
    
    // Registrar esta búsqueda
    this.busquedasEnCurso.add(terminoLimpio);
    
    // Realizar la búsqueda con el servicio optimizado
    this.colaboradoresService.buscarUsuariosPorUsername(terminoLimpio)
      .subscribe({
        next: (usuarios) => {
          // Eliminar del registro de búsquedas en curso
          this.busquedasEnCurso.delete(terminoLimpio);
          
          // Validar que la respuesta sea un array
          if (!Array.isArray(usuarios)) {
            this.usuariosBuscados = [];
            this.cargandoUsuarios = false;
            return;
          }
          
          // Aplicar todos los filtros de una vez para mejor rendimiento
          this.usuariosBuscados = usuarios.filter(usuario => 
            usuario && 
            usuario.id && 
            !this.colaboradores.some(c => c && c.id === usuario.id) &&
            !(this.currentUserId && usuario.id === this.currentUserId)
          );
          
          // Actualizar UI de manera eficiente
          this.zone.run(() => {
            this.cargandoUsuarios = false;
            this.cdr.markForCheck();
          });
        },
        error: (err) => {
          // Eliminar del registro de búsquedas en curso
          this.busquedasEnCurso.delete(terminoLimpio);
          
          // Manejar error silenciosamente sin interrupción para el usuario
          console.error('Error al buscar usuarios:', err.status || err.message);
          this.cargandoUsuarios = false;
          this.usuariosBuscados = [];
          
          // Solo mostrar notificación si es un error grave y no solo de conectividad
          if (err.status !== 0 && err.status !== 404) {
            Swal.fire({
              icon: 'error',
              title: 'Error',
              text: 'No se pudieron cargar los resultados',
              timer: 2000,
              showConfirmButton: false
            });
          }
        },
        complete: () => {
          this.cargandoUsuarios = false;
        }
      });
  }
  
  agregarColaborador(usuario: Usuario): void {
    if (!usuario || !usuario.id) {
      console.error('Intento de agregar usuario inválido:', usuario);
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'No se puede agregar un usuario inválido',
        timer: 2000,
        showConfirmButton: false
      });
      return;
    }
    
    console.log('Agregando colaborador:', usuario);
    
    // Verificar si el usuario ya está en la lista para evitar duplicados
    if (!this.colaboradores.some(c => c && c.id === usuario.id)) {
      // Ejecutar dentro de NgZone para asegurar que Angular detecte los cambios
      this.zone.run(() => {
        console.log('Usuario no está en la lista, agregando...');
        
        // Crear una nueva copia de la lista y del usuario para garantizar que el cambio sea detectado
        const nuevoColaborador = { ...usuario };
        this.colaboradores = [...this.colaboradores, nuevoColaborador];
        console.log('Lista de colaboradores actualizada:', this.colaboradores);
        
        // Forzar la actualización de la vista
        this.cdr.markForCheck();
        this.cdr.detectChanges();
        
        // Limpiar el campo de búsqueda
        this.applyForm.get('usuarioSearch')?.setValue('');
        this.usuariosBuscados = [];
        this.mostrarResultados = false;
        
        // Mostrar mensaje de confirmación
        Swal.fire({
          icon: 'success',
          title: 'Colaborador añadido',
          text: `${usuario.nombreUsuario || usuario.username} agregado como colaborador`,
          timer: 2000,
          showConfirmButton: false
        });
      });
    } else {
      console.log('Usuario ya está en la lista de colaboradores');
    }
  }
  
  quitarColaborador(usuario: Usuario): void {
    if (!usuario || !usuario.id) {
      console.error('Intento de quitar usuario inválido:', usuario);
      return;
    }
    
    console.log('Quitando colaborador:', usuario);
    
    // Crear una nueva lista para garantizar que el cambio sea detectado
    this.colaboradores = this.colaboradores.filter(c => c && c.id !== usuario.id);
    console.log('Lista de colaboradores actualizada:', this.colaboradores);
    
    // Forzar la actualización de la vista
    this.cdr.markForCheck();
    this.cdr.detectChanges();
    
    // Mostrar mensaje de confirmación
    Swal.fire({
      icon: 'info',
      title: 'Colaborador eliminado',
      text: `${usuario.nombreUsuario || usuario.username} eliminado de colaboradores`,
      timer: 2000,
      showConfirmButton: false
    });
  }
  
  // Variable para controlar si se está interactuando con el dropdown
  private isInteractingWithDropdown = false;

  cerrarResultados(): void {
    // Solo cerrar si no se está interactuando con el dropdown
    if (!this.isInteractingWithDropdown) {
      // Usar un timeout corto para permitir que los clics en elementos del dropdown se procesen primero
      setTimeout(() => {
        this.mostrarResultados = false;
        this.cdr.markForCheck();
      }, 150);
    }
    // Resetear la bandera después del timeout del blur
    setTimeout(() => {
      this.isInteractingWithDropdown = false;
    }, 200);
  }
  
  // Método para prevenir el cierre cuando se interactúa con el dropdown
  mantenerAbierto(event: MouseEvent): void {
    // Indicar que se está interactuando con el dropdown
    this.isInteractingWithDropdown = true;
    // Detener la propagación del evento para evitar que se active el blur
    event.stopPropagation();
  }
  
  obtenerDatosColaborador(userId: string): void {
    console.log('Obteniendo datos del colaborador con ID:', userId);
    
    if (!userId || userId.trim() === '') {
      console.error('ID de colaborador inválido o vacío');
      return;
    }
    
    // Guardar referencia al ID del borrador actual para verificar que no haya cambiado durante la carga
    const currentDraftId = this.draftId;
    
    this.colaboradoresService.obtenerUsuarioPorId(userId)
      .subscribe({
        next: (usuario) => {
          console.log('Datos del colaborador recibidos:', usuario);
          
          // Verificar que no haya cambiado el borrador mientras cargábamos el colaborador
          if (this.draftId !== currentDraftId) {
            console.log('El borrador cambió durante la carga del colaborador, ignorando resultados');
            return;
          }
          
          // Verificar que el usuario sea válido y no esté ya en la lista
          if (usuario && usuario.id && !this.colaboradores.some(c => c.id === usuario.id)) {
            // Agregar el usuario a la lista de colaboradores
            this.colaboradores = [...this.colaboradores, usuario];
            console.log('Colaborador añadido a la lista. Lista actualizada:', this.colaboradores);
            
            // Forzar la actualización de la vista
            this.zone.run(() => {
              this.cdr.markForCheck();
              this.cdr.detectChanges();
            });
          } else if (this.colaboradores.some(c => c.id === usuario.id)) {
            console.log('El colaborador ya está en la lista');
          } else {
            console.error('Usuario recibido no válido:', usuario);
          }
        },
        error: (err) => {
          console.error('Error al obtener datos del colaborador:', err);
          // No mostrar mensaje de error al usuario para mejorar la experiencia
          // this.popupService.show('No se pudo cargar la información de un colaborador');
        }
      });
  }

  private loadDrafts(): void {
    if (!this.currentUserId) return;
    
    this.eventoService.getBorradoresPorUsuario(this.currentUserId).subscribe({
      next: (data) => this.borradores = data,
      // comentado para demo
      //error: () => this.popupService.show('No se pudieron cargar los borradores')
    });
  }

  private dialogRef = inject(DialogRef, {optional: true});
  protected closeModal() {
    this.dialogRef?.close();
  }

  guardarComoBorrador() {
    if (!this.currentUserId) {
      Swal.fire({
        icon: 'warning',
        title: 'Acceso restringido',
        text: 'Necesitas iniciar sesión para guardar borradores.',
        timer: 2000,
        showConfirmButton: false
      });
      return; // Cancelar la operación si no hay usuario
    }

    // Indicar que estamos guardando
    this.isSaving = true;
    const form = this.applyForm.value;
    
    // Enhanced date/time handling
    let fechaHoraEvento = null;
    if (form.fecha && form.hora) {
      // If both are present, combine them
      fechaHoraEvento = `${form.fecha}T${form.hora}`;
    } else if (form.fecha) {
      // If only date is present, use noon as default time
      fechaHoraEvento = `${form.fecha}T12:00`;
    } else if (form.hora) {
      // If only time is present, use current date
      const today = new Date().toISOString().split('T')[0];
      fechaHoraEvento = `${today}T${form.hora}`;
    }

    // Verificar que todos los colaboradores sean válidos
    const validColaboradores = this.colaboradores.filter(c => c && c.id);
    
    const eventoDTO = {
      id: this.draftId, // Include ID for updating existing drafts
      titulo: form.nombreEvento,
      fechaHoraEvento: fechaHoraEvento,
      ubicacion: form.direccion ? form.direccion : null,
      descripcion: form.descripcion ? form.descripcion : null,
      idUsuario: this.currentUserId,
      estadoEvento: 'BORRADOR',
      colaboradores: validColaboradores.map(c => c.id) // Incluir solo los IDs de colaboradores válidos
    };
    
    console.log('Guardando borrador con colaboradores:', validColaboradores);
    
    this.eventoService.guardarBorrador(eventoDTO).subscribe({
      next: (response) => {
        // Update the draft ID with the response
        this.draftId = response.id;
        
        // Finalizar indicador de carga y mostrar mensaje de éxito
        this.isSaving = false;
        Swal.fire({
          icon: 'success',
          title: '¡Borrador guardado!',
          text: 'Tu borrador se ha guardado exitosamente',
          timer: 2000,
          showConfirmButton: false
        });
        
        // Refresh the drafts list
        this.loadDrafts();
      },
      error: (err) => {
        // Finalizar indicador de carga
        this.isSaving = false;
        
        let errorMsg = 'Error al guardar borrador, el título es obligatorio';
        if (err && err.error && err.error.message) {
          errorMsg = err.error.message;
        }
        Swal.fire({
          icon: 'error',
          title: 'Error al guardar',
          text: errorMsg
        });
        console.error('Error al guardar borrador:', err);
      }
    });
  }

  submitApplication() {
    if (!this.currentUserId) {
      Swal.fire({
        icon: 'warning',
        title: 'Acceso restringido',
        text: 'Necesitas iniciar sesión para publicar eventos.',
        timer: 2000,
        showConfirmButton: false
      });
      return; // Cancelar la operación si no hay usuario
    }

    // Activar indicador de guardado
    this.isSaving = true;

    const form = this.applyForm.value;
    const { nombreEvento, hora, fecha, direccion, descripcion } = form;
    if (
      nombreEvento && nombreEvento.trim() !== '' &&
      hora && hora.trim() !== '' &&
      fecha && fecha.trim() !== '' &&
      direccion && direccion.trim() !== '' &&
      descripcion && descripcion.trim() !== ''
    ) {
      // Validación de fecha mayor a hoy
      const hoy = new Date();
      const fechaIngresada = new Date(fecha + 'T' + hora);
      if (fechaIngresada <= hoy) {
        this.isSaving = false;
        Swal.fire({
          icon: 'warning',
          title: 'Fecha inválida',
          text: 'La fecha debe ser mayor a la de hoy'
        });
        return;
      }
      
      // Verificar que todos los colaboradores sean válidos
      const validColaboradores = this.colaboradores.filter(c => c && c.id);
      console.log('Publicando evento con colaboradores:', validColaboradores);
      
      // Mapeo de datos para el backend
      const eventoDTO = {
        titulo: nombreEvento,
        fechaHoraEvento: fecha + 'T' + hora, // formato ISO simple
        ubicacion: direccion, // mapeo correcto para el backend
        descripcion: descripcion,
        idUsuario: this.currentUserId,
        estadoEvento: 'PUBLICADO',
        colaboradores: validColaboradores.map(c => c.id) // Incluir solo los IDs de colaboradores válidos
      };
      
      this.eventoService.crearEvento(eventoDTO).subscribe({
        next: () => {
          this.isSaving = false;
          this.closeModal();
          setTimeout(() => {
            Swal.fire({
              icon: 'success',
              title: '¡Evento publicado!',
              text: 'Tu evento ha sido publicado exitosamente',
              timer: 2000,
              showConfirmButton: false
            });
          }, 300);
        },
        error: (err) => {
          this.isSaving = false;
          // Extract error message from response if available
          let errorMsg = 'Error al publicar el evento';
          if (err && err.error && err.error.message) {
            errorMsg = err.error.message;
          }
          Swal.fire({
            icon: 'error',
            title: 'Error al publicar',
            text: errorMsg
          });
          console.error('Error al publicar evento:', err);
        }
      });
    } else {
      this.isSaving = false;
      Swal.fire({
        icon: 'warning',
        title: 'Formulario incompleto',
        text: 'Faltan campos por llenar'
      });
    }
  }
}
