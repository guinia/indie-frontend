import { Component, inject, OnInit, Inject } from '@angular/core';
import { DialogRef, DIALOG_DATA } from '@angular/cdk/dialog';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { CalendarioService } from '../../services/calendario.service';
import { BloquearFechasDTO, FechaBloqueadaResponseDTO } from '../../core/models/calendario.model';
import { NotifyService } from '../../core/services/notify.service';

@Component({
  selector: 'app-bloquear-fechas',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule],
  templateUrl: './bloquear-fechas.html',
  styleUrl: './bloquear-fechas.scss'
})
export class BloquearFechas implements OnInit {
  private dialogRef = inject(DialogRef);
  private calendarioService = inject(CalendarioService);
  private notifyService = inject(NotifyService);
  
  today = new Date().toISOString().split('T')[0]; // Fecha de hoy en formato YYYY-MM-DD
  isLoading = false;
  fechasBloqueadas: FechaBloqueadaResponseDTO[] = []; // Almacenar fechas ya bloqueadas
  
  rangoForm = new FormGroup({
    fechaDesde: new FormControl('', [Validators.required]),
    fechaHasta: new FormControl('', [Validators.required]),
    todoElDia: new FormControl(true), // Por defecto todo el día
    horaInicio: new FormControl(''),
    horaFin: new FormControl(''),
    motivo: new FormControl('')
  });

  constructor(@Inject(DIALOG_DATA) public data: { 
    selectedDate?: string, 
    calendarioId?: string,
    username?: string,
    onReload?: () => void  // Callback para recargar el calendario padre
  }) {}

  ngOnInit() {
    // Cargar fechas bloqueadas existentes
    if (this.data?.calendarioId) {
      this.cargarFechasBloqueadas();
    }

    // Si se proporciona una fecha seleccionada, usarla como valor por defecto
    if (this.data?.selectedDate) {
      this.rangoForm.patchValue({
        fechaDesde: this.data.selectedDate,
        fechaHasta: this.data.selectedDate
      });
    }

    // Inicializar el estado de "todo el día"
    this.onTodoElDiaChange(true); // Por defecto está marcado como todo el día

    // Validación personalizada para el rango de fechas
    this.rangoForm.get('fechaDesde')?.valueChanges.subscribe(() => {
      this.validateDateRange();
    });
    
    this.rangoForm.get('fechaHasta')?.valueChanges.subscribe(() => {
      this.validateDateRange();
    });

    // Validar rango de tiempo cuando cambian las horas
    this.rangoForm.get('horaInicio')?.valueChanges.subscribe(() => {
      this.validateTimeRange();
    });
    
    this.rangoForm.get('horaFin')?.valueChanges.subscribe(() => {
      this.validateTimeRange();
    });

    // Manejar checkbox de "todo el día"
    this.rangoForm.get('todoElDia')?.valueChanges.subscribe(todoElDia => {
      this.onTodoElDiaChange(todoElDia || false);
    });
  }

  onTodoElDiaChange(todoElDia: boolean) {
    const horaInicio = this.rangoForm.get('horaInicio');
    const horaFin = this.rangoForm.get('horaFin');

    if (todoElDia) {
      // Si es todo el día, deshabilitar y limpiar los campos de hora
      horaInicio?.setValue('');
      horaFin?.setValue('');
      horaInicio?.disable();
      horaFin?.disable();
    } else {
      // Si no es todo el día, habilitar los campos de hora
      horaInicio?.enable();
      horaFin?.enable();
      // Agregar validaciones requeridas para las horas
      horaInicio?.setValidators([Validators.required]);
      horaFin?.setValidators([Validators.required]);
    }
    horaInicio?.updateValueAndValidity();
    horaFin?.updateValueAndValidity();
  }

  validateTimeRange() {
    const todoElDia = this.rangoForm.get('todoElDia')?.value;
    if (todoElDia) return; // No validar horas si es todo el día

    const horaInicio = this.rangoForm.get('horaInicio')?.value;
    const horaFin = this.rangoForm.get('horaFin')?.value;
    const fechaDesde = this.rangoForm.get('fechaDesde')?.value;
    const fechaHasta = this.rangoForm.get('fechaHasta')?.value;
    
    if (horaInicio && horaFin && fechaDesde && fechaHasta) {
      // Si es el mismo día, validar que la hora de inicio sea menor que la de fin
      if (fechaDesde === fechaHasta && horaInicio >= horaFin) {
        this.rangoForm.get('horaFin')?.setErrors({ invalidTimeRange: true });
      } else {
        // Limpiar errores de rango de tiempo
        const currentErrors = this.rangoForm.get('horaFin')?.errors;
        if (currentErrors && currentErrors['invalidTimeRange']) {
          delete currentErrors['invalidTimeRange'];
          this.rangoForm.get('horaFin')?.setErrors(Object.keys(currentErrors).length ? currentErrors : null);
        }
      }
    }
  }

