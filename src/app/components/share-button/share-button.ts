import { Component, Input, OnInit, ElementRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-share-button',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- Botón de compartir simple y visible -->
    <button class="share-button" (click)="toggleShareModal()">
      <i class="bi bi-share"></i> 
    </button>
    
    <!-- Modal de compartir -->
    <div class="share-modal-overlay" *ngIf="isShareModalOpen" (click)="closeModalOnOverlayClick($event)">
      <div class="share-modal" (click)="$event.stopPropagation()">
        <div class="share-modal-header">
          <h3>Para compartir, copie el siguiente enlace:</h3>
          <button class="close-button" (click)="toggleShareModal()">
            <i class="bi bi-x"></i>
          </button>
        </div>
      
      <div class="share-link-container">
        <input 
          #linkInput 
          type="text" 
          class="share-link-input" 
          [value]="shareUrl" 
          readonly
        />
        <button class="copy-button" (click)="copyToClipboard(linkInput)">
          <i class="bi bi-clipboard"></i>
        </button>
      </div>

      <div class="copy-message" *ngIf="copied">¡Enlace copiado!</div>
      </div>
    </div>
  `,
  styleUrls: ['./share-button.scss']
})
export class ShareButtonComponent implements OnInit {
  @Input() entityType: 'event' | 'user' = 'event'; // Tipo de entidad a compartir
  @Input() entityId: number | string = '';  // ID de la entidad o username para usuarios
  @Input() username: string = '';  // Username específico para perfiles de usuario
  
  isShareModalOpen = false;
  copied = false;
  shareUrl = '';

  constructor(private elementRef: ElementRef) {}

  ngOnInit(): void {
    this.generateShareUrl();
  }
  
  // Cerrar el modal cuando se hace clic fuera de él
  closeModalOnOverlayClick(event: MouseEvent): void {
    // Solo si el clic fue directamente en el overlay (no en sus hijos)
    if (event.target === event.currentTarget) {
      this.isShareModalOpen = false;
      this.copied = false;
    }
  }

  generateShareUrl(): void {
    const baseUrl = window.location.origin;
    
    if (this.entityType === 'event') {
      this.shareUrl = `${baseUrl}/evento/${this.entityId}`;
    } else if (this.entityType === 'user') {
      // Si se proporciona un username específico, usarlo, de lo contrario usar entityId
      const userIdentifier = this.username || this.entityId;
      this.shareUrl = `${baseUrl}/profile/${userIdentifier}`;
    }
  }

  toggleShareModal(): void {
    this.isShareModalOpen = !this.isShareModalOpen;
    if (!this.isShareModalOpen) {
      this.copied = false;
    }
  }

  copyToClipboard(inputElement: HTMLInputElement): void {
    inputElement.select();
    document.execCommand('copy');
    
    // Alternativa moderna para navegadores que soportan clipboard API
    navigator.clipboard.writeText(this.shareUrl)
      .then(() => {
        this.copied = true;
        setTimeout(() => {
          this.copied = false;
        }, 2000);
      })
      .catch(err => {
        console.error('Error al copiar al portapapeles: ', err);
      });
  }
}