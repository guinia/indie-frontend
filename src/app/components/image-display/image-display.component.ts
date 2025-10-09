import { Component, Input, OnInit, OnChanges, SimpleChanges, ChangeDetectorRef } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { ImageProxyService } from '../../services/image-proxy.service';
import { environment } from '../../../environments/environment';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-image-display',
  templateUrl: './image-display.component.html',
  styleUrls: ['./image-display.component.scss'],
  standalone: true,
  imports: [CommonModule]
})
export class ImageDisplayComponent implements OnInit, OnChanges {
  @Input() imageUrl: string = '';
  @Input() altText: string = 'Image';
  @Input() fallbackUrl: string = 'assets/avatar-placeholder.svg';
  
  isLoading: boolean = true;
  hasError: boolean = false;
  safeUrl: SafeUrl | undefined;
  blobUrl: SafeUrl | undefined;
  
  // Diferentes variantes de URL para probar
  urlVariants: string[] = [];
  currentUrlIndex: number = 0;
  
  constructor(
    private sanitizer: DomSanitizer,
    private imageProxyService: ImageProxyService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    if (this.imageUrl) {
      this.prepareUrlVariants();
      this.loadImage();
    }
  }
  
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['imageUrl'] && changes['imageUrl'].currentValue) {
      this.prepareUrlVariants();
      this.loadImage();
    }
  }
  
  prepareUrlVariants(): void {
    this.urlVariants = [];
    
    if (!this.imageUrl) {
      return;
    }
    
    // URL original
    this.urlVariants.push(this.imageUrl);
    
    // Fix double slashes in path
    if (this.imageUrl.includes('/images//')) {
      this.urlVariants.push(this.imageUrl.replace('/images//', '/images/'));
    }
    
    // Ensure absolute URL
    if (!this.imageUrl.startsWith('http')) {
      const baseUrl = environment.apiUrl;
      const absoluteUrl = `${baseUrl}${this.imageUrl.startsWith('/') ? '' : '/'}${this.imageUrl}`;
      this.urlVariants.push(absoluteUrl);
    }
    
    // Alternative path formats
    if (this.imageUrl.includes('/images/')) {
      const filename = this.imageUrl.split('/images/').pop() || '';
      this.urlVariants.push(`${environment.apiUrl}/images/${filename}`);
      
      // Use the public images endpoint which doesn't require authentication
      this.urlVariants.push(`${environment.apiUrl}/api/public/images/${filename}`);
    }
    
    // Remove any duplicates
    this.urlVariants = [...new Set(this.urlVariants)];
    console.log('URL variants to try:', this.urlVariants);
  }
  
  loadImage(): void {
    this.isLoading = true;
    this.hasError = false;
    
    if (this.urlVariants.length === 0) {
      this.hasError = true;
      this.isLoading = false;
      return;
    }
    
    // Intentar la URL actual
    const currentUrl = this.urlVariants[this.currentUrlIndex];
    console.log(`Intentando variante de URL ${this.currentUrlIndex + 1}/${this.urlVariants.length}:`, currentUrl);
    
    // Intentar crear una URL segura directamente
    this.safeUrl = this.sanitizer.bypassSecurityTrustUrl(currentUrl);
    
    // También intentar cargar la imagen como blob para evitar CORS
    this.imageProxyService.getImage(currentUrl).subscribe(
      (blob: Blob) => {
        try {
          const objectUrl = URL.createObjectURL(blob);
          this.blobUrl = this.sanitizer.bypassSecurityTrustUrl(objectUrl);
          this.isLoading = false;
          this.cdr.detectChanges();
          console.log('Imagen cargada exitosamente como blob');
        } catch (err) {
          const error = err as Error;
          console.error('Error creando object URL:', error);
          this.tryNextUrl();
        }
      },
      (err: unknown) => {
        const error = err as Error;
        console.error('Error cargando imagen vía proxy:', error);
        this.tryNextUrl();
      }
    );
  }
  
  tryNextUrl(): void {
    this.currentUrlIndex++;
    if (this.currentUrlIndex < this.urlVariants.length) {
      console.log(`Intentando próxima variante ${this.currentUrlIndex + 1}/${this.urlVariants.length}`);
      this.loadImage();
    } else {
      console.error('Todas las variantes de URL fallaron');
      
      // Create a placeholder image as last resort
      this.createPlaceholderImage();
      
      this.cdr.detectChanges();
    }
  }
  
  /**
   * Creates a placeholder image when all URL attempts fail
   * This helps to maintain UI consistency even when images can't be loaded
   */
  createPlaceholderImage(): void {
    try {
      // Create a canvas element to generate a placeholder image
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      
      if (context) {
        // Set canvas size
        canvas.width = 300;
        canvas.height = 200;
        
        // Fill background
        context.fillStyle = '#f0f0f0';
        context.fillRect(0, 0, canvas.width, canvas.height);
        
        // Draw border
        context.strokeStyle = '#cccccc';
        context.lineWidth = 2;
        context.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
        
        // Add text
        context.fillStyle = '#666666';
        context.font = '16px Arial';
        context.textAlign = 'center';
        context.fillText('Imagen no disponible', canvas.width / 2, canvas.height / 2);
        
        // Add filename if available
        if (this.imageUrl) {
          const filename = this.imageUrl.split('/').pop() || '';
          if (filename) {
            context.font = '12px Arial';
            context.fillText(filename.substring(0, 30), canvas.width / 2, canvas.height / 2 + 30);
          }
        }
        
        // Convert canvas to data URL
        const dataUrl = canvas.toDataURL('image/png');
        this.blobUrl = this.sanitizer.bypassSecurityTrustUrl(dataUrl);
        this.isLoading = false;
        this.hasError = false; // Not marking as error since we provide a placeholder
      } else {
        this.hasError = true;
        this.isLoading = false;
      }
    } catch (error) {
      console.error('Error creating placeholder image:', error);
      this.hasError = true;
      this.isLoading = false;
    }
  }
  
  onImageLoad(): void {
    console.log('Imagen cargada correctamente desde URL:', this.urlVariants[this.currentUrlIndex]);
    this.isLoading = false;
    this.hasError = false;
    this.cdr.detectChanges();
  }
  
  onImageError(): void {
    console.error('Error cargando imagen desde URL:', this.urlVariants[this.currentUrlIndex]);
    this.tryNextUrl();
  }
}