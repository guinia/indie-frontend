import { Component, Input, Output, EventEmitter, OnInit, OnChanges, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ImageDisplayComponent } from '../event-card/image-display.component';
import { ArchivoEventoService, ImagenEvento } from '../../services/archivo-evento.service';
import { Dialog } from '@angular/cdk/dialog';
import { PublicarEvento } from '../publicar-evento/publicar-evento';
import { InteresService } from '../../services/interes.service';
import { UserService } from '../../services/user.service';
import { Usuario } from '../../core/models/usuario.model';
import { ShareButtonComponent } from '../share-button/share-button';
import { InterestedUsersModalComponent } from '../interested-users-modal/interested-users-modal';

@Component({
  selector: 'app-event-detail-modal',
  standalone: true,
  imports: [CommonModule, ImageDisplayComponent, ShareButtonComponent],
  templateUrl: './event-detail-modal.html',
  styleUrls: ['./event-detail-modal.scss']
})
export class EventDetailModalComponent implements OnInit, OnChanges {
  @Input() isOpen = false;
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
  @Input() fechaHoraEvento: string = ''; // Original ISO date string from the backend
  @Input() showEditButton: boolean = true; // Set to false to hide the edit button
  @Input() showStatusLabel: boolean = true; // Set to false to hide the status label
  
  @Output() closed = new EventEmitter<void>();
  @Output() interestChanged = new EventEmitter<{id: number | string, isInterested: boolean}>();
  @Output() edited = new EventEmitter<string>();
  
  isInterested = false;
  eventImages: ImagenEvento[] = [];
  currentImageIndex = 0;
  isLoadingImages = false;
  isEventInFuture = false;
  
  private dialog = inject(Dialog);
  
  constructor(
    private archivoEventoService: ArchivoEventoService,
    private interesService: InteresService,
    private userService: UserService
  ) {}
  
  ngOnInit(): void {
    // Nothing to do on init
  }


  
  // Detect when inputs change, especially when isOpen becomes true
  ngOnChanges(changes: SimpleChanges): void {
    if (this.isOpen && this.id) {
      this.loadEventImages();
      this.loadInterestStatus();
      
      // Always check event date when the modal opens or fechaHoraEvento changes
      if (changes['isOpen'] || changes['fechaHoraEvento']) {
        this.checkEventDate();
      }
    }
  }
  
  /**
   * Checks if the event date is in the future
   */
  checkEventDate(): void {
    if (!this.date && !this.fechaHoraEvento) return;
    
    // Create date from date + time input fields
    // Format should be "dd MMM" for date and "hh:mm hs" for time
    // We need to convert to a proper date format
    try {
      // If we have the ISO date directly from the input
      if (this.fechaHoraEvento) {
        const eventDate = new Date(this.fechaHoraEvento);
        const now = new Date();
        this.isEventInFuture = eventDate > now;
        console.log(`Evento fecha: ${eventDate}, Ahora: ${now}, Es futuro: ${this.isEventInFuture}`);
        return;
      }
      
      // Otherwise parse from date/time strings
      const months: {[key: string]: number} = {
        'ENE': 0, 'FEB': 1, 'MAR': 2, 'ABR': 3, 'MAY': 4, 'JUN': 5,
        'JUL': 6, 'AGO': 7, 'SEP': 8, 'OCT': 9, 'NOV': 10, 'DIC': 11
      };
      
      // Parse "15 JUN" format
      const dateParts = this.date.trim().split(' ');
      if (dateParts.length !== 2) return;
      
      const day = parseInt(dateParts[0]);
      const month = months[dateParts[1]];
      if (isNaN(day) || month === undefined) return;
      
      // Parse "21:00 hs" format
      const timeParts = this.time.replace(' hs', '').split(':');
      if (timeParts.length !== 2) return;
      
      const hour = parseInt(timeParts[0]);
      const minute = parseInt(timeParts[1]);
      if (isNaN(hour) || isNaN(minute)) return;
      
      const now = new Date();
      const eventDate = new Date(now.getFullYear(), month, day, hour, minute);
      
      // Unlike before, we don't try next year. If it's in the past, it's in the past.
      // This ensures we properly detect finished events.
      this.isEventInFuture = eventDate > now;
      console.log(`Evento fecha (parseado): ${eventDate}, Ahora: ${now}, Es futuro: ${this.isEventInFuture}`);
    } catch (error) {
      console.error('Error parsing event date:', error);
      this.isEventInFuture = false;
    }
  }
  
