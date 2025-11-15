import { Component, OnInit } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { EventDetailModalComponent } from '../../components/event-detail-modal/event-detail-modal';
import { EventoService } from '../../services/evento.service';
import { ArchivoEventoService } from '../../services/archivo-evento.service';
import { UserService } from '../../services/user.service';
import { InteresService } from '../../services/interes.service';
import { ColaboradoresService } from '../../services/colaboradores.service';
import { ColaboracionApiService } from '../../core/services/colaboracion-api.service';
import Swal from 'sweetalert2';
import { Usuario } from '../../core/models/usuario.model';
import { NavigationHistoryService } from '../../services/navigation-history.service';

@Component({
  selector: 'app-evento-detalle',
  standalone: true,
  imports: [CommonModule, EventDetailModalComponent],
  template: `
    <div class="evento-detalle-container">
      @if (loading) {
        <div class="loading-container">
          <div class="spinner"></div>
          <p>Cargando evento...</p>
        </div>
      } @else if (error) {
        <div class="error-container">
          <h2>Error al cargar el evento</h2>
          <p>{{ errorMessage }}</p>
          <button class="btn-primary" (click)="volverAtras()">Volver</button>
        </div>
      } @else {
        <app-event-detail-modal
          [isOpen]="true"
          [id]="evento?.id || ''"
          [title]="evento?.titulo || ''"
          [date]="evento?.fecha || ''"
          [time]="evento?.hora || ''"
          [location]="evento?.ubicacionTexto || evento?.ubicacion || ''"
          [image]="evento?.imagenPrincipal || evento?.imagenes?.[0] || ''"
          [creator]="evento?.creador || ''"
          [collaborator]="evento?.colaborador || ''"
          [collaborators]="colaboradores"
          [interested]="evento?.interesados || 0"
          [description]="evento?.descripcion || ''"
          [status]="evento?.estado || 'PUBLICADO'"
          [fechaHoraEvento]="evento?.fechaHoraEvento || ''"
          [showEditButton]="false"
          [showStatusLabel]="false"
          [isCollaborator]="canRenunciar"
          (closed)="volverAtras()"
          (interestChanged)="onInterestChanged($event)"
          (renunciar)="onRenunciar()"
        ></app-event-detail-modal>
        
      }
    </div>
  `,
  styles: `
    .evento-detalle-container {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: rgba(0, 0, 0, 0.75);
      z-index: 1000;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    
    .loading-container, .error-container {
      background-color: #1a1a2e;
      padding: 30px;
      border-radius: 10px;
      text-align: center;
      color: white;
      max-width: 400px;
    }
    
    .spinner {
      width: 40px;
      height: 40px;
      border: 4px solid rgba(255, 255, 255, 0.3);
      border-radius: 50%;
      border-top-color: #9c27b0;
      margin: 0 auto 20px;
      animation: spin 1s linear infinite;
    }
    
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    
    .btn-primary {
      background-color: #9c27b0;
      color: white;
      border: none;
      padding: 10px 20px;
      border-radius: 4px;
      cursor: pointer;
      margin-top: 20px;
    }

    .btn-renunciar {
      background: transparent;
      border: 1px solid rgba(255,255,255,0.4);
      color: #fff;
      border-radius: 20px;
      padding: 8px 16px;
      cursor: pointer;
      transition: all .2s;
    }
    .btn-renunciar:hover { border-color: #C567FF; color: #C567FF; }
  `
})
export class EventoDetalleComponent implements OnInit {
  evento: any = null;
  loading = true;
  error = false;
  errorMessage = '';
  colaboradores: Usuario[] = [];
  canRenunciar = false;
  private eventoId: string | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private eventoService: EventoService,
    private archivoEventoService: ArchivoEventoService,
    private userService: UserService,
    private interesService: InteresService,
    private colaboradoresService: ColaboradoresService,
    private colabApi: ColaboracionApiService,
    private navigationHistory: NavigationHistoryService
  ) {}

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      const eventoId = params['id']; this.eventoId = eventoId;
      if (eventoId) {
        this.cargarEvento(eventoId);
        this.verificarColaboradorAceptado(eventoId);
      } else {
        this.error = true;
        this.errorMessage = 'No se ha especificado un ID de evento válido.';
        this.loading = false;
      }
    });
  }

  private verificarColaboradorAceptado(eventoId: string) {
    const uid = this.userService.getIdUsuarioActual?.();
    if (!uid) { this.canRenunciar = false; return; }
    this.colabApi.buscarPorUsuarioEventoEstado(uid, eventoId, 'ACEPTADA').subscribe({
      next: () => { this.canRenunciar = true; },
      error: () => { this.canRenunciar = false; }
    });
  }

  onRenunciar(): void {
    if (!this.eventoId) return;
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
      this.colabApi.renunciar(this.eventoId!).subscribe({
        next: () => {
          this.canRenunciar = false;
          Swal.fire({ icon: 'success', title: 'Has renunciado a colaborar', timer: 1800, showConfirmButton: false, background: '#261C38', color: '#ffffff' });
        },
        error: () => {
          Swal.fire({ icon: 'error', title: 'No se pudo renunciar', text: 'Inténtalo nuevamente más tarde.', background: '#261C38', color: '#ffffff' });
        }
      });
    });
  }

  cargarEvento(id: string): void {
    this.eventoService.getEventoPorId(id).subscribe({
      next: (eventoOriginal: any) => {
        console.log('Evento cargado (original):', eventoOriginal);
        
        // Procesamos los datos para asegurar que tengan el formato correcto
        // que espera el componente EventDetailModal
        const evento: any = {
          ...eventoOriginal,
          // Formatear fecha y hora si no vienen ya formateadas
          fecha: eventoOriginal.fecha || this.formatDateForDisplay(eventoOriginal.fechaHoraEvento),
          hora: eventoOriginal.hora || this.formatTimeForDisplay(eventoOriginal.fechaHoraEvento),
          ubicacionTexto: eventoOriginal.ubicacionTexto || eventoOriginal.ubicacion,
        };
        
        this.evento = evento;
        
        // Cargar datos del creador si se tiene un ID
        this.cargarDatosCreador(eventoOriginal);
        
        // Procesar y cargar datos de colaboradores
        this.cargarDatosColaboradores(eventoOriginal);

        console.log('Evento procesado para mostrar:', this.evento);
        console.log('Colaboradores procesados:', this.colaboradores);
        
        this.loading = false;
      },
      error: (err: any) => {
        console.error('Error al cargar el evento:', err);
        this.error = true;
        this.errorMessage = 'No se pudo cargar el evento solicitado. Por favor, inténtelo de nuevo más tarde.';
        this.loading = false;
      }
    });
  }

  // Cargar datos completos del creador
  private cargarDatosCreador(evento: any): void {
    console.log("Cargando datos del creador para:", evento);
    
    // Si tenemos idUsuario directamente, es el ID del creador
    if (evento.idUsuario) {
      console.log("Usando idUsuario como ID del creador:", evento.idUsuario);
      this.userService.getPerfilPorId(evento.idUsuario).subscribe({
        next: (usuario: Usuario) => {
          console.log('Datos completos del creador (por idUsuario):', usuario);
          // Usar el nombre completo construyendo con nombre + apellido o username
          const nombreCompleto = usuario.nombreUsuario && usuario.apellidoUsuario 
            ? `${usuario.nombreUsuario} ${usuario.apellidoUsuario}`
            : usuario.username;
          this.evento.creador = nombreCompleto || usuario.username || 'Usuario';
        },
        error: (error: any) => {
          console.error('Error al cargar datos del creador (por idUsuario):', error);
          // Usamos lo que tenemos disponible
          this.evento.creador = 'Usuario';
        }
      });
      return;
    }
    
    // Si no hay evento o no hay información del creador
    if (!evento || (!evento.creador && !evento.idUsuario)) {
      console.log("No hay datos del creador disponibles");
      this.evento.creador = 'Usuario Desconocido';
      return;
    }
    
    // Si el creador es un objeto con id, obtenemos datos completos
    if (typeof evento.creador === 'object' && evento.creador.id) {
      console.log("Creador es un objeto con ID:", evento.creador);
      this.userService.getPerfilPorId(evento.creador.id).subscribe({
        next: (usuario: Usuario) => {
          console.log('Datos completos del creador (por objeto):', usuario);
          // Usar el nombre completo construyendo con nombre + apellido o username
          const nombreCompleto = usuario.nombreUsuario && usuario.apellidoUsuario 
            ? `${usuario.nombreUsuario} ${usuario.apellidoUsuario}`
            : usuario.username;
          this.evento.creador = nombreCompleto || usuario.username || 'Usuario';
        },
        error: (error: any) => {
          console.error('Error al cargar datos del creador (por objeto):', error);
          // Usamos lo que tenemos disponible
          this.evento.creador = this.formatCreador(evento.creador);
        }
      });
    } else {
      // Si no tiene ID o no es un objeto, usamos lo que tenemos
      console.log("Usando datos básicos del creador:", evento.creador);
      this.evento.creador = this.formatCreador(evento.creador);
    }
  }
  
  // Cargar datos completos de colaboradores
  private cargarDatosColaboradores(evento: any): void {
    // Inicializamos array vacío
    this.colaboradores = [];
    
    console.log("Procesando colaboradores con datos:", evento);
    
    // Veo en los logs que 'colaboradoresIds' es un array con los IDs
    if (evento.colaboradoresIds && Array.isArray(evento.colaboradoresIds)) {
      console.log("Encontrados IDs de colaboradores:", evento.colaboradoresIds);
      
      // Para cada ID, cargar los datos completos del usuario
      evento.colaboradoresIds.forEach((id: string) => {
        console.log("Cargando datos para colaborador ID:", id);
        this.userService.getPerfilPorId(id).subscribe({
          next: (usuario: Usuario) => {
            console.log(`Datos completos del colaborador ${id}:`, usuario);
            // Guardar el usuario completo como colaborador
            this.colaboradores.push(usuario);
          },
          error: (error: any) => {
            console.error(`Error al cargar datos del colaborador ${id}:`, error);
            // Si falla, crear un colaborador mínimo con el ID
            this.colaboradores.push({
              id: id,
              username: 'Colaborador',
              emailUsuario: '', // Campo requerido por el tipo Usuario
              password: '',    // Campo requerido por el tipo Usuario
            } as Usuario);
          }
        });
      });
    } else {
      console.log("No se encontraron IDs de colaboradores en formato esperado");
      
      // Plan B: verificar otros formatos de colaboradores
      let colaboradoresTemp: any[] = [];
      
      // Caso 1: colaboradores es un array
      if (evento.colaboradores && Array.isArray(evento.colaboradores)) {
        colaboradoresTemp = evento.colaboradores;
        console.log("Usando campo 'colaboradores' (array):", colaboradoresTemp);
      } 
      // Caso 2: hay un colaborador principal pero no es un array
      else if (evento.colaborador) {
        colaboradoresTemp = [evento.colaborador];
        console.log("Usando campo 'colaborador' (single):", colaboradoresTemp);
      }
      
      // Procesar los colaboradores encontrados
      colaboradoresTemp.forEach(col => {
        if (typeof col === 'object' && col.id) {
          console.log("Cargando datos para colaborador (objeto):", col);
          this.userService.getPerfilPorId(col.id).subscribe({
            next: (usuario: Usuario) => {
              console.log(`Datos completos del colaborador ${col.id}:`, usuario);
              this.colaboradores.push(usuario);
            },
            error: (error: any) => {
              console.error(`Error al cargar datos del colaborador ${col.id}:`, error);
              // Si falla, usar los datos que tenemos
              const colaboradorSimple = this.formatColaborador(col);
              this.colaboradores.push({
                id: colaboradorSimple.id,
                username: colaboradorSimple.username,
                emailUsuario: '', // Campo requerido por el tipo Usuario
                password: '',    // Campo requerido por el tipo Usuario
              } as Usuario);
            }
          });
        } else if (typeof col === 'string') {
          // El colaborador es directamente un ID
          console.log("Cargando datos para colaborador (string ID):", col);
          this.userService.getPerfilPorId(col).subscribe({
            next: (usuario: Usuario) => {
              console.log(`Datos completos del colaborador ${col}:`, usuario);
              this.colaboradores.push(usuario);
            },
            error: (error: any) => {
              console.error(`Error al cargar datos del colaborador ${col}:`, error);
              this.colaboradores.push({
                id: col,
                username: 'Colaborador',
                emailUsuario: '', // Campo requerido por el tipo Usuario
                password: '',    // Campo requerido por el tipo Usuario
              } as Usuario);
            }
          });
        }
      });
    }
  }

  // Formatear datos del creador
  private formatCreador(creador: any): string {
    if (!creador) return '';
    
    // Puede ser un objeto o directamente un string
    if (typeof creador === 'string') {
      return creador;
    }
    
    return creador.username || creador.nombreCompleto || creador.nombre || '';
  }

  // Formatear datos de un colaborador
  private formatColaborador(colaborador: any): any {
    if (!colaborador) return null;
    
    // Si es un string, convertirlo a un objeto con username
    if (typeof colaborador === 'string') {
      return {
        id: 'temp-id',
        username: colaborador
      };
    }
    
    // Si ya es un objeto, asegurarse de que tenga las propiedades necesarias
    let displayName = 'Colaborador';
    if (colaborador.username) {
      displayName = colaborador.username;
    } else if (colaborador.nombreUsuario && colaborador.apellidoUsuario) {
      displayName = `${colaborador.nombreUsuario} ${colaborador.apellidoUsuario}`;
    } else if (colaborador.nombreUsuario) {
      displayName = colaborador.nombreUsuario;
    } else if (colaborador.nombre) {
      displayName = colaborador.nombre;
    }
    
    return {
      id: colaborador.id || 'temp-id',
      username: displayName
    };
  }

  // Utilidades para formatear fechas
  private formatDateForDisplay(isoDate: string): string {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    
    // Formato "DD MMM"
    const day = date.getDate();
    const month = date.toLocaleString('es-AR', { month: 'short' }).toUpperCase();
    
    return `${day} ${month}`;
  }

  private formatTimeForDisplay(isoDate: string): string {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    
    // Formato "HH:MM hs"
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    
    return `${hours}:${minutes} hs`;
  }

  // En lugar de cargar colaboradores por separado, podríamos usar el servicio de usuario
  // para obtener información adicional si es necesario
  cargarColaboradoresAdicionales(eventoId: string): void {
    // Implementar solo si se necesita información adicional de colaboradores
    console.log('Cargando información adicional para colaboradores de evento:', eventoId);
    // Método de ejemplo que podría implementarse si es necesario
  }

  volverAtras(): void {
    const previousUrl = this.navigationHistory.getPreviousUrl();

    if (previousUrl && previousUrl !== this.router.url) {
      this.router.navigateByUrl(previousUrl);
      return;
    }

    if (window.history.length > 1) {
      this.location.back();
      return;
    }

    this.router.navigate(['/eventos']);
  }

  onInterestChanged(eventData: { id: string | number, isInterested: boolean }): void {
    // No necesitamos hacer nada especial aquí, el componente modal maneja el interés
    console.log('Interest changed:', eventData);
  }
}
