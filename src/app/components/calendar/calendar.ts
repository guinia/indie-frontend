import { Component, Input, OnInit, Output, EventEmitter, OnDestroy, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import daygridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import esLocale from '@fullcalendar/core/locales/es';
import { FullCalendarModule } from '@fullcalendar/angular';
import { CalendarioService } from '../../services/calendario.service';
import { AuthService } from '../../core/services/auth.service';
import { Subject, takeUntil } from 'rxjs';
import { Calendario, FechaBloqueadaResponseDTO } from '../../core/models/calendario.model';
import { CalendarioService } from '../../services/calendario.service';
import { AuthService } from '../../core/services/auth.service';
import { Subject, takeUntil } from 'rxjs';
import { Calendario, FechaBloqueadaResponseDTO } from '../../core/models/calendario.model';

@Component({
  selector: 'app-calendar',
  standalone: true,
  imports: [FullCalendarModule, CommonModule],
  imports: [FullCalendarModule, CommonModule],
  templateUrl: './calendar.html',
  styleUrls: ['./calendar.scss']
})
export class Calendar implements OnInit, OnDestroy, OnChanges {
  
  @Input() userId: string | null | undefined = null; // ID del usuario cuyo calendario se quiere mostrar
  @Output() dateClick = new EventEmitter<any>();
  
  public events: any[] = [];
  public options: any;
  public calendario: Calendario | null = null;
  public fechasBloqueadas: FechaBloqueadaResponseDTO[] = [];
  public loading = true;
  public error = '';

  private destroy$ = new Subject<void>();
  public currentUserId: string | null = null; // Usuario logueado (para permisos)
  public targetUserId: string | null = null; // Usuario cuyo calendario se muestra

  constructor(
    private calendarioService: CalendarioService,
    private authService: AuthService
  ) {
    // Obtener ID del usuario logueado (para permisos)
    this.currentUserId = this.authService.getCurrentUserId();
    console.log('Usuario logueado ID:', this.currentUserId);
    
    if (!this.currentUserId) {
      console.error('No hay usuario logueado o no se pudo obtener el ID');
      this.error = 'No hay usuario logueado. Por favor, inicia sesión.';
    }
  }

  ngOnInit(): void {
    console.log('Calendar component ngOnInit started');
    
    // Configurar el usuario objetivo
    this.setupTargetUser();
    
    // Inicializar options primero
    this.setupCalendarOptions();
    console.log('Calendar options initialized:', this.options);
    
    // Suscribirse a cambios del usuario actual
    this.authService.currentUser$
      .pipe(takeUntil(this.destroy$))
      .subscribe(user => {
        if (user) {
          console.log('Usuario cambió, recargando calendario para target:', this.targetUserId);
          this.currentUserId = user.id;
          this.loadCalendario();
        } else {
          console.log('Usuario deslogueado');
          this.currentUserId = null;
          this.error = 'No hay usuario logueado. Por favor, inicia sesión.';
          this.loading = false;
        }
      });
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Recargar calendario cuando cambia el userId input
    if (changes['userId'] && !changes['userId'].firstChange) {
      console.log('userId cambió, recargando calendario para:', this.userId);
      this.setupTargetUser();
      this.loadCalendario();
    }
  }

  private setupTargetUser(): void {
    // Usar el userId del input, o el del usuario logueado como fallback
    this.targetUserId = this.userId || this.currentUserId;
    console.log('Target user ID:', this.targetUserId);
    console.log('Current user ID:', this.currentUserId);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private setupCalendarOptions(): void {
    console.log('Setting up calendar options...');
    
    this.options = {
      plugins: [daygridPlugin, timeGridPlugin, interactionPlugin],
      defaultDate: new Date(),
      locale: esLocale,
      height: 'auto',
      height: 'auto',
      headerToolbar: {
        left: 'prev,next today',
        center: 'title',
        right: 'dayGridMonth,timeGridWeek,timeGridDay'
      },
      events: [], // Inicializar vacío
      dateClick: (info: any) => {
        console.log('Date clicked:', info);
        this.onDateClick(info);
      },
      dayCellClassNames: (arg: any) => {
        return this.getDayCellClasses(arg.date);
      }
    };
    
    console.log('Calendar options setup completed');
  }

  private loadCalendario(): void {
    this.loading = true;
    this.error = '';
    
    // Verificar que hay usuario objetivo para mostrar
    if (!this.targetUserId) {
      this.error = 'No se especificó qué usuario mostrar.';
      this.loading = false;
      return;
    }
    
    console.log('Cargando calendario para usuario ID:', this.targetUserId);
    console.log('URL:', `http://localhost:8080/api/calendario/usuario/id/${this.targetUserId}`);
    
    this.calendarioService.obtenerCalendarioPorUsuarioId(this.targetUserId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (calendario: Calendario) => {
          this.calendario = calendario;
          this.loadFechasBloqueadas();
        },
        error: (error: any) => {
          console.error('Error al cargar calendario desde backend:', error);
          
          // Verificar si es un error de conexión
          if (error.status === 0) {
            this.error = 'No se puede conectar al servidor backend. Verifica que esté ejecutándose en http://localhost:8080';
          } else if (error.status === 404) {
            this.error = `El usuario (ID: ${this.targetUserId}) no tiene calendario en el servidor.`;
          } else if (error.status === 500) {
            this.error = `Error interno del servidor: ${error.error?.message || 'Error desconocido'}`;
          } else {
            this.error = `Error del servidor (${error.status}): ${error.message || 'Error desconocido'}`;
          }
          
          this.loading = false;
        }
      });
  }

  private loadFechasBloqueadas(): void {
    if (!this.calendario?.id) {
      this.loadBasicCalendar();
      return;
    }
    
    console.log('Cargando calendario para usuario logueado ID:', this.currentUserId);
    console.log('URL:', `http://localhost:8080/api/calendario/usuario/id/${this.currentUserId}`);
    
    this.calendarioService.obtenerCalendarioPorUsuarioId(this.currentUserId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (calendario: Calendario) => {
          this.calendario = calendario;
          this.loadFechasBloqueadas();
        },
        error: (error: any) => {
          console.error('Error al cargar calendario desde backend:', error);
          
          // Verificar si es un error de conexión
          if (error.status === 0) {
            this.error = 'No se puede conectar al servidor backend. Verifica que esté ejecutándose en http://localhost:8080';
          } else if (error.status === 404) {
            this.error = `El usuario logueado (ID: ${this.currentUserId}) no tiene calendario en el servidor. Contacta al administrador.`;
          } else if (error.status === 500) {
            this.error = `Error interno del servidor: ${error.error?.message || 'Error desconocido'}`;
          } else {
            this.error = `Error del servidor (${error.status}): ${error.message || 'Error desconocido'}`;
          }
          
          this.loading = false;
        }
      });
  }

  private loadFechasBloqueadas(): void {
    if (!this.calendario?.id) {
      this.loadBasicCalendar();
      return;
    }

    this.calendarioService.obtenerFechasBloqueadas(this.calendario.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (fechas: FechaBloqueadaResponseDTO[]) => {
          this.fechasBloqueadas = fechas;
          this.updateCalendarEvents();
          this.loading = false;
        },
        error: (error: any) => {
          console.error('Error al cargar fechas bloqueadas:', error);
<<<<<<< HEAD
=======
          
          if (error.status === 0) {
            this.error = 'No se puede conectar al servidor para cargar fechas bloqueadas.';
          } else if (error.status === 404) {
            this.error = 'Calendario no encontrado en el servidor.';
          } else if (error.status === 500) {
            this.error = `Error interno del servidor al cargar fechas: ${error.error?.message || 'Error desconocido'}`;
          } else {
            this.error = `Error al cargar fechas bloqueadas (${error.status}): ${error.message || 'Error desconocido'}`;
          }
          
          this.loading = false;
        }
      });
  }

  private loadBasicCalendar(): void {
    this.fechasBloqueadas = []; // Inicializar vacío
    this.updateCalendarEvents();
    this.loading = false;
  }

    this.calendarioService.obtenerFechasBloqueadas(this.calendario.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (fechas: FechaBloqueadaResponseDTO[]) => {
          this.fechasBloqueadas = fechas;
          this.updateCalendarEvents();
          this.loading = false;
        },
        error: (error: any) => {
          console.error('Error al cargar fechas bloqueadas:', error);
>>>>>>> f757bf662e8039879359e19395df0a2997f2b234
          
          if (error.status === 0) {
            this.error = 'No se puede conectar al servidor para cargar fechas bloqueadas.';
          } else if (error.status === 404) {
            this.error = 'Calendario no encontrado en el servidor.';
          } else if (error.status === 500) {
            this.error = `Error interno del servidor al cargar fechas: ${error.error?.message || 'Error desconocido'}`;
          } else {
            this.error = `Error al cargar fechas bloqueadas (${error.status}): ${error.message || 'Error desconocido'}`;
          }
          
          this.loading = false;
        }
      });
  }

  private loadBasicCalendar(): void {
    this.fechasBloqueadas = []; // Inicializar vacío
    this.updateCalendarEvents();
    this.loading = false;
  }

  private updateCalendarEvents(): void {
    // Eventos de ejemplo (en una aplicación real vendrían del backend)
    this.events = [
      {
        title: "Evento 1",
        start: new Date(),
        description: "Descripción del evento 1",
        color: '#3498db'
        color: '#3498db'
      },
      {
        title: "Evento 2",
        start: new Date(new Date().getTime() + 24 * 60 * 60 * 1000), 
        description: "Descripción del evento 2",
        color: '#3498db'
        color: '#3498db'
      },
      {
        title: "Evento 3",
        start: new Date(new Date().getTime() + 48 * 60 * 60 * 1000),
        end: new Date(new Date().getTime() + 72 * 60 * 60 * 1000),
        description: "Descripción del evento 3",
        color: '#3498db'
        color: '#3498db'
      }
    ];

    // Agregar fechas bloqueadas como eventos normales
    this.fechasBloqueadas.forEach(fecha => {
      if (fecha.fechaInicio && fecha.fechaFin) {
        // El backend ahora devuelve fechas como strings LocalDate (YYYY-MM-DD)
        const fechaInicio = new Date(fecha.fechaInicio + 'T00:00:00');
        const fechaFin = new Date(fecha.fechaFin + 'T23:59:59');
        
        // Determinar el título según el tipo de bloqueo
        let title = '';
        const motivo = fecha.motivo || 'No disponible';
        
        if (fecha.todoElDia) {
          // Bloqueo de todo el día: solo mostrar motivo
          title = motivo;
        } else {
          // Bloqueo parcial: mostrar horario + motivo en formato HH:MM
          const horaInicio = this.formatearHora(fecha.horaInicio || '00:00');
          const horaFin = this.formatearHora(fecha.horaFin || '23:59');
          title = `${horaInicio} a ${horaFin}: ${motivo}`;
        }
        
        this.events.push({
          title: title,
          start: fechaInicio,
          end: fechaFin,
          allDay: fecha.todoElDia,
          color: '#dc3545', // Rojo para fechas bloqueadas
          textColor: '#ffffff',
          extendedProps: {
            motivo: fecha.motivo,
            tipo: 'bloqueada',
            todoElDia: fecha.todoElDia,
            horaInicio: fecha.horaInicio,
            horaFin: fecha.horaFin
          }
        });
      }
    });

    // Actualizar las opciones del calendario
    this.options = { ...this.options, events: this.events };
  }

  private getDayCellClasses(date: Date): string[] {
    const classes: string[] = [];
    // Ya no necesitamos clases especiales para fechas bloqueadas
    // Las fechas bloqueadas ahora se muestran como eventos normales
    return classes;
  }

  onDateClick(info: any): void {
    // Solo permitir interacción si es el calendario del usuario logueado
    if (this.targetUserId !== this.currentUserId) {
      console.log('No se puede interactuar con calendario de otro usuario');
      return;
    }

    // Verificar si la fecha tiene bloqueos
    const fechasBloqueadasEnEstaFecha = this.fechasBloqueadas.filter(fecha => {
      if (!fecha.fechaInicio || !fecha.fechaFin) return false;
      
      const fechaInicio = new Date(fecha.fechaInicio + 'T00:00:00');
      const fechaFin = new Date(fecha.fechaFin + 'T23:59:59');
      const clickedDate = new Date(info.date);
      const checkDate = new Date(clickedDate.getFullYear(), clickedDate.getMonth(), clickedDate.getDate());
      
      return checkDate >= new Date(fechaInicio.getFullYear(), fechaInicio.getMonth(), fechaInicio.getDate()) && 
             checkDate <= new Date(fechaFin.getFullYear(), fechaFin.getMonth(), fechaFin.getDate());
    });

    // Verificar si hay bloqueo completo (todo el día)
    const tieneBloqueoCompleto = fechasBloqueadasEnEstaFecha.some(fecha => fecha.todoElDia);
    
    if (tieneBloqueoCompleto) {
      // No emitir evento para fechas completamente bloqueadas
      return;
    }

    // Emitir el evento para que el componente padre lo maneje
    this.dateClick.emit({
      ...info,
      tieneBloqueoParcial: fechasBloqueadasEnEstaFecha.length > 0 && !tieneBloqueoCompleto,
      tieneBloqueoCompleto: tieneBloqueoCompleto,
      fechasBloqueadas: fechasBloqueadasEnEstaFecha
    });
  }

  private formatearHora(hora: string): string {
    // Si la hora ya está en formato HH:MM, devolverla tal como está
    if (hora && hora.match(/^\d{2}:\d{2}$/)) {
      return hora;
    }
    
    // Si la hora viene en formato HH:MM:SS, extraer solo HH:MM
    if (hora && hora.match(/^\d{2}:\d{2}:\d{2}$/)) {
      return hora.substring(0, 5);
    }
    
    // Si la hora viene en otro formato, intentar parsearla
    try {
      // Si es una hora como "09:30:00" o similar
      if (hora && hora.includes(':')) {
        const partes = hora.split(':');
        if (partes.length >= 2) {
          const horas = partes[0].padStart(2, '0');
          const minutos = partes[1].padStart(2, '0');
          return `${horas}:${minutos}`;
        }
      }
    } catch (error) {
      console.error('Error al formatear hora:', hora, error);
    }
    
    // Fallback: devolver la hora original o un valor por defecto
    return hora || '00:00';
  }

  // Método público para recargar datos después de bloquear fechas
  public reloadData(): void {
    this.loadCalendario();
  }

}
