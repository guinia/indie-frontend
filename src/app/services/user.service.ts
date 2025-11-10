// user.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, BehaviorSubject } from 'rxjs';
import { environment } from '../../environments/environment';
import { Usuario } from '../core/models/usuario.model';


@Injectable({ providedIn: 'root' })
export class UserService {
  private apiUrl = `${environment.apiUrl}/api/usuario`;
  private usuarioActualSubject = new BehaviorSubject<Usuario | null>(null);
  public usuarioActual$ = this.usuarioActualSubject.asObservable();

  constructor(private http: HttpClient) {
    this.verificarSesion();
  }

  /** Trae el usuario según el token (principal del JWT) */
  fetchMe(): Observable<Usuario> {
    return this.http.get<Usuario>(`${this.apiUrl}/me`);
  }

  /** Si hay token pero no hay usuario en storage, lo pide a /me */
  private async verificarSesion(): Promise<void> {
    const token = localStorage.getItem('token');
    const usuarioGuardado = localStorage.getItem('usuarioActual');

    if (!token) return;

    if (usuarioGuardado) {
      try {
        const usuario = JSON.parse(usuarioGuardado) as Usuario;
        this.usuarioActualSubject.next(usuario);
        return;
      } catch {
        this.cerrarSesion();
        return;
      }
    }

    // Hay token pero no hay usuario guardado: lo pedimos al backend
    await this.setMe();
  }

  async setMe(): Promise<void> {
    const u = await this.fetchMe().toPromise();
    if (u) {
      localStorage.setItem('usuarioActual', JSON.stringify(u));
      this.usuarioActualSubject.next(u);
    }
  }

  /** Actualiza el cache local y notifica a los suscriptores con un usuario ya conocido */
  publishUsuarioActual(u: Usuario): void {
    if (!u) return;
    try {
      localStorage.setItem('usuarioActual', JSON.stringify(u));
    } catch {}
    this.usuarioActualSubject.next(u);
  }

  /** Guardar token y resolver /me; publica el usuario */
  async hydrateFromToken(token: string): Promise<void> {
    localStorage.setItem('token', token);
    await this.setMe();
  }

  /** Limpia sesión y notifica */
  cerrarSesion(): void {
    localStorage.removeItem('token');
    localStorage.removeItem('usuarioActual');
    this.usuarioActualSubject.next(null);
  }

  /** Acceso observable al usuario actual */
  getUsuarioActual(): Observable<Usuario | null> {
    return this.usuarioActual$;
  }

  /** Helpers útiles para UI */
  estaLogueado(): boolean {
    return this.usuarioActualSubject.value !== null;
  }

  getIdUsuarioActual(): string | null {
    const usuario = this.usuarioActualSubject.value;
    return usuario ? usuario.id : null;
  }

  /** Endpoints que tus páginas usan */
  getPerfilPorId(id: string): Observable<Usuario> {
    return this.http.get<Usuario>(`${this.apiUrl}/${id}`);
  }

  getPerfilPorUsername(username: string): Observable<Usuario> {
    return this.http.get<Usuario>(`${this.apiUrl}/por-username`, { params: { username } });
  }

  // Verifica si un username ya existe. Devuelve true si está tomado por otro usuario.
  checkUsernameTaken(username: string, currentUserId?: string | null): Observable<boolean> {
    const u = (username || '').trim();
    if (!u) {
      return new Observable<boolean>(sub => { sub.next(false); sub.complete(); });
    }
    return new Observable<boolean>(subscriber => {
      this.getPerfilPorUsername(u).subscribe({
        next: (user) => {
          const taken = !!user && (!currentUserId || user.id !== currentUserId);
          subscriber.next(taken);
          subscriber.complete();
        },
        error: () => {
          // Si no se encuentra (404) u otro error, asumir disponible
          subscriber.next(false);
          subscriber.complete();
        }
      });
    });
  }

  updatePerfil(email: string, usuario: Usuario): Observable<Usuario> {
    return this.http.put<Usuario>(`${this.apiUrl}/update-me`, { email, ...usuario });
  }

  changePassword(email: string, passwordData: { currentPassword: string; newPassword: string }): Observable<string> {
    return this.http.post(`${this.apiUrl}/change-password`, { email, ...passwordData }, { responseType: 'text' as const });
  }

  // ============= Foto de perfil =============
  uploadFotoPerfil(file: File): Observable<any> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post(`${this.apiUrl}/foto-perfil`, form);
  }

  deleteFotoPerfil(): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/foto-perfil`);
  }

  tieneFotoPerfil(): Observable<boolean> {
    return this.http.get<boolean>(`${this.apiUrl}/me/tiene-foto`);
  }

  getFotoPerfilUrlById(id: string): string {
    return `${this.apiUrl}/${id}/foto-perfil`;
  }

  getMiFotoPerfilUrl(): string {
    return `${this.apiUrl}/me/foto-perfil`;
  }

  // Descargar foto de perfil como Blob (con Authorization del interceptor)
  getFotoPerfilBlobById(id: string) {
    return this.http.get(this.getFotoPerfilUrlById(id), { responseType: 'blob' });
  }

  getMiFotoPerfilBlob() {
    return this.http.get(this.getMiFotoPerfilUrl(), { responseType: 'blob' });
  }

  /**
   * Obtiene los artistas más recientes, limitados a 4
   * @returns Observable con los 4 artistas más recientes
   */
  getArtistasRecientes(): Observable<Usuario[]> {
    return this.http.get<Usuario[]>(`${this.apiUrl}/artistas-recientes`);
  }

  /**
   * Top usuarios por cantidad de seguidores para un tipo (ARTISTA / ESTABLECIMIENTO)
   */
  getTopPorSeguidores(tipo: 'ARTISTA'|'ESTABLECIMIENTO', limit: number = 10): Observable<Usuario[]> {
    const params = { tipo, limit: String(limit) } as any;
    return this.http.get<Usuario[]>(`${this.apiUrl}/top-por-seguidores`, { params });
  }

}
