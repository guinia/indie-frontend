import { Component, OnInit, inject, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { CalendarioService } from '../../services/calendario.service';
import { AuthService } from '../../core/services/auth.service';
import { FechaBloqueadaResponseDTO } from '../../core/models/calendario.model';
import { firstValueFrom } from 'rxjs';
import Swal from 'sweetalert2';

interface DesbloquearFechasData {
  calendarioId: string;
  onReload?: () => void;
}

interface FechaBloqueadaCard {
  id: string;
  fechaInicio: string;
  fechaFin: string;
  motivo: string;
  rangoHorario?: string;
  todoElDia: boolean;
  selected: boolean;
}

@Component({
  selector: 'app-desbloquear-fechas',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './desbloquear-fechas.html',
  styleUrls: ['./desbloquear-fechas.scss']
})
export class DesbloquearFechas implements OnInit {
  
  private dialogRef = inject(DialogRef<DesbloquearFechas>);
  private calendarioService = inject(CalendarioService);
  private authService = inject(AuthService);
  
  public fechasBloqueadas: FechaBloqueadaCard[] = [];
  public loading = true;
  public error = '';
  public selectedCount = 0;

  constructor(@Inject(DIALOG_DATA) public data: DesbloquearFechasData) {}

  ngOnInit(): void {
    this.loadFechasBloqueadas();
  }

  public loadFechasBloqueadas(): void {
    if (!this.data.calendarioId) {
      this.error = 'No se pudo obtener el ID del calendario';
      this.loading = false;
      return;
    }

    this.loading = true;
    this.error = '';
    
    this.calendarioService.obtenerFechasBloqueadas(this.data.calendarioId)
      .subscribe({
        next: (fechas: FechaBloqueadaResponseDTO[]) => {
          this.procesarFechasBloqueadas(fechas);
          this.loading = false;
        },
        error: (error: any) => {
          console.error('❌ Error al cargar fechas bloqueadas:', error);
          this.error = 'Error al cargar las fechas bloqueadas. Intenta nuevamente.';
          this.loading = false;
        }
      });
  }

  private procesarFechasBloqueadas(fechas: FechaBloqueadaResponseDTO[]): void {
    this.fechasBloqueadas = fechas.map(fecha => ({
      id: fecha.id,
      fechaInicio: fecha.fechaInicio,
      fechaFin: fecha.fechaFin,
      motivo: fecha.motivo || 'No disponible',
      rangoHorario: this.formatearRangoHorario(fecha),
      todoElDia: fecha.todoElDia || false,
      selected: false
    }));
  }

  private formatearRangoHorario(fecha: FechaBloqueadaResponseDTO): string | undefined {
    if (fecha.todoElDia) {
      return undefined;
    }

    if (fecha.horaInicio && fecha.horaFin) {
      const horaInicio = this.formatearHora(fecha.horaInicio);
      const horaFin = this.formatearHora(fecha.horaFin);
      return `${horaInicio} a ${horaFin}`;
    }

    return undefined;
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
    
    return hora || '00:00';
  }

  public formatearRangoFechas(fechaInicio: string, fechaFin: string): string {
    try {
      const inicio = new Date(fechaInicio);
      const fin = new Date(fechaFin);
      
      const inicioFormatted = inicio.toLocaleDateString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
      
      const finFormatted = fin.toLocaleDateString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
      
      if (inicioFormatted === finFormatted) {
        return inicioFormatted;
      }
      
      return `${inicioFormatted} - ${finFormatted}`;
    } catch (error) {
      console.error('Error al formatear fechas:', error);
      return `${fechaInicio} - ${fechaFin}`;
    }
  }

  public onCheckboxChange(fecha: FechaBloqueadaCard): void {
    fecha.selected = !fecha.selected;
    this.updateSelectedCount();
  }

  private updateSelectedCount(): void {
    this.selectedCount = this.fechasBloqueadas.filter(f => f.selected).length;
  }

  public async onDesbloquear(): Promise<void> {
    const fechasSeleccionadas = this.fechasBloqueadas.filter(f => f.selected);
    
    if (fechasSeleccionadas.length === 0) {
      Swal.fire({
        icon: 'warning',
        title: 'Selección requerida',
        text: 'Debes seleccionar al menos una fecha para desbloquear.',
        confirmButtonColor: '#483186'
      });
      return;
    }

    // Mostrar confirmación
    const result = await Swal.fire({
      icon: 'question',
      title: '¿Estás seguro?',
      text: `Se desbloquearán ${fechasSeleccionadas.length} fecha(s). Esta acción no se puede deshacer.`,
      showCancelButton: true,
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sí, desbloquear',
      cancelButtonText: 'Cancelar'
    });

    if (result.isConfirmed) {
      await this.ejecutarDesbloqueo(fechasSeleccionadas);
    }
  }

  private async ejecutarDesbloqueo(fechasSeleccionadas: FechaBloqueadaCard[]): Promise<void> {
    try {
      // Mostrar loading
      Swal.fire({
        title: 'Desbloqueando fechas...',
        text: 'Por favor espera mientras se procesan las fechas.',
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
          Swal.showLoading();
        }
      });

      console.log('🚀 Iniciando desbloqueo de fechas:', fechasSeleccionadas.map(f => f.id));

      // Procesar eliminaciones una por una para mejor manejo de errores
      for (const fecha of fechasSeleccionadas) {
        try {
          console.log(`🗑️ Eliminando fecha ${fecha.id}...`);
          await firstValueFrom(this.calendarioService.eliminarFechaBloqueada(fecha.id));
          console.log(`✅ Fecha ${fecha.id} eliminada exitosamente`);
        } catch (error) {
          console.error(`❌ Error al eliminar fecha ${fecha.id}:`, error);
          throw new Error(`Error al eliminar fecha: ${error}`);
        }
      }

      console.log('✅ Todas las fechas eliminadas exitosamente');

      // Cerrar loading
      Swal.close();

      // Mostrar éxito
      await Swal.fire({
        icon: 'success',
        title: '¡Fechas desbloqueadas!',
        text: `Se han desbloqueado ${fechasSeleccionadas.length} fecha(s) exitosamente.`,
        confirmButtonColor: '#483186'
      });

      // Recargar datos del calendario padre
      if (this.data.onReload) {
        this.data.onReload();
      }

      // Cerrar modal
      this.onCerrar();

    } catch (error) {
      console.error('❌ Error al desbloquear fechas:', error);
      
      // Cerrar loading en caso de error
      Swal.close();
      
      await Swal.fire({
        icon: 'error',
        title: 'Error al desbloquear',
        text: 'Ocurrió un error al desbloquear las fechas. Por favor, intenta nuevamente.',
        confirmButtonColor: '#483186'
      });
    }
  }

  public onCerrar(): void {
    this.dialogRef.close();
  }
}