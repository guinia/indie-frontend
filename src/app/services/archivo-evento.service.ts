import { Injectable } from '@angular/core';
import { HttpClient, HttpEvent, HttpRequest } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';

export interface ImagenEvento {
  id: string;
  url: string;
  tipo: string;
}

@Injectable({
  providedIn: 'root'
})
export class ArchivoEventoService {
  private apiUrl = `${environment.apiUrl}/api/archivoEvento`;

  constructor(private http: HttpClient) { }

  /**
   * Upload a single image for an event
   * @param eventoId ID of the event
   * @param file File to upload
   * @returns Observable of the uploaded image
   */
  uploadImagen(eventoId: string, file: File): Observable<ImagenEvento> {
    const formData: FormData = new FormData();
    formData.append('file', file, file.name);

    return this.http.post<ImagenEvento>(
      `${this.apiUrl}/evento/${eventoId}/upload`,
      formData
    );
  }

  /**
   * Upload multiple images for an event
   * @param eventoId ID of the event
   * @param files Files to upload
   * @returns Observable of the uploaded images
   */
  uploadImagenes(eventoId: string, files: File[]): Observable<ImagenEvento[]> {
    const formData: FormData = new FormData();
    
    files.forEach((file, i) => {
      formData.append('files', file, file.name);
    });

    console.log('Uploading images to:', `${this.apiUrl}/evento/${eventoId}/uploads`);

    return this.http.post<ImagenEvento[]>(
      `${this.apiUrl}/evento/${eventoId}/uploads`,
      formData
    ).pipe(
      map(imagenes => {
        console.log('Raw response from server:', JSON.stringify(imagenes));
        return this.fixImageUrls(imagenes);
      })
    );
  }

  /**
   * Upload multiple images with progress tracking
   * @param eventoId ID of the event
   * @param files Files to upload
   * @returns Observable of the upload progress event
   */
  uploadImagenesWithProgress(eventoId: string, files: File[]): Observable<HttpEvent<any>> {
    const formData: FormData = new FormData();
    
    files.forEach((file, i) => {
      formData.append('files', file, file.name);
    });

    const req = new HttpRequest(
      'POST',
      `${this.apiUrl}/evento/${eventoId}/uploads`,
      formData,
      {
        reportProgress: true,
        responseType: 'json'
      }
    );

    return this.http.request(req);
  }

  /**
   * Get all images for an event
   * @param eventoId ID of the event
   * @returns Observable of the event images
   */
  getImagenesEvento(eventoId: string): Observable<ImagenEvento[]> {
    return this.http.get<ImagenEvento[]>(`${this.apiUrl}/evento/${eventoId}`)
      .pipe(
        map(imagenes => this.fixImageUrls(imagenes))
      );
  }

  /**
   * Delete an image
   * @param archivoId ID of the image
   * @returns Observable of the delete operation
   */
  deleteImagen(archivoId: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${archivoId}`);
  }
  
  /**
   * Copy images from one event to another
   * @param sourceEventoId Source event ID
   * @param targetEventoId Target event ID
   * @returns Observable of the copied images
   */
  copyImagenes(sourceEventoId: string, targetEventoId: string): Observable<ImagenEvento[]> {
    return this.http.post<ImagenEvento[]>(
      `${this.apiUrl}/copy/${sourceEventoId}/to/${targetEventoId}`, {}
    ).pipe(
      map(imagenes => this.fixImageUrls(imagenes))
    );
  }
  
  /**
   * Fixes image URLs that might have issues with double slashes or relative paths
   * @param images Array of image objects to fix
   * @returns Fixed array of image objects
   */
  private fixImageUrls(images: ImagenEvento[]): ImagenEvento[] {
    return images.map(img => {
      if (!img.url) return img;
      
      // Log the original URL for debugging
      console.log('URL original:', img.url);
      
      let fixedUrl = img.url;
      
      // Make sure we're using the correct API base
      const apiBase = environment.apiUrl;
      
      // Check if the URL is missing the correct base
      if (!fixedUrl.startsWith('http://') && !fixedUrl.startsWith('https://')) {
        console.log('URL is relative, adding base:', apiBase);
        // Handle relative URL by prepending the API base
        fixedUrl = `${apiBase}${fixedUrl.startsWith('/') ? '' : '/'}${fixedUrl}`;
      }
      
      // Fix double slashes in URL (except after protocol)
      fixedUrl = fixedUrl.replace(/(https?:\/\/)|(\/\/+)/g, (match, protocol) => {
        return protocol || '/';
      });
      
      // Log the fixed URL
      console.log('URL corregida final:', fixedUrl);
      
      // Return a new object to avoid mutating the original
      return {
        ...img,
        url: fixedUrl
      };
    });
  }
}