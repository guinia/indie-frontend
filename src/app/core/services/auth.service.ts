import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { tap, catchError, map, take } from 'rxjs/operators';
import { of, Observable, BehaviorSubject } from 'rxjs';
import { JwtHelperService } from '@auth0/angular-jwt';
import { SubTipoUsuario } from '../models/subTipoUsuario.model';
import { environment } from '../../../environments/environment';
import { Usuario } from '../models/usuario.model';
import { Router } from '@angular/router';

interface DecodedToken {
  sub: string; // email del usuario
  id: string;  // id del usuario
  nombre: string;
  apellido: string;
  exp: number;
}

interface UserDetails {
  id: string;
  email: string;
  nombre: string;
  apellido: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private apiUrl = `${environment.apiUrl}/api/auth`;
  private jwtHelper = new JwtHelperService();
  private currentUserSubject = new BehaviorSubject<UserDetails | null>(this.getUserFromToken());
  private userRoleSubject = new BehaviorSubject<string | null>(null);
  private roleLoaded = false;
  
  currentUser$ = this.currentUserSubject.asObservable();
  userRole$ = this.userRoleSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router
  ) {
    // Verificar token al iniciar servicio
    if (this.getToken()) {
      this.updateUserDetails();
    }
  }

  login(data: { emailUsuario: string; password: string }) {
    return this.http.post<any>(`${this.apiUrl}/login`, data).pipe(
      tap(response => {
        console.log('Respuesta de login:', response);
        
        // Guardar el token
        localStorage.setItem('token', response.token);
        this.resetUserRoleCache();
        
        // Intentar actualizar los detalles del usuario
        this.updateUserDetails();
        this.loadUserRole(true).pipe(take(1)).subscribe();
        
        // Verificar si tenemos el ID del usuario
        const userId = this.getCurrentUserId();
        console.log('ID de usuario después de login:', userId);
      })
    );
  }
  
  private getUserFromToken(): UserDetails | null {
    const token = this.getToken();
    if (!token) return null;
    
    try {
      const decodedToken = this.jwtHelper.decodeToken(token);
      console.log('Token decodificado:', decodedToken);
      
      // Verificar si el token ha expirado
      const isExpired = this.jwtHelper.isTokenExpired(token);
      console.log('¿Token expirado?', isExpired);
      
      if (isExpired) {
        this.logout();
        return null;
      }
      
      // Verificar estructura del token para extraer datos correctamente
      // Los campos pueden variar según cómo se generó el token en el backend
      const id = decodedToken.id || decodedToken.userId || decodedToken.sub;
      const email = decodedToken.email || decodedToken.sub;
      const nombre = decodedToken.nombre || decodedToken.name || '';
      const apellido = decodedToken.apellido || decodedToken.lastName || '';
      
      console.log('Datos extraídos del token:', { id, email, nombre, apellido });
      
      if (!id) {
        console.warn('No se pudo extraer ID del usuario del token');
        return null;
      }
      
      return { id, email, nombre, apellido };
    } catch (error) {
      console.error('Error al decodificar token:', error);
      return null;
    }
  }
  
  private updateUserDetails(): void {
    const userDetails = this.getUserFromToken();
    this.currentUserSubject.next(userDetails);
  }

  register(data: { nombreUsuario: string; emailUsuario: string; password: string }) {
    return this.http.post(`${this.apiUrl}/register`, data);
  }

  logout() {
    localStorage.removeItem('token');
    this.currentUserSubject.next(null);
    this.resetUserRoleCache();
    
    // Si estamos en la página de inicio, recargar la página en lugar de solo navegar
    if (this.router.url === '/' || this.router.url === '/home') {
      window.location.reload();
    } else {
      // Para otras páginas, redireccionar al home
      this.router.navigate(['/home']);
    }
  }

  getToken() {
    return localStorage.getItem('token');
  }

  isAuthenticated() {
    return !!this.getToken();
  }
  
  getCurrentUser(): UserDetails | null {
    return this.currentUserSubject.value;
  }
  
  getCurrentUserId(): string | null {
    const user = this.getCurrentUser();
    return user ? user.id : null;
  }

  loadUserRole(force = false): Observable<string | null> {
    if (this.roleLoaded && !force) {
      return of(this.userRoleSubject.value);
    }

    const userId = this.getCurrentUserId();
    if (!userId) {
      this.roleLoaded = true;
      this.userRoleSubject.next(null);
      return of(null);
    }

    return this.http.get<Usuario>(`${environment.apiUrl}/api/usuario/${userId}/tipo-usuario`).pipe(
      map(user => this.extractRoleNameFromUser(user)),
      tap(role => {
        this.userRoleSubject.next(role);
        this.roleLoaded = true;
      }),
      catchError(error => {
        console.error('No se pudo obtener el tipo de usuario', error);
        this.userRoleSubject.next(null);
        this.roleLoaded = true;
        return of(null);
      })
    );
  }

  isRoleAdmin(role: string | null | undefined): boolean {
    const normalized = this.normalizeRole(role);
    return normalized === 'administrador' || normalized === 'admin';
  }

  isAdmin(): boolean {
    const cachedRole = this.userRoleSubject.value;
    if (cachedRole) {
      return this.isRoleAdmin(cachedRole);
    }
    return this.isAdminFromToken();
  }

  requestPasswordReset(email: string): Observable<string> {
    return this.http.post(`${this.apiUrl}/request-password-reset`, { email }, { responseType: 'text' as const });
  }

  validateResetToken(token: string): Observable<{ valid: boolean }> {
    return this.http.get<{ valid: boolean }>(`${this.apiUrl}/validate-reset-token?token=${token}`);
  }

  resetPassword(token: string, newPassword: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/reset-password`, { 
      token, 
      newPassword 
    });
  }

  getSubTipoUsuario(): Observable<SubTipoUsuario[]> {
    return this.http.get<SubTipoUsuario[]>(`${this.apiUrl}/sub-tipo-todos`);
  }

  private resetUserRoleCache(): void {
    this.roleLoaded = false;
    this.userRoleSubject.next(null);
  }

  private extractRoleNameFromUser(user: Usuario | null | undefined): string | null {
    if (!user) return null;

    const candidates: string[] = [];
    const tipo = (user as any)?.tipoUsuario;

    if (typeof tipo === 'string') {
      candidates.push(tipo);
    } else if (tipo && typeof tipo === 'object') {
      candidates.push(
        (tipo as any).nombreTipoUsuario,
        (tipo as any).tipoUsuario
      );
    }

    const subTipo = (user as any)?.subTipoUsuario;
    if (typeof subTipo === 'string') {
      candidates.push(subTipo);
    } else if (subTipo && typeof subTipo === 'object') {
      candidates.push(
        (subTipo as any).nombreSubTipoUsuario,
        (subTipo as any).tipoUsuario
      );
      const subTipoTipo = (subTipo as any)?.tipoUsuario;
      if (typeof subTipoTipo === 'string') {
        candidates.push(subTipoTipo);
      } else if (subTipoTipo && typeof subTipoTipo === 'object') {
        candidates.push(
          (subTipoTipo as any).nombreTipoUsuario,
          (subTipoTipo as any).tipoUsuario
        );
      }
    }

    const role = candidates
      .map(value => (typeof value === 'string' ? value.trim() : ''))
      .find(value => !!value);

    return role || null;
  }

  private normalizeRole(role: string | null | undefined): string {
    return (role || '').toString().trim().toLowerCase();
  }

  private isAdminFromToken(): boolean {
    const token = this.getToken();
    if (!token) {
      return false;
    }
    try {
      const decoded: any = this.jwtHelper.decodeToken(token) || {};
      const candidates: string[] = [];

      const possibleFields = [
        decoded.tipoUsuario,
        decoded.role,
        decoded.rol
      ];

      possibleFields.forEach(value => {
        if (typeof value === 'string') {
          candidates.push(value);
        }
      });

      if (Array.isArray(decoded.roles)) {
        decoded.roles.forEach((value: any) => {
          if (typeof value === 'string') {
            candidates.push(value);
          }
        });
      }

      return candidates.some(value => this.isRoleAdmin(value));
    } catch (error) {
      console.warn('No se pudo determinar rol del token', error);
      return false;
    }
  }
}
