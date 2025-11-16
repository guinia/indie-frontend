import { Component, Input, OnInit, Output, EventEmitter, OnDestroy, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import daygridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import esLocale from '@fullcalendar/core/locales/es';
import { FullCalendarModule } from '@fullcalendar/angular';
import { Router } from '@angular/router';
import { CalendarioService } from '../../services/calendario.service';
import { EventoService } from '../../services/evento.service';
import { AuthService } from '../../core/services/auth.service';
import { Subject, takeUntil } from 'rxjs';
import { Calendario, FechaBloqueadaResponseDTO } from '../../core/models/calendario.model';



@Component({
  selector: 'app-calendar',
  standalone: true,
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
    private router: Router,
    private calendarioService: CalendarioService,
    private authService: AuthService,
    private eventoService: EventoService
  ) {
    // Obtener ID del usuario logueado (para permisos)
    this.currentUserId = this.authService.getCurrentUserId();
    
    if (!this.currentUserId) {
      console.error('No hay usuario logueado o no se pudo obtener el ID');
      this.error = 'No hay usuario logueado. Por favor, inicia sesión.';
    }
  }

  ngOnInit(): void {
    // Configurar el usuario objetivo
    this.setupTargetUser();
    
    // Configurar el usuario objetivo
    this.setupTargetUser();
    
    // Inicializar options primero
    this.setupCalendarOptions();
    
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
      initialDate: new Date(),
      locale: esLocale,
      height: 'auto',
      headerToolbar: {
        left: 'prev,next today',
        center: 'title',
        right: 'dayGridMonth,timeGridWeek,timeGridDay'
      },
      events: [], // Inicializar vacío
      eventDisplay: 'block', // Mostrar eventos como bloques
      displayEventTime: false, // No mostrar hora automática para evitar duplicación con nuestros títulos
      // Configuración específica para mantener diferenciación visual
      dayMaxEvents: false, // No limitar eventos por día
      moreLinkClick: 'popover',
      dateClick: (info: any) => {
        this.onDateClick(info);
      },
      eventClick: (info: any) => {
        this.onEventClick(info);
      },
      dayCellClassNames: (arg: any) => {
        return this.getDayCellClasses(arg.date);
      }
    };
  }

  onEventClick(info: any): void {
    const eventoId = info?.event?.extendedProps?.eventoId || info?.event?.id;

    if (!eventoId) {
      return;
    }

    // Evitar que FullCalendar intente abrir URL por defecto
    if (info.jsEvent) {
      info.jsEvent.preventDefault();
    }

    this.router.navigate(['/evento', eventoId]);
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
    
    console.log('Cargando fechas bloqueadas para calendario ID:', this.calendario.id);
    
    this.calendarioService.obtenerFechasBloqueadas(this.calendario.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (fechas: FechaBloqueadaResponseDTO[]) => {
          this.fechasBloqueadas = fechas;
          this.updateCalendarEvents();
          // Una vez cargado el calendario base, fusionar colaboraciones
          this.mergeCollaborationsIntoCalendar();
        },
        error: (error: any) => {
          console.error('Error al cargar fechas bloqueadas:', error);
          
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
    this.events = [];
    
    // Procesar eventos reales del calendario DTO
    if (this.calendario?.fechas && this.calendario.fechas.length > 0) {
      
      this.calendario.fechas.forEach((fecha: any) => {
        
        if (fecha.tipo === 'EVENTO') {
          // Es un evento publicado
          
          // Crear fechas apropiadas según el tipo de evento
          let fechaInicio, fechaFin;
          const isAllDay = fecha.todoElDia === true;
          
          if (isAllDay) {
            // Para eventos de todo el día, FullCalendar necesita que la fecha de fin sea el día siguiente
            fechaInicio = fecha.fechaDesde; // String YYYY-MM-DD
            
            // Para eventos de todo el día, la fecha de fin debe ser el día siguiente
            const fechaFinDate = new Date(fecha.fechaHasta);
            fechaFinDate.setDate(fechaFinDate.getDate() + 1);
            fechaFin = fechaFinDate.toISOString().split('T')[0]; // YYYY-MM-DD del día siguiente
          } else {
            // Para eventos con horario, usar fecha + hora
            fechaInicio = new Date(fecha.fechaDesde + 'T' + (fecha.horaDesde || '00:00:00'));
            fechaFin = new Date(fecha.fechaHasta + 'T' + (fecha.horaHasta || '23:59:59'));
          }
          
          // Formatear título - mostrar rango horario para eventos no-allDay
          let title = fecha.eventoTitulo || 'Evento sin título';
          if (!isAllDay && fecha.horaDesde && fecha.horaHasta) {
            const horaInicio = this.formatearHora(fecha.horaDesde);
            const horaFin = this.formatearHora(fecha.horaHasta);
            title = `${horaInicio}-${horaFin}: ${title}`;
          }
          
          const evento = {
            title: title,
            start: fechaInicio,
            end: fechaFin,
            allDay: isAllDay,
            color: '#28a745', // Verde para todos los eventos
            textColor: '#ffffff',
            borderColor: '#28a745',
            backgroundColor: '#28a745',
            className: isAllDay ? 'evento-todo-dia' : 'evento-con-horario', // Clase CSS personalizada
            extendedProps: {
              tipo: 'evento',
              eventoId: fecha.eventoId,
              descripcion: fecha.eventoDescripcion,
              ubicacion: fecha.eventoUbicacion,
              organizador: fecha.eventoUsuarioNombre,
              username: fecha.eventoUsername,
              originalTodoElDia: fecha.todoElDia // Para debugging
            }
          };
          
          this.events.push(evento);
          
        } else if (fecha.tipo === 'BLOQUEO') {
          // Es un bloqueo de fecha
          
          // Crear fechas apropiadas según el tipo de bloqueo
          let fechaInicio, fechaFin;
          const isAllDay = fecha.todoElDia === true;
          
          if (isAllDay) {
            // Para bloqueos de todo el día, FullCalendar necesita que la fecha de fin sea el día siguiente
            fechaInicio = fecha.fechaDesde; // String YYYY-MM-DD
            
            // Para bloqueos de todo el día, la fecha de fin debe ser el día siguiente
            const fechaFinDate = new Date(fecha.fechaHasta);
            fechaFinDate.setDate(fechaFinDate.getDate() + 1);
            fechaFin = fechaFinDate.toISOString().split('T')[0]; // YYYY-MM-DD del día siguiente
          } else {
            // Para bloqueos con horario, usar fecha + hora específica
            fechaInicio = new Date(fecha.fechaDesde + 'T' + (fecha.horaDesde || '00:00:00'));
            fechaFin = new Date(fecha.fechaHasta + 'T' + (fecha.horaHasta || '23:59:59'));
          }
          
          // Determinar el título según el tipo de bloqueo
          const motivo = fecha.motivo || 'No disponible';
          let title;
          
          if (isAllDay) {
            title = motivo;
          } else {
            // Para bloqueos con horario, mostrar rango completo
            const horaInicio = this.formatearHora(fecha.horaDesde || '00:00');
            const horaFin = this.formatearHora(fecha.horaHasta || '23:59');
            title = `${horaInicio}-${horaFin}: ${motivo}`;
          }
          
          const bloqueo = {
            title: title,
            start: fechaInicio,
            end: fechaFin,
            allDay: isAllDay,
            color: isAllDay ? '#c567ff' : '#dc3545', // Violeta para todo el día, rojo para con horario
            textColor: '#ffffff',
            borderColor: isAllDay ? '#6f42c1' : '#dc3545',
            backgroundColor: isAllDay ? '#6f42c1' : '#dc3545',
            className: isAllDay ? 'bloqueo-todo-dia' : 'bloqueo-con-horario', // Clase CSS personalizada
            extendedProps: {
              tipo: 'bloqueo',
              motivo: fecha.motivo,
              todoElDia: fecha.todoElDia,
              horaInicio: fecha.horaDesde,
              horaFin: fecha.horaHasta
            }
          };
          
          this.events.push(bloqueo);
        }
      });
    } else {
      // No se encontraron fechas en el calendario
    }

    // Actualizar las opciones del calendario
    this.options = { ...this.options, events: this.events };
  }

  // Carga eventos donde el usuario objetivo es colaborador y los agrega al calendario
  private mergeCollaborationsIntoCalendar(): void {
    if (!this.targetUserId) {
      this.loading = false;
      return;
    }

    this.eventoService.getEventosComoColaborador(this.targetUserId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (colabs: any[]) => {
          if (!Array.isArray(colabs) || colabs.length === 0) {
            this.options = { ...this.options, events: this.events };
            this.loading = false;
            return;
          }

          const existingIds = new Set(
            this.events
              .map(e => (e?.extendedProps && (e.extendedProps as any).eventoId) ? (e.extendedProps as any).eventoId : null)
              .filter((v: any) => !!v)
          );

          colabs.forEach(ev => {
            const evId = ev.id || ev.eventoId;
            if (evId && existingIds.has(evId)) return; // evitar duplicados

            // Determinar fecha/hora de inicio
            let start: Date | string | null = null;
            if (ev.fechaHoraEvento) {
              start = new Date(ev.fechaHoraEvento);
            } else if (ev.fecha || ev.fechaEvento) {
              // fallback si solo viene fecha
              const fechaStr = ev.fecha || ev.fechaEvento;
              const horaStr = ev.hora || ev.horaEvento || '00:00';
              start = new Date(`${fechaStr}T${horaStr.length === 5 ? horaStr + ':00' : horaStr}`);
            }

            // Si no tenemos fecha, omitir
            if (!start) return;

            const titleBase = ev.titulo || ev.tituloEvento || 'Evento';
            const title = `[Colaboración] ${titleBase}`;

            const end = (start instanceof Date) ? new Date(start.getTime() + 60 * 60 * 1000) : undefined;
            const eventObj: any = {
              title,
              start,
              end,
              allDay: false,
              color: '#17a2b8', // color distinto para colaboraciones
              textColor: '#ffffff',
              borderColor: '#17a2b8',
              backgroundColor: '#17a2b8',
              className: 'evento-colaboracion',
              extendedProps: {
                tipo: 'evento',
                eventoId: evId,
                descripcion: ev.descripcion || ev.eventoDescripcion || '',
                ubicacion: ev.ubicacion || ev.eventoUbicacion || '',
                organizador: ev.creadorNombre || ev.creador?.nombreCompleto || ev.creador?.username || '',
                username: ev.creador?.username || ''
              }
            };

            this.events.push(eventObj);
          });

          // Actualizar calendario con los nuevos eventos fusionados
          this.options = { ...this.options, events: this.events };
          this.loading = false;
        },
        error: () => {
          // Si falla la carga de colaboraciones, continuar con lo existente
          this.options = { ...this.options, events: this.events };
          this.loading = false;
        }
      });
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
    // Si no hay hora, devolver default
    if (!hora || hora === '') {
      return '00:00';
    }
    
    // Convertir a string si no lo es
    const horaStr = String(hora).trim();
    
    // Si la hora ya está en formato HH:MM, devolverla tal como está
    if (horaStr.match(/^\d{1,2}:\d{2}$/)) {
      const partes = horaStr.split(':');
      const horas = partes[0].padStart(2, '0');
      const minutos = partes[1].padStart(2, '0');
      return `${horas}:${minutos}`;
    }
    
    // Si la hora viene en formato HH:MM:SS, extraer solo HH:MM
    if (horaStr.match(/^\d{1,2}:\d{2}:\d{2}$/)) {
      const partes = horaStr.split(':');
      const horas = partes[0].padStart(2, '0');
      const minutos = partes[1].padStart(2, '0');
      return `${horas}:${minutos}`;
    }
    
    // Si es solo números (ej: "21" para "21:00")
    if (horaStr.match(/^\d{1,2}$/)) {
      const horas = horaStr.padStart(2, '0');
      return `${horas}:00`;
    }
    
    // Intentar limpiar y parsear
    try {
      if (horaStr.includes(':')) {
        const partes = horaStr.split(':');
        if (partes.length >= 2) {
          // Limpiar cada parte de caracteres no numéricos
          const horas = partes[0].replace(/\D/g, '').padStart(2, '0');
          const minutos = partes[1].replace(/\D/g, '').padStart(2, '0');
          
          if (horas && minutos && !isNaN(parseInt(horas)) && !isNaN(parseInt(minutos))) {
            return `${horas}:${minutos}`;
          }
        }
      }
    } catch (error) {
      console.error('Error al formatear hora:', hora, error);
    }
    
    // Fallback final
    return '00:00';
  }

  // Método público para recargar datos después de bloquear fechas
  public reloadData(): void {
    this.loadCalendario();
  }

}