  validateDateRange() {
    const fechaDesde = this.rangoForm.get('fechaDesde')?.value;
    const fechaHasta = this.rangoForm.get('fechaHasta')?.value;
    
    if (fechaDesde && fechaHasta) {
      if (new Date(fechaHasta) <= new Date(fechaDesde)) {
        this.rangoForm.get('fechaHasta')?.setErrors({ invalidRange: true });
      } else {
        this.rangoForm.get('fechaHasta')?.setErrors(null);
      }
    }
  }

  /**
   * Cargar fechas bloqueadas existentes del calendario
   */
  cargarFechasBloqueadas() {
    if (!this.data?.calendarioId) {
      console.warn('No se puede cargar fechas bloqueadas: calendarioId no disponible');
      return;
    }

    console.log('Cargando fechas bloqueadas para calendario:', this.data.calendarioId);
    
    this.calendarioService.obtenerFechasBloqueadas(this.data.calendarioId).subscribe({
      next: (fechas) => {
        this.fechasBloqueadas = fechas || [];
        console.log('Fechas bloqueadas cargadas:', this.fechasBloqueadas.length);
        
        // Log detallado de cada fecha bloqueada
        this.fechasBloqueadas.forEach((fecha, index) => {
          console.log(`Fecha ${index + 1}:`, {
            id: fecha.id,
            fechaInicio: fecha.fechaInicio,
            fechaFin: fecha.fechaFin,
            todoElDia: fecha.todoElDia,
            horaInicio: fecha.horaInicio,
            horaFin: fecha.horaFin,
            motivo: fecha.motivo
          });
        });
        
        console.log('Fechas bloqueadas cargadas correctamente');
      },
      error: (error) => {
        console.error('Error al cargar fechas bloqueadas:', error);
        this.fechasBloqueadas = [];
        this.notifyService.error('No se pudieron cargar las fechas bloqueadas existentes', 'Error', 3000);
      }
    });
  }

