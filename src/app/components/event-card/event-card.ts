import { Component, Input, OnInit, Output, EventEmitter } from '@angular/core';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { ImageDisplayComponent } from './image-display.component';
import { EventDetailModalComponent } from '../event-detail-modal/event-detail-modal';
import { InteresService } from '../../services/interes.service';
import { ColaboracionApiService } from '../../core/services/colaboracion-api.service';
import Swal from 'sweetalert2';
import { UserService } from '../../services/user.service';
import { AuthAlertService } from '../../core/services/auth-alert.service';
import { Usuario } from '../../core/models/usuario.model';
import { PublicConfigService } from '../../core/services/public-config.service';

@Component({
  selector: 'app-event-card',
  standalone: true,
  imports: [RouterModule, CommonModule, ImageDisplayComponent, EventDetailModalComponent],
  templateUrl: './event-card.html',
  styleUrls: ['./event-card.scss', './event-status.scss']
})
export class EventCard implements OnInit {
  @Input() id: number | string = '';
  @Input() title: string = '';
  @Input() date: string = '';
  @Input() time: string = '';
  @Input() location: string = '';
  @Input() image: string = '';
  @Input() creator: string = '';
  @Input() collaborator: string = ''; // Mantenemos por compatibilidad
  @Input() collaborators: Usuario[] = []; // Lista de colaboradores
  @Input() interested: number = 0;
  @Input() description: string = '';
  @Input() status: 'creado' | 'borrador' | 'publicado' | 'finalizado' = 'creado';
  @Input() fechaHoraEvento: string = ''; // Full ISO date from backend
  @Input() showEditButton: boolean = true; // Controls if edit button appears in the modal
  @Input() showStatusLabel: boolean = true; // Controls if status label appears in the card and modal
  @Input() showDeleteButton: boolean = false; // Controls if delete button appears in the modal
  @Input() isCollaborator: boolean = false; // Muestra badge de colaborador y puede condicionar acciones externas
  @Output() interestChanged = new EventEmitter<{id: number | string, isInterested: boolean}>();
  @Output() draftEdited = new EventEmitter<string>();
  @Output() changed = new EventEmitter<void>();
  
  imageLoaded = false;
  isInterested = false;
  showModal = false;
  // Config toggles para plantilla
  showDir = true;
  showDesc = true;

  constructor(
    private interesService: InteresService,
    private userService: UserService,
    private authAlertService: AuthAlertService,
    private cfg: PublicConfigService,
    private colabApi: ColaboracionApiService
  ) {}
  
  ngOnInit() {
    // The ImageDisplayComponent now handles all the image loading logic
    // including placeholder handling and URL processing
    if (!this.image) {
      this.image = 'assets/logo/images/event3.jpg';
    }
    this.imageLoaded = true;

    // Leer configuración pública para condicionar campos en tarjeta
    // Forzar refresh para reflejar cambios recientes de admin
    this.cfg.refreshEventConfig?.();
    const c = this.cfg.eventConfig;
    if (c) { this.showDesc = !!c.descripcion; this.showDir = !!c.direccion; }
    this.cfg.eventConfig$().subscribe(ec => { if (!ec) return; this.showDesc = !!ec.descripcion; this.showDir = !!ec.direccion; });
    
    // Cargar el estado de interés del usuario para este evento
    this.loadInterestStatus();
  }

  onRenunciar(): void {
    if (!this.isCollaborator || !this.id || typeof this.id !== 'string') return;
    Swal.fire({
      title: '¿Renunciar a colaborar?',
      text: 'Dejarás de figurar como colaborador en este evento.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, renunciar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#C567FF',
      cancelButtonColor: '#2C2048',
      background: '#261C38',
      color: '#ffffff'
    }).then(res => {
      if (!res.isConfirmed) return;
      this.colabApi.renunciar(this.id as string).subscribe({
        next: () => {
          this.isCollaborator = false;
          this.showModal = false;
          Swal.fire({ icon: 'success', title: 'Has renunciado a colaborar', timer: 1800, showConfirmButton: false, background: '#261C38', color: '#ffffff' });
          this.changed.emit();
        },
        error: () => {
          Swal.fire({ icon: 'error', title: 'No se pudo renunciar', text: 'Inténtalo nuevamente más tarde.', background: '#261C38', color: '#ffffff' });
        }
      });
    });
  }
  
  loadInterestStatus() {
    if (!this.id || this.status !== 'publicado') {
      return; // Solo los eventos publicados pueden tener intereses
    }
    
    if (typeof this.id === 'string') {
      this.interesService.consultarEstadoCached(this.id).subscribe({
        next: (result) => {
          this.isInterested = result.interesado;
          this.interested = result.cantidadInteresados;
        },
        error: (err) => {
          console.error('Error al cargar el estado de interés:', err);
        }
      });
    }
  }
  
  openEventModal() {
    // Check if user is authenticated for event details
    if (!this.authAlertService.showLoginRequiredAlert()) {
      return; // Don't open modal if not authenticated
    }
    this.showModal = true;
  }
  
  closeEventModal() {
    this.showModal = false;
    // Refresh the interest state when the modal is closed
    if (this.status === 'publicado' && typeof this.id === 'string') {
      this.loadInterestStatus();
    }
  }
  
  // Handle draft edit notification
  onDraftEdited(draftId: string) {
    this.draftEdited.emit(draftId);
  }
  
  // Handle interest change from the modal
  onInterestChanged(eventData: {id: number | string, isInterested: boolean}) {
    // Update local state to match what was changed in the modal
    this.isInterested = eventData.isInterested;
    this.interested = eventData.isInterested ? this.interested + 1 : this.interested - 1;
    
    // Forward the event up to the parent
    this.interestChanged.emit(eventData);
  }
  
  toggleInterest(event?: MouseEvent) {
    // Prevent click event from propagating to parent (to avoid opening modal when clicking the button)
    if (event) {
      event.stopPropagation();
    }
    
    if (!this.id || typeof this.id !== 'string' || this.status !== 'publicado') {
      return; // Solo los eventos publicados pueden tener intereses
    }
    
    // Use our alert service to check authentication
    if (!this.authAlertService.showLoginRequiredAlert()) {
      return; // Don't proceed if not authenticated
    }
    
    const userId = this.userService.getIdUsuarioActual();
    if (!userId) {
      alert('Error al obtener información del usuario. Por favor, vuelve a iniciar sesión.');
      return;
    }
    
    if (this.isInterested) {
      // Quitar interés
      this.interesService.quitarInteres(this.id).subscribe({
        next: (result) => {
          this.isInterested = !result.quitado;
          this.interested = result.cantidadInteresados;
          
          // Emitir el evento para que el componente padre pueda manejarlo si es necesario
          this.interestChanged.emit({
            id: this.id,
            isInterested: this.isInterested
          });
        },
        error: (err) => {
          console.error('Error al quitar interés:', err);
        }
      });
    } else {
      // Marcar interés
      this.interesService.marcarInteres(this.id).subscribe({
        next: (result) => {
          this.isInterested = result.marcado;
          this.interested = result.cantidadInteresados;
          
          // Emitir el evento para que el componente padre pueda manejarlo si es necesario
          this.interestChanged.emit({
            id: this.id,
            isInterested: this.isInterested
          });
        },
        error: (err) => {
          console.error('Error al marcar interés:', err);
        }
      });
    }
  }
}
