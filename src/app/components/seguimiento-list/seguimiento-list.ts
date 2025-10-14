import { Component, EventEmitter, Input, OnChanges, OnInit, Output, OnDestroy, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SeguimientoService, UsuarioBasico } from '../../services/seguimiento.service';
import { Observable } from 'rxjs';
import { UserService } from '../../services/user.service';
import { Usuario } from '../../core/models/usuario.model';


@Component({
selector: 'app-seguimiento-list',
standalone: true,
imports: [CommonModule],
templateUrl: './seguimiento-list.html',
styleUrls: ['./seguimiento-list.scss'],
})

export class SeguimientoListComponent implements OnInit, OnChanges, OnDestroy {
/** username del perfil que estoy viendo */
  @Input() username!: string;
  @Input() tipo!: 'seguidores'|'seguidos';
  @Input() esPerfilPropio: boolean = false; // Nueva propiedad para saber si es el perfil propio
  @Output() close = new EventEmitter<void>();
  @Output() changed = new EventEmitter<'follow' | 'unfollow' | 'block'>();


usuarios: UsuarioBasico[] = [];
total = 0;
loading = false;
errorMsg = '';

avatarMap: Record<string, string> = {};
private _avatarObjs: string[] = [];
// Estado: si YO sigo a este usuario (clave: username)
followMap: Record<string, boolean> = {};
// Usuario actual para validaciones
usuarioActual: Usuario | null = null;


constructor(private segSrv: SeguimientoService, private userService: UserService) {
  // Obtener usuario actual para validaciones
  this.userService.getUsuarioActual().subscribe({
    next: (usuario: Usuario | null) => {
      this.usuarioActual = usuario;
    },
    error: (err) => console.error('Error al obtener usuario actual:', err)
  });
}

ngOnInit() {
  if (this.username && this.tipo) {
    this.cargar();
  }
}

  ngOnChanges(changes: SimpleChanges) {
    // Si cambian las propiedades principales, recargar
    if ((changes['username'] || changes['tipo']) && this.username && this.tipo) {
      this.cargar();
    }
    
    if (this.usuarios?.length) {
      // Primero obtener usuario actual si no lo tenemos
      if (!this.usuarioActual) {
        this.userService.getUsuarioActual().subscribe({
          next: (user: Usuario | null) => {
            this.usuarioActual = user;
            this.verificarSeguimientos();
          },
          error: (err: any) => {
            console.error('Error obteniendo usuario actual:', err);
            this.verificarSeguimientos(); // Continuar sin usuario actual
          }
        });
      } else {
        this.verificarSeguimientos();
      }
    }
  }


private cargar() {
  this.loading = true; this.errorMsg = ''; this.usuarios = []; this.total = 0;

  if (!this.username || !this.tipo) {
    this.loading = false;
    this.errorMsg = 'Faltan parámetros requeridos';
    return;
  }

  const obs$: Observable<any> = this.tipo === 'seguidores'
  ? this.segSrv.seguidoresDe(this.username)
  : this.segSrv.seguidosDe(this.username);

  obs$.subscribe({
    next: (r: any) => {
      if (this.tipo === 'seguidores') { 
        this.usuarios = r.seguidores || []; 
        this.total = r.totalSeguidores || 0; 
      } else { 
        this.usuarios = r.seguidos || []; 
        this.total = r.totalSeguidos || 0; 
      }
      this.loading = false;

      // cargar avatares
      const ids = Array.from(new Set(this.usuarios.map(u => u.id).filter(Boolean)));
      ids.forEach(id => {
        if (this.avatarMap[id]) return;
        this.userService.getFotoPerfilBlobById(id).subscribe({
          next: (blob: Blob) => {
            if (!blob || blob.size === 0) return;
            const url = URL.createObjectURL(blob);
            this.avatarMap[id] = url;
            this._avatarObjs.push(url);
          },
          error: () => { /* no avatar */ }
        });
      });
      
      // Verificar seguimientos después de cargar usuarios
      this.verificarSeguimientos();
      
      // Si el backend ya adjunta 'usuarioActualLoSigue', usarlo para poblar el mapa
      const withFlag = (this.usuarios || []).filter(u => typeof (u as any).usuarioActualLoSigue !== 'undefined');
      if (withFlag.length > 0) {
        withFlag.forEach(u => {
          const un = u.username || '';
          if (un) this.followMap[un] = !!(u as any).usuarioActualLoSigue;
        });
      } else {
        // Verificar relación de seguimiento por usuario (fallback)
        this.verificarSeguimientos();
      }
    },
    error: (e) => { 
      this.errorMsg = e?.error?.error || 'No se pudo cargar la lista'; 
      this.loading = false; 
    }
    });
  }

  private verificarSeguimientos() {
    this.followMap = {};
    if (!this.usuarios?.length) return;
    
    const usernames = Array.from(new Set(this.usuarios.map(u => u.username || '').filter(Boolean)));
    
    usernames.forEach(un => {
      this.segSrv.verificar(un).subscribe({
        next: (res) => { 
          const sigue = !!res?.sigue;
          this.followMap[un] = sigue;
        },
        error: (err) => { 
          this.followMap[un] = false; 
        }
      });
    });
  }


  // Métodos disponibles cuando es el perfil propio
  dejarDeSeguir(u: UsuarioBasico) {
    const username = u.username || '';
    if (!username) { this.errorMsg = 'No se encontró el username'; return; }

    this.errorMsg = '';
    this.segSrv.dejarDeSeguir(username).subscribe({
      next: () => { this.followMap[username] = false; this.cargar(); this.changed.emit('unfollow');},
      error: (e) => this.errorMsg = e?.error?.error || 'No se pudo dejar de seguir'
    });
  }

  // Método para verificar si un usuario es el usuario actual
  esUsuarioActual(usuario: UsuarioBasico): boolean {
    if (!this.usuarioActual || !usuario) return false;
    
    // Comparar por ID si ambos lo tienen
    if (this.usuarioActual.id && usuario.id) {
      return this.usuarioActual.id === usuario.id;
    }
    
    // Fallback: comparar por username
    if (this.usuarioActual.username && usuario.username) {
      return this.usuarioActual.username === usuario.username;
    }
    
    // Fallback: comparar por email
    if (this.usuarioActual.emailUsuario && usuario.emailUsuario) {
      return this.usuarioActual.emailUsuario === usuario.emailUsuario;
    }
    
    return false;
  }

  seguir(u: UsuarioBasico) {
    const username = u.username || '';
    if (!username) { this.errorMsg = 'No se encontró el username'; return; }

    this.errorMsg = ''; 
    this.segSrv.seguir(username).subscribe({
      next: () => { this.followMap[username] = true; this.cargar(); this.changed.emit('follow');},
      error: (e) => this.errorMsg = e?.error?.error || 'No se pudo seguir'
    });
  }

  bloquear(u: UsuarioBasico) {
    const username = u.username || '';
    if (!username) { this.errorMsg = 'No se encontró el username'; return; }

    this.errorMsg = '';
    this.segSrv.bloquear(username).subscribe({
      next: () => {this.cargar(); this.changed.emit('block');},
      error: (e) => this.errorMsg = e?.error?.error || 'No se pudo bloquear'
    });
  }

  ngOnDestroy(): void {
    try { this._avatarObjs.forEach(u => URL.revokeObjectURL(u)); } catch {}
    this._avatarObjs = [];
  }
}