  /**
   * Verificar si dos rangos de fechas y horarios se solapan
   */
  verificarSolapamiento(
    fecha1Inicio: string, fecha1Fin: string, todo1Dia: boolean, 
    hora1Inicio: string | null | undefined, hora1Fin: string | null | undefined,
    fecha2Inicio: string, fecha2Fin: string, todo2Dia: boolean, 
    hora2Inicio: string | null | undefined, hora2Fin: string | null | undefined
  ): boolean {
    console.log('Verificando solapamiento entre:');
    console.log('Rango 1:', { 
      fechas: `${fecha1Inicio} - ${fecha1Fin}`, 
      todoElDia: todo1Dia,
      horas: todo1Dia ? 'Todo el día' : `${hora1Inicio} - ${hora1Fin}`
    });
    console.log('Rango 2:', { 
      fechas: `${fecha2Inicio} - ${fecha2Fin}`, 
      todoElDia: todo2Dia,
      horas: todo2Dia ? 'Todo el día' : `${hora2Inicio} - ${hora2Fin}`
    });

    const d1Inicio = new Date(fecha1Inicio);
    const d1Fin = new Date(fecha1Fin);
    const d2Inicio = new Date(fecha2Inicio);
    const d2Fin = new Date(fecha2Fin);

    console.log('Fechas convertidas:');
    console.log('    Rango 1:', d1Inicio.toLocaleDateString(), '-', d1Fin.toLocaleDateString());
    console.log('    Rango 2:', d2Inicio.toLocaleDateString(), '-', d2Fin.toLocaleDateString());

    // Verificar solapamiento de fechas
    const fechasSolapan = !(d1Fin < d2Inicio || d1Inicio > d2Fin);
    console.log(' ¿Las fechas se solapan?', fechasSolapan);
    
    if (!fechasSolapan) {
      console.log('No hay solapamiento de fechas');
      return false;
    }

    // Si ambos son "todo el día", hay solapamiento
    if (todo1Dia && todo2Dia) {
      console.log('Ambos son "todo el día" - HAY SOLAPAMIENTO');
      return true;
    }

    // Si uno es "todo el día" y el otro no, hay solapamiento SOLO si el bloqueo de "todo el día" 
    // no permite excepciones horarias (en este caso, permitiremos bloqueos horarios específicos)
    if (todo1Dia && !todo2Dia) {
      console.log('Rango 1 es "todo el día" pero rango 2 es horario específico - PERMITIR (sin solapamiento)');
      return false; // Permitir bloqueos horarios específicos sobre días bloqueados completamente
    }
    
    if (!todo1Dia && todo2Dia) {
      console.log('Rango 2 es "todo el día" pero rango 1 es horario específico - HAY SOLAPAMIENTO');
      return true; // No permitir bloqueo de "todo el día" si ya hay bloqueos horarios específicos
    }

    // Si ninguno es "todo el día", verificar solapamiento de horarios en fechas coincidentes
    if (!hora1Inicio || !hora1Fin || !hora2Inicio || !hora2Fin) {
      console.log('Faltan horas, asumiendo solapamiento por seguridad');
      return true;
    }

    console.log('Verificando horarios...');

    // Verificar si las fechas son exactamente las mismas
    if (fecha1Inicio === fecha2Inicio && fecha1Fin === fecha2Fin) {
      console.log('Mismas fechas exactas, verificando horarios...');
      
      // Mismas fechas, verificar horarios
      const [h1I, m1I] = hora1Inicio.split(':').map(Number);
      const [h1F, m1F] = hora1Fin.split(':').map(Number);
      const [h2I, m2I] = hora2Inicio.split(':').map(Number);
      const [h2F, m2F] = hora2Fin.split(':').map(Number);

      const minutos1Inicio = h1I * 60 + m1I;
      const minutos1Fin = h1F * 60 + m1F;
      const minutos2Inicio = h2I * 60 + m2I;
      const minutos2Fin = h2F * 60 + m2F;

      console.log('Horarios en minutos:');
      console.log('    Rango 1:', minutos1Inicio, '-', minutos1Fin);
      console.log('    Rango 2:', minutos2Inicio, '-', minutos2Fin);

      // Verificar solapamiento de horarios
      const horariosSolapan = !(minutos1Fin <= minutos2Inicio || minutos1Inicio >= minutos2Fin);
      console.log(' ¿Los horarios se solapan?', horariosSolapan);
      
      return horariosSolapan;
    }

    // Para rangos de fechas más complejos, verificar día por día
    console.log('Rangos de fechas complejos, verificando día por día...');
    
    // Iterar por cada día del primer rango
    const currentDate = new Date(d1Inicio);
    while (currentDate <= d1Fin) {
      const currentDateStr = currentDate.toISOString().split('T')[0];
      
      // Verificar si esta fecha está en el segundo rango
      if (currentDate >= d2Inicio && currentDate <= d2Fin) {
        console.log(`Fecha ${currentDateStr} está en ambos rangos`);
        
        // Si llegamos aquí, hay solapamiento de fechas, verificar horarios para esta fecha
        const [h1I, m1I] = hora1Inicio.split(':').map(Number);
        const [h1F, m1F] = hora1Fin.split(':').map(Number);
        const [h2I, m2I] = hora2Inicio.split(':').map(Number);
        const [h2F, m2F] = hora2Fin.split(':').map(Number);

        const minutos1Inicio = h1I * 60 + m1I;
        const minutos1Fin = h1F * 60 + m1F;
        const minutos2Inicio = h2I * 60 + m2I;
        const minutos2Fin = h2F * 60 + m2F;

        const horariosSolapan = !(minutos1Fin <= minutos2Inicio || minutos1Inicio >= minutos2Fin);
        
        if (horariosSolapan) {
          console.log(`HAY SOLAPAMIENTO en ${currentDateStr} con horarios:`, 
            `${hora1Inicio}-${hora1Fin} vs ${hora2Inicio}-${hora2Fin}`);
          return true;
        }
      }
      
      currentDate.setDate(currentDate.getDate() + 1);
    }

    console.log('No hay solapamiento de horarios');
    return false;
  }

  get isFormValid(): boolean {
    const basicValid = this.rangoForm.valid && 
                      this.rangoForm.get('fechaDesde')?.value !== '' && 
                      this.rangoForm.get('fechaHasta')?.value !== '';
    
    const todoElDia = this.rangoForm.get('todoElDia')?.value;
    
    if (todoElDia) {
      return basicValid; // Solo validar campos básicos para "todo el día"
    } else {
      // Si no es todo el día, también validar que las horas estén completas
      const horaInicio = this.rangoForm.get('horaInicio')?.value;
      const horaFin = this.rangoForm.get('horaFin')?.value;
      return basicValid && !!horaInicio && !!horaFin;
    }
  }

