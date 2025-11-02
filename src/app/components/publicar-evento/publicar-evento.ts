import { DialogRef, DIALOG_DATA } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, HostListener, inject, OnInit, Inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { HttpEventType } from '@angular/common/http';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';

import { EventoService } from '../../services/evento.service';
import { CalendarioService } from '../../services/calendario.service';
import { CdkAutofill } from "@angular/cdk/text-field";
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { ColaboradoresService } from '../../services/colaboradores.service';
import { ArchivoEventoService, ImagenEvento } from '../../services/archivo-evento.service';
import { Usuario } from '../../core/models/usuario.model';
import { NgZone } from '@angular/core';
import Swal from 'sweetalert2';
import { ImageDisplayComponent } from '../image-display/image-display.component';
import { FechaBloqueadaResponseDTO } from '../../core/models/calendario.model';

@Component({
  selector: 'app-publicar-evento',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule, ImageDisplayComponent],
  templateUrl: './publicar-evento.html',
  styleUrls: ['./publicar-evento.scss', './imagen-modal.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})

export class PublicarEvento implements OnInit {
  borradores: any[] = [];
  borradorSeleccionado: any = null;
  currentUserId: string | null = null;
  draftId: string | null = null; // Track current draft ID
  isPublishedEdit: boolean = false; // Flag to indicate if we're editing a published event
  
  // Variables para la búsqueda y gestión de colaboradores
  usuariosBuscados: Usuario[] = [];
  colaboradores: Usuario[] = [];
  mostrarResultados: boolean = false;
  cargandoUsuarios: boolean = false;
  isSaving: boolean = false; // Indicador de estado de guardado
  
  // Variables para gestión de imágenes
  imagenes: {file?: File, url?: string, preview?: string, id?: string, loadError?: boolean, safeUrl?: SafeUrl}[] = [];
  imagenesGuardadas: ImagenEvento[] = [];
  mostrarModalImagen: boolean = false;
  isDragging: boolean = false;
  uploadProgress: number = 0;
  isUploading: boolean = false;
  
  // Variables para validaciones de conflictos
  fechasBloqueadas: FechaBloqueadaResponseDTO[] = [];
  eventosPublicados: any[] = [];
  calendarioCompleto: any = null;
  calendarioId: string | null = null;
  hasConflicts: boolean = false;
  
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
      // También limpiar la lista de colaboradores e imágenes
      this.colaboradores = [];
      this.imagenes = [];
      this.imagenesGuardadas = [];
      return;
    }
    // Limpiar los colaboradores antes de cargar el nuevo borrador
    this.colaboradores = [];
    this.imagenes = [];
    this.imagenesGuardadas = [];
    console.log('Limpiando lista de colaboradores e imágenes antes de cargar nuevo borrador');
    
    // Forzar la actualización de la vista después de limpiar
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
        
        // Cargar las imágenes del evento
        if (this.draftId) {
          this.archivoEventoService.getImagenesEvento(this.draftId).subscribe({
            next: (imagenes) => {
              console.log('Imágenes cargadas:', imagenes);
              this.imagenesGuardadas = imagenes;
              
              // Convertir las imágenes guardadas al formato usado en el componente
              this.imagenesGuardadas.forEach(img => {
                // Debugging información completa de la imagen
                console.log('Imagen cargada del borrador:', JSON.stringify(img));
                
                // Corregir dobles slashes en la ruta (excepto después del protocolo)
                let urlCorregida = img.url;
                if (img.url && img.url.includes('//')) {
                  urlCorregida = img.url.replace(/(https?:\/\/)|(\/\/+)/g, function(match, protocol) {
                    return protocol || '/';
                  });
                  console.log('URL original en borrador:', img.url);
                  console.log('URL corregida en borrador:', urlCorregida);
                }
                
                // Crear una URL segura
                const safeUrl = this.getSafeUrl(urlCorregida);
                
                // Usar la URL corregida
                this.imagenes.push({
                  id: img.id,
                  url: urlCorregida,
                  preview: urlCorregida,
                  safeUrl: safeUrl
                });
              });
              
              this.cdr.markForCheck();
            },
            error: (err) => {
              console.error('Error al cargar imágenes:', err);
            }
          });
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
  
  // Variables para mostrar errores de validación
  formSubmitted = false;
  camposRequeridos = ['nombreEvento', 'fecha', 'hora', 'direccion', 'descripcion'];



  constructor(
    private eventoService: EventoService,
    private calendarioService: CalendarioService,
    private authService: AuthService,
    private colaboradoresService: ColaboradoresService,
    private archivoEventoService: ArchivoEventoService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone,
    private elementRef: ElementRef,
    private sanitizer: DomSanitizer,
    @Inject(DIALOG_DATA) public data: { draftId?: string, isPublishedEdit?: boolean } = {}
  ) {}
  
  @HostListener('document:click', ['$event'])
  clickAfuera(event: Event) {
    // Verificar si el clic fue dentro o fuera del componente de búsqueda
    if (this.mostrarResultados && !this.elementRef.nativeElement.querySelector('.search-container').contains(event.target)) {
      this.mostrarResultados = false;
      this.cdr.markForCheck();
    }
  }

  // Método para cargar un borrador directamente por ID (usado cuando se edita desde el modal)
  cargarBorradorDirecto(id: string): void {
    // Limpiar los colaboradores e imágenes antes de cargar el borrador
    this.colaboradores = [];
    this.imagenes = [];
    this.imagenesGuardadas = [];
    
    // Forzar la actualización de la vista después de limpiar
    this.zone.run(() => {
      this.cdr.markForCheck();
      this.cdr.detectChanges();
    });
    
    this.eventoService.getEventoPorId(id).subscribe({
      next: (evento) => {
        console.log('Borrador cargado directamente:', evento);
        this.borradorSeleccionado = evento;
        this.draftId = evento.id;
        
        this.applyForm.patchValue({
          nombreEvento: evento.titulo,
          fecha: evento.fechaHoraEvento ? evento.fechaHoraEvento.substring(0, 10) : '',
          hora: evento.fechaHoraEvento ? evento.fechaHoraEvento.substring(11, 16) : '',
          direccion: evento.ubicacion ? evento.ubicacion : '',
          descripcion: evento.descripcion ? evento.descripcion : ''
        });
        
        // Cargar los colaboradores del borrador
        if (evento.colaboradoresIds && evento.colaboradoresIds.length > 0) {
          console.log('Cargando colaboradores del borrador:', evento.colaboradoresIds);
          
          evento.colaboradoresIds.forEach((userId: string) => {
            this.obtenerDatosColaborador(userId);
          });
        }
        
        // Cargar las imágenes del evento
        if (this.draftId) {
          this.archivoEventoService.getImagenesEvento(this.draftId).subscribe({
            next: (imagenes) => {
              console.log('Imágenes cargadas:', imagenes);
              this.imagenesGuardadas = imagenes;
              
              this.imagenesGuardadas.forEach(img => {
                let urlCorregida = img.url;
                if (img.url && img.url.includes('//')) {
                  urlCorregida = img.url.replace(/(https?:\/\/)|(\/\/+)/g, function(match, protocol) {
                    return protocol || '/';
                  });
                }
                
                const safeUrl = this.getSafeUrl(urlCorregida);
                
                this.imagenes.push({
                  id: img.id,
                  url: urlCorregida,
                  preview: urlCorregida,
                  safeUrl: safeUrl
                });
              });
              
              this.cdr.markForCheck();
            },
            error: (err) => {
              console.error('Error al cargar imágenes:', err);
            }
          });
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
  
  ngOnInit(): void {
    // Debugging
    console.log('Token almacenado:', this.authService.getToken());
    console.log('¿Usuario autenticado?', this.authService.isAuthenticated());
    
    // Obtener el calendario ID del usuario actual
    this.currentUserId = this.authService.getCurrentUserId();
    console.log('ID del usuario actual:', this.currentUserId);
    
    if (this.currentUserId) {
      // Obtener el calendario del usuario para validaciones
      this.cargarDatosCalendario();
    }
    
    // If a draft ID or published event ID was provided, load it directly
    if (this.data && this.data.draftId) {
      this.draftId = this.data.draftId;
      // Check if we're editing a published event
      if (this.data.isPublishedEdit) {
        this.isPublishedEdit = true;
      }
      this.cargarBorradorDirecto(this.draftId);
    }
    console.log('Usuario actual:', this.authService.getCurrentUser());
    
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
      
    // Agregar validaciones de conflicto en tiempo real
    this.applyForm.get('fecha')?.valueChanges.subscribe(() => {
      this.validateConflicts();
    });
    
    this.applyForm.get('hora')?.valueChanges.subscribe(() => {
      this.validateConflicts();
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
    this.formSubmitted = false; // Reset el estado de validación al cerrar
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
    console.log('Iniciando submitApplication...');
    
    // Marcar el formulario como enviado para mostrar mensajes de validación
    this.formSubmitted = true;
    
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
    
    // Verificar que todos los campos requeridos estén completos
    const camposFaltantes = this.camposRequeridos.filter(campo => 
      !this.applyForm.get(campo)?.value
    );
    
    if (camposFaltantes.length > 0) {
      console.log('Campos faltantes:', camposFaltantes);
      // No mostramos alerta, los mensajes de error aparecerán debajo de cada campo
      return;
    }

    // Verificar errores de conflicto antes de proceder
    const fechaControl = this.applyForm.get('fecha');
    const horaControl = this.applyForm.get('hora');
    
    console.log('Verificando errores de formulario...');
    console.log('Errores en fecha:', fechaControl?.errors);
    console.log('Errores en hora:', horaControl?.errors);
    
    // Ejecutar validación de conflictos una vez más para asegurar
    this.validateConflicts();
    
    // Verificar si hay errores de conflicto
    if (fechaControl?.errors?.['fechaBloqueada']) {
      console.log('Bloqueando envío: fecha bloqueada detectada');
      Swal.fire({
        icon: 'error',
        title: 'Fecha bloqueada',
        text: 'No puedes crear un evento en una fecha/hora que has bloqueado en tu calendario.',
        confirmButtonText: 'Entendido'
      });
      return;
    }
    
    if (fechaControl?.errors?.['eventoExistente']) {
      console.log('Bloqueando envío: evento existente detectado');
      Swal.fire({
        icon: 'error',
        title: 'Conflicto de eventos',
        text: 'Ya tienes un evento programado en esta fecha/hora. Por favor, elige una fecha/hora diferente.',
        confirmButtonText: 'Entendido'
      });
      return;
    }
    
    console.log('No hay conflictos, procediendo con el envío...');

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
          text: 'La fecha debe ser posterior a la de hoy'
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
      
      // Si estamos editando un evento publicado, usamos actualizar en lugar de crear
      if (this.isPublishedEdit && this.draftId) {
        console.log('Actualizando evento publicado:', this.draftId);
        this.eventoService.actualizarEvento(this.draftId, eventoDTO).subscribe({
          next: (response) => {
            const eventoActualizadoId = response.id;
            console.log('Evento actualizado con ID:', eventoActualizadoId);
            
            // Procesar imágenes si hay
            if (this.imagenes.length > 0) {
              console.log('Procesando imágenes para el evento actualizado:', this.imagenes.length);
              
              const procesarImagenes = async () => {
                try {
                  // Variables para el seguimiento de operaciones
                  const promesas: Promise<any>[] = [];
                  
                  // Filtrar y subir las nuevas imágenes (con archivo File)
                  const imagenesNuevas = this.imagenes
                    .filter(img => img.file)
                    .map(img => img.file as File);
                  
                  if (imagenesNuevas.length > 0) {
                    console.log(`Subiendo ${imagenesNuevas.length} imágenes nuevas al evento actualizado`);
                    promesas.push(
                      this.archivoEventoService.uploadImagenes(eventoActualizadoId, imagenesNuevas).toPromise()
                        .then(imagenes => console.log(`${imagenes?.length || 0} imágenes nuevas subidas al evento actualizado`))
                        .catch(err => console.error('Error al subir imágenes nuevas:', err))
                    );
                  }
                  
                  // Esperar a que todas las operaciones de imágenes se completen
                  await Promise.all(promesas);
                  console.log('Todas las operaciones de imágenes completadas');
                  
                  // Finalizar la publicación
                  this.finalizarPublicacion();
                } catch (error) {
                  console.error('Error general al procesar imágenes:', error);
                  // Aún así finalizamos la publicación
                  this.finalizarPublicacion();
                }
              };
              
              // Ejecutar el proceso de imágenes
              procesarImagenes();
            } else {
              // No hay imágenes que transferir
              this.finalizarPublicacion();
            }
          },
          error: (err) => {
            this.isSaving = false;
            // Extract error message from response if available
            let errorMsg = 'Error al actualizar';
            if (err && err.error && err.error.message) {
              errorMsg = err.error.message;
            }
            Swal.fire({
              icon: 'error',
              title: 'Error al actualizar',
              text: errorMsg
            });
            console.error('Error al actualizar evento:', err);
          }
        });
      } else {
        // Crear nuevo evento
        this.eventoService.crearEvento(eventoDTO).subscribe({
        next: (response) => {
          const nuevoEventoId = response.id;
          console.log('Evento publicado con ID:', nuevoEventoId);
          
          // Si hay imágenes asociadas al borrador, transferirlas al nuevo evento
          if (this.imagenes.length > 0) {
            console.log('Transfiriendo imágenes al evento publicado:', this.imagenes.length);
            
            console.log('Procesando imágenes para el nuevo evento publicado');
            
            // Vamos a procesar las imágenes para el evento publicado
            // Si es un borrador que estamos publicando, solo reasignar las imágenes existentes
            // Si no, subir las nuevas imágenes
            
            const procesarImagenes = async () => {
              try {
                // Variables para el seguimiento de operaciones
                const promesas: Promise<any>[] = [];
                
                // Si tenemos un ID de borrador, solo reasignar las imágenes existentes al nuevo evento
                if (this.draftId) {
                  console.log(`Reasignando imágenes del borrador ${this.draftId} al evento publicado ${nuevoEventoId}`);
                  promesas.push(
                    this.archivoEventoService.copyImagenes(this.draftId, nuevoEventoId).toPromise()
                      .then(imagenes => console.log(`${imagenes?.length || 0} imágenes reasignadas del borrador al evento publicado`))
                      .catch(err => console.error('Error al reasignar imágenes del borrador:', err))
                  );
                } 
                // Solo si NO estamos publicando desde un borrador, subimos las imágenes nuevas
                else {
                  // Filtrar y subir las nuevas imágenes (con archivo File)
                  const imagenesNuevas = this.imagenes
                    .filter(img => img.file)
                    .map(img => img.file as File);
                  
                  if (imagenesNuevas.length > 0) {
                    console.log(`Subiendo ${imagenesNuevas.length} imágenes nuevas al evento publicado`);
                    promesas.push(
                      this.archivoEventoService.uploadImagenes(nuevoEventoId, imagenesNuevas).toPromise()
                        .then(imagenes => console.log(`${imagenes?.length || 0} imágenes nuevas subidas al evento publicado`))
                        .catch(err => console.error('Error al subir imágenes nuevas:', err))
                    );
                  }
                }
                
                // Esperar a que todas las operaciones de imágenes se completen
                await Promise.all(promesas);
                console.log('Todas las operaciones de imágenes completadas');
                
                // Finalizar la publicación
                this.finalizarPublicacion();
              } catch (error) {
                console.error('Error general al procesar imágenes:', error);
                // Aún así finalizamos la publicación
                this.finalizarPublicacion();
              }
            };
            
            // Ejecutar el proceso de imágenes
            procesarImagenes();
          } else {
            // No hay imágenes que transferir
            this.finalizarPublicacion();
          }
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
      }
    } else {
      this.isSaving = false;
      Swal.fire({
        icon: 'warning',
        title: 'Formulario incompleto',
        text: 'Faltan campos por llenar'
      });
    }
  }
  
  // Métodos para gestión de imágenes
  abrirModalImagen(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.mostrarModalImagen = true;
  }
  
  cerrarModalImagen(): void {
    // Asegurarse de que no se está subiendo antes de cerrar
    if (this.isUploading) {
      Swal.fire({
        icon: 'warning',
        title: 'Carga en progreso',
        text: 'Por favor, espera a que termine la carga de imágenes',
        timer: 2000,
        showConfirmButton: false
      });
      return;
    }
    
    // Resetear el estado de carga
    this.uploadProgress = 0;
    this.isUploading = false;
    
    // Cerrar el modal
    this.mostrarModalImagen = false;
    
    // Forzar actualización de la UI
    this.zone.run(() => {
      this.cdr.detectChanges();
    });
  }
  
  // Método para crear URLs seguras para las imágenes
  getSafeUrl(url: string): SafeUrl {
    console.log('Creating safe URL for:', url);
    
    // Handle different URL formats
    let processedUrl = url;
    
    // If URL is not absolute, add base URL
    if (url && !url.startsWith('http://') && !url.startsWith('https://')) {
      const baseUrl = environment.apiUrl;
      processedUrl = `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
      console.log('Converted to absolute URL:', processedUrl);
    }
    
    // Fix double slashes
    processedUrl = processedUrl.replace(/(https?:\/\/)|(\/\/+)/g, (match, protocol) => {
      return protocol || '/';
    });
    
    console.log('Final processed URL:', processedUrl);
    return this.sanitizer.bypassSecurityTrustUrl(processedUrl);
  }
  
  // Método para obtener la URL correcta de la imagen
  getImagenUrl(imagen: {file?: File, url?: string, preview?: string, id?: string, loadError?: boolean, safeUrl?: SafeUrl}): SafeUrl | string {
    // Para imágenes recién subidas, usamos el preview que viene del FileReader
    if (imagen.file && imagen.preview) {
      return imagen.preview;
    }
    
    // Para imágenes ya guardadas en el servidor
    if (imagen.url) {
      // Procesamos la URL para asegurar que sea accesible
      let url = imagen.url;
      
      // Corregir el problema de URL con dobles slashes en imágenes
      if (url.includes('/images//')) {
        url = url.replace('/images//', '/images/');
        console.log('URL corregida de /images// a /images/:', url);
      }
      
      // Si es una ruta relativa, convertirla en absoluta
      if (!url.startsWith('http')) {
        url = `${environment.apiUrl}${url.startsWith('/') ? '' : '/'}${url}`;
      }
      
      // Usar directamente la URL para evitar problemas de sanitización
      // Regresamos la URL segura para evitar problemas de sanitización
      return this.sanitizer.bypassSecurityTrustResourceUrl(url);
    }
    
    // Si no hay URL, usar una imagen por defecto
    return 'assets/placeholder-image.png';
  }

  // Métodos de depuración para carga de imágenes
  logImageLoad(event: Event, imagen: {file?: File, url?: string, preview?: string, id?: string, loadError?: boolean, safeUrl?: SafeUrl}): void {
    console.log('Imagen cargada exitosamente:', imagen.url);
    console.log('Elemento imagen:', event.target);
    // Restablecer error si había ocurrido antes
    imagen.loadError = false;
  }
  
  logImageError(event: Event, imagen: {file?: File, url?: string, preview?: string, id?: string, loadError?: boolean, safeUrl?: SafeUrl}): void {
    console.error('Error al cargar la imagen:', imagen.url);
    console.error('Elemento imagen con error:', event.target);
    console.error('Error de carga completo:', event);
    
    // Marcar como error
    imagen.loadError = true;
    
    // Intentar con URL alternativa
    this.testImageAlternatives(imagen);
  }
  
  // Prueba URLs alternativas si una imagen no carga
  testImageAlternatives(imagen: {file?: File, url?: string, preview?: string, id?: string, loadError?: boolean, safeUrl?: SafeUrl}): void {
    if (!imagen.url) return;
    
    console.log('Probando URL alternativas para:', imagen.url);
    
    // Crear un elemento de imagen para probar
    const testImg = new Image();
    
    // Si la URL original tiene dobles slashes, intentar corregirlo
    if (imagen.url.includes('//')) {
      const urlCorregida = imagen.url.replace(/(https?:\/\/)|(\/\/+)/g, (match, protocol) => {
        return protocol || '/';
      });
      
      if (urlCorregida !== imagen.url) {
        console.log('Intentando URL corregida:', urlCorregida);
        imagen.url = urlCorregida;
        // Crear una URL segura para la imagen
        imagen.safeUrl = this.getSafeUrl(urlCorregida);
        this.cdr.detectChanges();
      }
    }
    
    // Si la URL no es absoluta, intentar hacer una URL absoluta
    if (imagen.url && !imagen.url.startsWith('http')) {
      const baseUrl = environment.apiUrl;
      const urlAbsoluta = `${baseUrl}${imagen.url.startsWith('/') ? '' : '/'}${imagen.url}`;
      console.log('Intentando URL absoluta:', urlAbsoluta);
      imagen.url = urlAbsoluta;
      // Crear una URL segura para la imagen
      imagen.safeUrl = this.getSafeUrl(urlAbsoluta);
      this.cdr.detectChanges();
    }
    
    // Como último recurso, intentar directamente con una URL segura
    if (!imagen.safeUrl && imagen.url) {
      console.log('Usando URL segura como último recurso:', imagen.url);
      imagen.safeUrl = this.getSafeUrl(imagen.url);
      this.cdr.detectChanges();
    }
  }
  
  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
    
    if (!event.dataTransfer || !event.dataTransfer.files) {
      return;
    }
    
    // Verificar si ya alcanzamos el límite de 3 imágenes
    const imagenesDisponibles = 3 - this.imagenes.length;
    
    if (imagenesDisponibles <= 0) {
      Swal.fire({
        icon: 'warning',
        title: 'Límite alcanzado',
        text: 'Solo puedes agregar un máximo de 3 imágenes',
        timer: 2000,
        showConfirmButton: false
      });
      return;
    }
    
    // Si hay más imágenes seleccionadas que el límite permitido, solo tomar las primeras
    const files = Array.from(event.dataTransfer.files).slice(0, imagenesDisponibles);
    this.procesarArchivos(files);
  }
  
  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = true;
  }
  
  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
  }
  
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) {
      return;
    }
    
    // Verificar si ya alcanzamos el límite de 3 imágenes
    const imagenesDisponibles = 3 - this.imagenes.length;
    
    if (imagenesDisponibles <= 0) {
      Swal.fire({
        icon: 'warning',
        title: 'Límite alcanzado',
        text: 'Solo puedes agregar un máximo de 3 imágenes',
        timer: 2000,
        showConfirmButton: false
      });
      return;
    }
    
    // Si hay más imágenes seleccionadas que el límite permitido, solo tomar las primeras
    const files = Array.from(input.files).slice(0, imagenesDisponibles);
    this.procesarArchivos(files);
    
    // Limpiar el input para permitir seleccionar el mismo archivo nuevamente
    input.value = '';
  }
  
  procesarArchivos(files: File[]): void {
    // Filtrar solo archivos de imagen
    const imageFiles = files.filter(file => file.type.startsWith('image/'));
    
    // Procesar cada archivo de imagen
    imageFiles.forEach(file => {
      // Crear una URL para previsualizar la imagen
      const reader = new FileReader();
      reader.onload = (e: any) => {
        // Crear una URL segura para la previsualización
        const safePreview = this.getSafeUrl(e.target.result);
        
        // Añadir a la lista de imágenes con su previsualización
        this.imagenes.push({
          file: file,
          preview: e.target.result,
          safeUrl: safePreview
        });
        
        // Forzar la actualización de la vista
        this.cdr.markForCheck();
      };
      reader.readAsDataURL(file);
    });
    
    // Si se intentaron subir archivos que no son imágenes, mostrar mensaje
    if (imageFiles.length < files.length) {
      Swal.fire({
        icon: 'warning',
        title: 'Archivos no válidos',
        text: 'Solo se permiten archivos de imagen.',
        timer: 2000,
        showConfirmButton: false
      });
    }
  }
  
  eliminarImagen(index: number): void {
    const imagen = this.imagenes[index];
    
    // Si la imagen tiene un ID, significa que está guardada en el servidor
    if (imagen.id) {
      Swal.fire({
        icon: 'question',
        title: '¿Eliminar imagen?',
        text: 'Esta acción eliminará la imagen permanentemente',
        showCancelButton: true,
        confirmButtonText: 'Eliminar',
        cancelButtonText: 'Cancelar'
      }).then((result) => {
        if (result.isConfirmed) {
          this.archivoEventoService.deleteImagen(imagen.id!).subscribe({
            next: () => {
              // Eliminar la imagen de las listas
              this.imagenesGuardadas = this.imagenesGuardadas.filter(img => img.id !== imagen.id);
              this.imagenes.splice(index, 1);
              this.cdr.markForCheck();
              
              Swal.fire({
                icon: 'success',
                title: 'Imagen eliminada',
                timer: 2000,
                showConfirmButton: false
              });
            },
            error: (err) => {
              console.error('Error al eliminar imagen:', err);
              Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'No se pudo eliminar la imagen',
                timer: 2000,
                showConfirmButton: false
              });
            }
          });
        }
      });
    } else {
      // Si no tiene ID, solo eliminarla de la lista local
      this.imagenes.splice(index, 1);
      this.cdr.markForCheck();
    }
  }
  
  guardarImagenes(): void {
    if (!this.draftId) {
      Swal.fire({
        icon: 'warning',
        title: 'Borrador requerido',
        text: 'Primero debes guardar el evento como borrador antes de agregar imágenes',
        timer: 3000,
        showConfirmButton: false
      });
      return;
    }
    
    // Filtrar solo las imágenes nuevas que tienen archivos adjuntos
    const nuevasImagenes = this.imagenes.filter(img => img.file && !img.id);
    
    if (nuevasImagenes.length === 0) {
      // Si no hay imágenes nuevas, mostrar mensaje y no cerrar el modal
      Swal.fire({
        icon: 'info',
        title: 'Sin imágenes nuevas',
        text: 'No hay imágenes nuevas para subir',
        timer: 2000,
        showConfirmButton: false
      });
      return;
    }
    
    // Preparar los archivos para la carga
    const archivos = nuevasImagenes.map(img => img.file!);
    
    // Iniciar la carga con seguimiento del progreso
    this.isUploading = true;
    this.uploadProgress = 0;

    // Usar una estrategia alternativa sin depender de HttpEventType.UploadProgress
    // que puede no estar funcionando correctamente con el backend
    
    // Simular un progreso visual mientras se realiza la carga real
    const progressInterval = setInterval(() => {
      // Incrementar gradualmente el progreso hasta llegar al 90%
      // (el 100% se establecerá cuando la carga finalice realmente)
      if (this.uploadProgress < 90) {
        this.uploadProgress += 5;
        this.zone.run(() => {
          this.cdr.markForCheck();
        });
      }
    }, 300);
    
    this.archivoEventoService.uploadImagenes(this.draftId, archivos)
      .subscribe({
        next: (imagenesResponse) => {
          // Detener el incremento simulado del progreso
          clearInterval(progressInterval);
          
          console.log('Imágenes subidas:', imagenesResponse);
          
          // Actualizar las imágenes en la lista
          this.imagenesGuardadas = [...this.imagenesGuardadas, ...imagenesResponse];
          
          // Actualizar las imágenes en la UI con una mejor gestión de URL
          for (let i = 0; i < nuevasImagenes.length; i++) {
            const imgIndex = this.imagenes.findIndex(img => img === nuevasImagenes[i]);
            if (imgIndex >= 0 && i < imagenesResponse.length) {
              // Guardar el ID de la imagen
              this.imagenes[imgIndex].id = imagenesResponse[i].id;
              
              // Debugging información completa de la respuesta
              console.log('Respuesta de imagen completa:', JSON.stringify(imagenesResponse[i]));
              
              // Obtener la URL de la respuesta
              const url = imagenesResponse[i].url;
              console.log(`Imagen ${i} - URL original del servidor:`, url);
              
              // Corregir el problema de URL con dobles slashes en imágenes
              let urlCorregida = url;
              if (url && url.includes('/images//')) {
                urlCorregida = url.replace('/images//', '/images/');
                console.log('URL corregida de /images// a /images/:', urlCorregida);
              }
              
              // Si no es una URL absoluta, convertirla
              if (urlCorregida && !urlCorregida.startsWith('http')) {
                const baseUrl = environment.apiUrl;
                urlCorregida = `${baseUrl}${urlCorregida.startsWith('/') ? '' : '/'}${urlCorregida}`;
                console.log('URL convertida a absoluta:', urlCorregida);
              }
              
              // Guardar la URL corregida
              this.imagenes[imgIndex].url = urlCorregida;
              
              // Intentar cargar la imagen para verificar si la URL funciona
              const imgTest = new Image();
              imgTest.onload = () => {
                console.log(`Imagen ${i} - La URL funciona correctamente:`, urlCorregida);
                this.imagenes[imgIndex].loadError = false;
                this.cdr.detectChanges();
              };
              imgTest.onerror = () => {
                console.error(`Imagen ${i} - Error al cargar desde URL:`, urlCorregida);
                // Intentar una URL alternativa
                const altUrl = url.startsWith('/') 
                  ? `${environment.apiUrl}${url}` 
                  : `/images/${url.split('/images/').pop()}`;
                console.log(`Intentando URL alternativa: ${altUrl}`);
                this.imagenes[imgIndex].url = altUrl;
                this.cdr.detectChanges();
              };
              imgTest.src = urlCorregida;
              
              // Desactivar el indicador de error por defecto
              this.imagenes[imgIndex].loadError = false;
              
              console.log(`Imagen ${i} actualizada con URL: ${this.imagenes[imgIndex].url}`);
            }
          }
          
          // Finalizar la carga
          this.uploadProgress = 100;
          
          // Forzar la actualización de la vista
          this.zone.run(() => {
            this.cdr.markForCheck();
          });
          
          // Esperar a que se vea el 100% antes de cerrar
          setTimeout(() => {
            // Importante: establecer isUploading a false ANTES de cerrar el modal
            this.isUploading = false;
            
            // Forzar otra actualización para que se actualice el estado del botón
            this.zone.run(() => {
              this.cdr.detectChanges(); // Usar detectChanges para forzar una actualización inmediata
            });
            
            // Esperar un momento más para que el usuario vea que se completó
            setTimeout(() => {
              // Reiniciar el progreso antes de cerrar el modal
              this.uploadProgress = 0;
              
              // Cerrar el modal y mostrar mensaje de éxito
              this.cerrarModalImagen();
              Swal.fire({
                icon: 'success',
                title: 'Imágenes añadidas',
                text: `Se han añadido ${imagenesResponse.length} imágenes al evento`,
                timer: 2000,
                showConfirmButton: false
              });
            }, 500);
          }, 800); // Aumentar el tiempo para asegurar que se vea el 100%
        },
        error: (err) => {
          // Detener el incremento simulado del progreso
          clearInterval(progressInterval);
          
          // Reiniciar el progreso
          this.uploadProgress = 0;
          
          // Establecer isUploading a false y forzar actualización
          this.zone.run(() => {
            this.isUploading = false;
            this.cdr.detectChanges();
          });
          
          console.error('Error al subir imágenes:', err);
          Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'No se pudieron subir las imágenes',
            timer: 2000,
            showConfirmButton: false
          });
        }
      });
  }
  
  // Método auxiliar para finalizar la publicación del evento
  private finalizarPublicacion(): void {
    this.isSaving = false;
    this.formSubmitted = false; // Reset de validación
    
    // Determinar el mensaje y comportamiento según si es edición o creación
    if (this.isPublishedEdit) {
      // Si estamos editando un evento existente
      Swal.fire({
        icon: 'success',
        title: '¡Evento actualizado!',
        text: 'Los cambios han sido guardados exitosamente.',
        timer: 2000,
        showConfirmButton: false
      }).then(() => {
        // Cerrar el modal y permitir que el componente padre se refresque
        this.dialogRef?.close('updated');
      });
    } else {
      // Si estamos creando un evento nuevo
      Swal.fire({
        icon: 'success',
        title: '¡Evento publicado!',
        text: 'Tu evento ha sido publicado exitosamente. Serás redirigido para ver tus eventos.',
        timer: 2000,
        showConfirmButton: false
      }).then(() => {
        // Dar tiempo a que las transacciones del servidor se completen antes de redirigir
        setTimeout(() => {
          // Forzar recarga completa de la página para asegurar que se obtienen los datos frescos
          window.location.href = '/mis-eventos';
        }, 500);
      });
    }
  }
  
  // Método para cargar datos del calendario para validaciones
  private cargarDatosCalendario(): void {
    if (!this.currentUserId) return;
    
    // Obtener el calendario del usuario
    this.calendarioService.obtenerCalendarioPorUsuarioId(this.currentUserId).subscribe({
      next: (calendario: any) => {
        if (calendario) {
          this.calendarioId = calendario.id;
          this.loadFechasBloqueadas();
          this.loadEventosPublicados();
          
          // Ejecutar validación inicial después de un breve delay para asegurar que los datos se carguen
          setTimeout(() => {
            this.validateConflicts();
          }, 1000);
        }
      },
      error: (error: any) => {
        console.error('Error al cargar calendario:', error);
      }
    });
  }
  
  // Cargar fechas bloqueadas
  private loadFechasBloqueadas(): void {
    console.log('Cargando fechas bloqueadas...');
    console.log('Calendario ID:', this.calendarioId);
    
    if (this.calendarioId) {
      console.log('Usando calendario ID para obtener fechas bloqueadas:', this.calendarioId);
      this.calendarioService.obtenerFechasBloqueadasFuturas(this.calendarioId).subscribe({
        next: (fechas: FechaBloqueadaResponseDTO[]) => {
          this.fechasBloqueadas = fechas || [];
          console.log('Fechas bloqueadas cargadas:', this.fechasBloqueadas.length, fechas);
          
          // Verificar si hay validaciones pendientes después de cargar datos
          setTimeout(() => {
            if (this.applyForm.get('fecha')?.value && this.applyForm.get('hora')?.value) {
              this.validateConflicts();
            }
          }, 100);
        },
        error: (error: any) => {
          console.error('Error al cargar fechas bloqueadas:', error);
        }
      });
    }
  }
  
  // Cargar eventos publicados del usuario
  private loadEventosPublicados(): void {
    if (this.currentUserId) {
      this.eventoService.getEventosPublicadosPorUsuario(this.currentUserId).subscribe({
        next: (eventos: any[]) => {
          this.eventosPublicados = eventos || [];
          
          // Verificar si hay validaciones pendientes después de cargar datos
          setTimeout(() => {
            if (this.applyForm.get('fecha')?.value && this.applyForm.get('hora')?.value) {
              this.validateConflicts();
            }
          }, 100);
        },
        error: (error: any) => {
          console.error('Error al cargar eventos:', error);
        }
      });
    }
  }
  
  // Método para validar conflictos con fechas bloqueadas y eventos existentes
  private validateConflicts(): void {
    const fechaControl = this.applyForm.get('fecha');
    const horaControl = this.applyForm.get('hora');
    
    if (!fechaControl?.value || !horaControl?.value) {
      return;
    }
    
    const fechaSeleccionada = new Date(fechaControl.value);
    const horaSeleccionada = horaControl.value;
    
    // Verificar solapamiento con fechas bloqueadas
    const conflictoFechaBloqueada = this.verificarSolapamientoFechasBloqueadas(fechaSeleccionada, horaSeleccionada);
    
    // Verificar solapamiento con eventos existentes
    const conflictoEventos = this.verificarSolapamientoEventos(fechaSeleccionada, horaSeleccionada);
    
    // Establecer errores en los controles si hay conflictos
    if (conflictoFechaBloqueada) {
      fechaControl.setErrors({ 
        ...fechaControl.errors, 
        fechaBloqueada: 'Esta fecha/hora está bloqueada' 
      });
      this.cdr.detectChanges();
    } else if (conflictoEventos) {
      fechaControl.setErrors({ 
        ...fechaControl.errors, 
        eventoExistente: 'Ya existe un evento en esta fecha/hora' 
      });
      this.cdr.detectChanges();
    } else {
      // Limpiar errores específicos de conflicto
      if (fechaControl.errors) {
        delete fechaControl.errors['fechaBloqueada'];
        delete fechaControl.errors['eventoExistente'];
        
        // Si no quedan errores, establecer el control como válido
        if (Object.keys(fechaControl.errors).length === 0) {
          fechaControl.setErrors(null);
        }
      }
      this.cdr.detectChanges();
    }
  }
  
  // Verificar solapamiento con fechas bloqueadas
  private verificarSolapamientoFechasBloqueadas(fecha: Date, hora: string): boolean {
    if (!this.fechasBloqueadas || this.fechasBloqueadas.length === 0) {
      return false;
    }
    
    const fechaStr = fecha.toISOString().split('T')[0];
    
    return this.fechasBloqueadas.some(fechaBloqueada => {
      const fechaBloqueadaDate = new Date(fechaBloqueada.fechaInicio);
      const fechaBloqueadaStr = fechaBloqueadaDate.toISOString().split('T')[0];
      
      if (fechaStr === fechaBloqueadaStr) {
        // Si es el mismo día, verificar el rango de horas
        if (fechaBloqueada.horaInicio && fechaBloqueada.horaFin) {
          return this.verificarSolapamientoHorario(hora, fechaBloqueada.horaInicio, fechaBloqueada.horaFin);
        }
        // Si no tiene horas específicas, toda la fecha está bloqueada
        return true;
      }
      
      return false;
    });
  }
  
  // Verificar solapamiento con eventos existentes
  private verificarSolapamientoEventos(fecha: Date, hora: string): boolean {
    if (!this.eventosPublicados || this.eventosPublicados.length === 0) {
      return false;
    }
    
    const fechaStr = fecha.toISOString().split('T')[0];
    
    return this.eventosPublicados.some(evento => {
      // Excluir el evento actual si estamos editando (tanto borradores como eventos publicados)
      if (this.draftId && evento.id === this.draftId) {
        return false; // No considerar como conflicto el propio evento que se está editando
      }
      
      // Determinar la fecha y hora del evento existente
      let eventoFecha: Date;
      let eventoHora: string;
      
      try {
        // Priorizar fechaHoraEvento si está disponible
        if (evento.fechaHoraEvento) {
          eventoFecha = new Date(evento.fechaHoraEvento);
          const fechaHoraObj = new Date(evento.fechaHoraEvento);
          eventoHora = `${fechaHoraObj.getHours().toString().padStart(2, '0')}:${fechaHoraObj.getMinutes().toString().padStart(2, '0')}`;
        } 
        // Si no hay fechaHoraEvento, usar fecha y hora por separado
        else if (evento.fecha && evento.hora) {
          // Si la fecha viene en formato ISO (YYYY-MM-DD)
          if (evento.fecha.includes('-')) {
            eventoFecha = new Date(evento.fecha);
          } else {
            // Si la fecha viene en formato "DD MMM" (ej: "16 OCT")
            const currentYear = new Date().getFullYear();
            const fechaCompleta = `${evento.fecha} ${currentYear}`;
            eventoFecha = new Date(fechaCompleta);
          }
          
          // Limpiar la hora si viene con "hs" al final
          eventoHora = evento.hora.replace(' hs', '').trim();
        } else {
          return false;
        }
      } catch (error) {
        return false;
      }
      
      const eventoFechaStr = eventoFecha.toISOString().split('T')[0];
      
      if (fechaStr === eventoFechaStr) {
        // Verificar solapamiento horario (asumiendo duración de 1 hora por defecto)
        const horaFinEvento = this.calcularHoraFin(eventoHora);
        return this.verificarSolapamientoHorario(hora, eventoHora, horaFinEvento);
      }
      
      return false;
    });
  }
  
  // Verificar solapamiento entre rangos horarios
  private verificarSolapamientoHorario(horaEvento: string, horaInicio: string, horaFin: string): boolean {
    // Asumir duración de 1 hora para el evento nuevo
    const horaFinEvento = this.calcularHoraFin(horaEvento);
    
    // Convertir horas a minutos para facilitar comparación
    const minutosInicioEvento = this.horaAMinutos(horaEvento);
    const minutosFinEvento = this.horaAMinutos(horaFinEvento);
    const minutosInicio = this.horaAMinutos(horaInicio);
    const minutosFin = this.horaAMinutos(horaFin);
    
    // Verificar solapamiento
    return !(minutosFinEvento <= minutosInicio || minutosInicioEvento >= minutosFin);
  }
  
  // Calcular hora de fin (1 hora después)
  private calcularHoraFin(horaInicio: string): string {
    const [horas, minutos] = horaInicio.split(':').map(num => parseInt(num, 10));
    const fecha = new Date();
    fecha.setHours(horas, minutos, 0, 0);
    fecha.setHours(fecha.getHours() + 1); // Agregar 1 hora
    
    return fecha.toTimeString().slice(0, 5);
  }
  
  // Convertir hora a minutos
  private horaAMinutos(hora: string): number {
    const [horas, minutos] = hora.split(':').map(num => parseInt(num, 10));
    return horas * 60 + minutos;
  }
}
