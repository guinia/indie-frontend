import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ImageProxyService {
  constructor(private http: HttpClient) { }

  /**
   * Obtiene una imagen como blob para evitar problemas de CORS
   * @param url URL de la imagen a obtener
   * @returns Observable con el blob de la imagen
   */
  getImage(url: string): Observable<Blob> {
    if (!url) {
      return throwError('URL de imagen no proporcionada');
    }
    
    // Extract the image filename from the URL
    const getFilename = (imgUrl: string): string => {
      const parts = imgUrl.split('/');
      return parts[parts.length - 1];
    };
    
    // Get the auth token if available
    const token = localStorage.getItem('authToken');
    
    // Configure headers to include authentication if available
    let headers = new HttpHeaders({
      'Accept': 'image/jpeg, image/png, image/gif, image/webp, */*'
    });
    
    // Add authorization header if token is available
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    
    // Try direct access first with auth headers
    return this.http.get(url, { 
      responseType: 'blob',
      headers,
      withCredentials: true // Include credentials (cookies) with the request
    }).pipe(
      catchError(error => {
        console.error(`Error al cargar la imagen desde ${url}:`, error);
        
        // If direct access fails with 403, try alternate approach using public endpoint
        if (error.status === 403 || error.status === 401) {
          console.log('Intentando acceso alternativo a la imagen');
          
          // Try to access the image through public endpoint
          const filename = getFilename(url);
          const publicUrl = `${environment.apiUrl}/api/public/images/${filename}`;
          
          console.log(`Intentando URL pública: ${publicUrl}`);
          
          return this.http.get(publicUrl, { 
            responseType: 'blob',
            // No need for auth headers here - it's a public endpoint
          }).pipe(
            catchError(altError => {
              console.error(`Error al cargar la imagen desde URL pública ${publicUrl}:`, altError);
              return throwError(altError);
            })
          );
        }
        
        return throwError(error);
      })
    );
  }
}