  onBloquearFechas() {
    if (!this.isLoading) {
      this.isLoading = true;
      
      const fechaDesde = this.rangoForm.get('fechaDesde')?.value;
      const fechaHasta = this.rangoForm.get('fechaHasta')?.value;
      const todoElDia = this.rangoForm.get('todoElDia')?.value;
      const horaInicio = this.rangoForm.get('horaInicio')?.value;
      const horaFin = this.rangoForm.get('horaFin')?.value;
      const motivo = this.rangoForm.get('motivo')?.value;
      
      // Validar que tenemos el ID del calendario
      if (!this.data?.calendarioId) {
        this.notifyService.error('No se encontró el ID del calendario', 'Error', 5000);
        this.isLoading = false;
        return;
      }

      // Validar fechas requeridas
      if (!fechaDesde || !fechaHasta) {
        this.notifyService.error('Las fechas desde y hasta son requeridas', 'Error de validación', 5000);
        this.isLoading = false;
        return;
      }

      // Validaciones adicionales para horarios
      if (!todoElDia) {
        if (!horaInicio || !horaFin) {
          this.notifyService.error('Las horas de inicio y fin son requeridas cuando no es todo el día', 'Error de validación', 5000);
          this.isLoading = false;
          return;
        }

        // Validar formato de hora (HH:mm)
        const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
        if (!timeRegex.test(horaInicio) || !timeRegex.test(horaFin)) {
          this.notifyService.error('Formato de hora inválido. Use HH:mm (ej: 09:30)', 'Error de validación', 5000);
          this.isLoading = false;
          return;
        }
      }

      // VALIDACIÓN DE CONFLICTOS ANTES DE ENVIAR AL BACKEND
      console.log('Validando conflictos antes del envío...');
      
      const solapamiento = this.fechasBloqueadas.find(fechaBloqueada => {
        return this.verificarSolapamiento(
          fechaDesde, fechaHasta, todoElDia || false, horaInicio, horaFin,
          fechaBloqueada.fechaInicio, fechaBloqueada.fechaFin, 
          fechaBloqueada.todoElDia || false, fechaBloqueada.horaInicio, fechaBloqueada.horaFin
        );
      });

      if (solapamiento) {
        console.log('Se detectó conflicto con fecha existente:', solapamiento);
        
        // Mostrar SweetAlert con mensaje simple
        this.notifyService.warning(
          'Error: fecha/s seleccionada/s bloqueada/s',
          'Error de validación',
          5000
        );
        
        this.isLoading = false;
        return;
      }

      console.log('No hay conflictos, procediendo con el bloqueo...');

      // Construir el DTO
      const bloquearFechasDTO: BloquearFechasDTO = {
        calendarioId: this.data.calendarioId,
        fechaInicio: fechaDesde!,
        fechaFin: fechaHasta!,
        todoElDia: todoElDia || false
      };

      // Solo agregar campos de hora si NO es todo el día
      if (!todoElDia && horaInicio && horaFin) {
        bloquearFechasDTO.horaInicio = horaInicio;
        bloquearFechasDTO.horaFin = horaFin;
      }

      // Agregar campos opcionales solo si tienen valor
      if (motivo && motivo.trim()) {
        bloquearFechasDTO.motivo = motivo.trim();
      }

      console.log('Enviando datos al backend:', bloquearFechasDTO);

      this.calendarioService.bloquearFechas(bloquearFechasDTO).subscribe({
        next: (response) => {
          this.isLoading = false;
          console.log('Respuesta del backend:', response);
          this.notifyService.success('Fechas bloqueadas exitosamente', '¡Éxito!', 6000);
          
          // Llamar al callback para recargar el calendario padre si está disponible
          if (this.data?.onReload) {
            this.data.onReload();
          }
          
          // Cerrar el modal con la respuesta
          this.dialogRef.close({
            fechaDesde,
            fechaHasta,
            motivo,
            accion: 'bloquear',
            response: response,
            reload: true
          });
        },
        error: (error) => {
          this.isLoading = false;
          console.error('Error al bloquear fechas:', error);
          
          let errorMessage = 'Error desconocido';
          if (error.status === 400) {
            errorMessage = 'Datos inválidos. Verifique las fechas y horarios seleccionados.';
          } else if (error.status === 404) {
            errorMessage = 'Calendario no encontrado.';
          } else if (error.status === 500) {
            errorMessage = 'Error interno del servidor.';
          } else if (error.status === 0) {
            errorMessage = 'No se puede conectar al servidor.';
          }

          this.notifyService.error(errorMessage, 'Error al bloquear fechas', 8000);
        }
      });
    }
  }

  onCancelar() {
    this.dialogRef.close();
  }
}