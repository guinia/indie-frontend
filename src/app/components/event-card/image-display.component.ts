import { Component, Input, OnInit, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { HttpClient } from '@angular/common/http';
import { catchError, map, of } from 'rxjs';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-image-display',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="image-container" [ngClass]="{'loading': !imageLoaded}">
      <img *ngIf="imageUrl" [src]="imageUrl" [alt]="altText" (load)="onImageLoad()" (error)="onImageError()" />
      <div *ngIf="!imageLoaded" class="loading-placeholder"></div>
      <div *ngIf="errorLoading" class="error-overlay">
        <i class="bi bi-exclamation-triangle"></i>
      </div>
    </div>
  `,
  styles: [`
    .image-container {
      width: 100%;
      height: 100%;
      position: relative;
      overflow: hidden;
    }
    
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: opacity 0.3s ease;
    }
    
    .loading img {
      opacity: 0;
    }
    
    .loading-placeholder {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: linear-gradient(110deg, #0e0517 8%, #1e0d2e 18%, #0e0517 33%);
      background-size: 200% 100%;
      animation: 1.5s shine linear infinite;
    }
    
    @keyframes shine {
      to {
        background-position-x: -200%;
      }
    }
    
    .error-overlay {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      display: flex;
      justify-content: center;
      align-items: center;
      background-color: rgba(0, 0, 0, 0.7);
      color: #fff;
    }
    
    .error-overlay i {
      font-size: 2rem;
    }
  `]
})
export class ImageDisplayComponent implements OnInit, OnChanges {
  @Input() src: string = '';
  @Input() altText: string = 'Imagen';
  
  imageUrl: SafeUrl | null = null;
  imageLoaded = false;
  errorLoading = false;
  urlVariants: string[] = [];
  currentUrlIndex: number = 0;
  
  constructor(
    private sanitizer: DomSanitizer,
    private http: HttpClient
  ) {}
  
  ngOnInit(): void {
    this.prepareUrlVariants();
    this.loadImage();
  }
  
  ngOnChanges(): void {
    this.imageLoaded = false;
    this.errorLoading = false;
    this.prepareUrlVariants();
    this.loadImage();
  }
  
  private prepareUrlVariants(): void {
    this.urlVariants = [];
    this.currentUrlIndex = 0;
    
    if (!this.src) {
      return;
    }
    
    console.log('Original image URL:', this.src);
    
    // URL original
    this.urlVariants.push(this.src);
    
    // Fix double slashes in path
    if (this.src.includes('/images//')) {
      this.urlVariants.push(this.src.replace('/images//', '/images/'));
    }
    
    // Ensure absolute URL
    if (!this.src.startsWith('http://') && !this.src.startsWith('https://')) {
      const baseUrl = environment.apiUrl;
      const absoluteUrl = `${baseUrl}${this.src.startsWith('/') ? '' : '/'}${this.src}`;
      this.urlVariants.push(absoluteUrl);
    }
    
    // If URL contains a filename, try direct image endpoint
    if (this.src.includes('/images/')) {
      const filename = this.src.split('/images/').pop() || '';
      this.urlVariants.push(`${environment.apiUrl}/images/${filename}`);
      
      // Use the public images endpoint which doesn't require authentication
      this.urlVariants.push(`${environment.apiUrl}/api/public/images/${filename}`);
    }
    
    // Remove any duplicates
    this.urlVariants = [...new Set(this.urlVariants)];
    console.log('URL variants to try:', this.urlVariants);
  }
  
  private loadImage(): void {
    if (!this.src) {
      this.errorLoading = true;
      this.useDefaultImage();
      return;
    }
    
    // If we've exhausted all variants, use default
    if (this.currentUrlIndex >= this.urlVariants.length) {
      console.error('All URL variants failed');
      this.errorLoading = true;
      this.useDefaultImage();
      return;
    }
    
    const currentUrl = this.urlVariants[this.currentUrlIndex];
    console.log(`Trying URL variant ${this.currentUrlIndex + 1}/${this.urlVariants.length}:`, currentUrl);
    
    // Process URL to ensure it's properly formed
    let processedUrl = currentUrl;
    
    // Fix double slashes except after protocol
    processedUrl = processedUrl.replace(/(https?:\/\/)|(\/\/+)/g, (match, protocol) => {
      return protocol || '/';
    });
    
    console.log('Processed URL:', processedUrl);
    this.imageUrl = this.sanitizer.bypassSecurityTrustUrl(processedUrl);
  }
  
  onImageLoad(): void {
    console.log('Image loaded successfully:', this.urlVariants[this.currentUrlIndex]);
    this.imageLoaded = true;
    this.errorLoading = false;
  }
  
  onImageError(): void {
    console.error('Error loading image:', this.urlVariants[this.currentUrlIndex]);
    this.currentUrlIndex++;
    
    if (this.currentUrlIndex < this.urlVariants.length) {
      console.log(`Trying next URL variant ${this.currentUrlIndex + 1}/${this.urlVariants.length}`);
      this.loadImage();
    } else {
      console.error('All URL variants failed');
      this.errorLoading = true;
      this.useDefaultImage();
    }
  }
  
  private useDefaultImage(): void {
    this.imageUrl = this.sanitizer.bypassSecurityTrustUrl('assets/logo/images/event3.jpg');
    this.imageLoaded = true;
  }
}