  closeModal(): void {
    // Before closing, emit the current interest state one more time
    // to make sure the parent component has the latest data
    if (this.id && typeof this.id === 'string' && this.status === 'publicado') {
      this.interestChanged.emit({
        id: this.id,
        isInterested: this.isInterested
      });
    }
    
    this.isOpen = false;
    this.closed.emit();
  }
  
  editDraft(): void {
    
    // Allow editing for drafts, or for published events with future dates
    const canEdit = this.status === 'borrador' || 
                   (this.status === 'publicado' && this.isEventInFuture);
                   
    if (!canEdit || !this.id) {
      return;
    }
    
    // Close current modal first
    this.closeModal();
    
    // Open the publicar-evento modal with the event data
    const dialogRef = this.dialog.open(PublicarEvento, {
      minWidth: '50%',
      maxWidth: '95%',
      data: { 
        draftId: this.id,
        // Tell the component this is a published event edit
        isPublishedEdit: this.status === 'publicado'
      }
    });
    
    dialogRef.closed.subscribe(result => {
      if (result === 'updated') {
        // Notify parent that event was edited/updated
        this.edited.emit(this.id as string);
      }
    });
  }
  
  loadInterestStatus(): void {
    if (!this.id || typeof this.id !== 'string' || this.status !== 'publicado') {
      // Solo los eventos publicados pueden tener intereses
      this.isInterested = false;
      return;
    }
    
    // Consultar el estado de interés del usuario actual
    this.interesService.consultarEstado(this.id).subscribe({
      next: (result) => {
        this.isInterested = result.interesado;
        this.interested = result.cantidadInteresados;
      },
      error: (err) => {
        console.error('Error al cargar el estado de interés:', err);
      }
    });
  }
  
  toggleInterest(event?: MouseEvent): void {
    if (event) {
      event.stopPropagation();
    }
    
    if (!this.id || typeof this.id !== 'string' || this.status !== 'publicado') {
      return; // Solo los eventos publicados pueden tener intereses
    }
    
    if (!this.userService.estaLogueado()) {
      alert('Debe iniciar sesión para marcar interés en un evento');
      return;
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
  
  // Click en overlay cerrará el modal
  onOverlayClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.closeModal();
    }
  }

  openInterestedUsers(): void {
    if (!this.id || typeof this.id !== 'string') return;
    if (this.status !== 'publicado') return;
    if (!this.interested || this.interested <= 0) return;

    const ref = this.dialog.open(InterestedUsersModalComponent, {
      minWidth: '340px',
      maxWidth: '95vw',
      data: { eventId: this.id }
    });
    // No additional handling needed on close
  }
  
  // Load event images when the modal opens
  loadEventImages(): void {
    if (!this.id || typeof this.id !== 'string') return;
    
    this.isLoadingImages = true;
    this.eventImages = [];
    
    this.archivoEventoService.getImagenesEvento(this.id).subscribe({
      next: (images) => {
        this.eventImages = images;
        this.isLoadingImages = false;
      },
      error: (err) => {
        console.error('Error loading event images:', err);
        this.isLoadingImages = false;
      }
    });
  }
  
  // Carousel navigation
  nextImage(): void {
    if (this.eventImages.length === 0) return;
    this.currentImageIndex = (this.currentImageIndex + 1) % this.eventImages.length;
  }
  
  prevImage(): void {
    if (this.eventImages.length === 0) return;
    this.currentImageIndex = (this.currentImageIndex - 1 + this.eventImages.length) % this.eventImages.length;
  }
}
