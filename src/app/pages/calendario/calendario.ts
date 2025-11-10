import { Component, inject, ViewChild, OnInit } from '@angular/core';
import { Calendar } from "../../components/calendar/calendar";
import { Dialog } from '@angular/cdk/dialog';
import { PublicarEvento } from '../../components/publicar-evento/publicar-evento';
import { BloquearFechas } from '../../components/bloquear-fechas/bloquear-fechas';
import { DesbloquearFechas } from '../../components/desbloquear-fechas/desbloquear-fechas';

interface BloquearFechasResult {
  fechaDesde: string;
  fechaHasta: string;
  accion: string;
  reload?: boolean;
  response?: any;
}

@Component({
  selector: 'app-calendario',
  standalone: true,
  imports: [Calendar],
  templateUrl: './calendario.html',
  styleUrl: './calendario.scss'
})
export class Calendario implements OnInit {
  private dialog = inject(Dialog);
  
  @ViewChild(Calendar) calendarComponent!: Calendar;
  
  ngOnInit(): void {
    console.log('Calendario page component initialized');
  }
  
  protected openModal(){
    console.log('Opening modal...');
    const dialogRef = this.dialog.open(PublicarEvento, {disableClose: true});
    
    // Recargar el calendario cuando se cierre el modal de publicar evento
    dialogRef.closed.subscribe((result) => {
      console.log('Modal de publicar evento cerrado con resultado:', result);
      // Recargar calendario tanto para eventos nuevos como para actualizaciones
      if (result === 'updated' || !result) {
        console.log('Recargando calendario...');
        this.reloadCalendar();
      }
    });
  }

  protected openBloquearFechasModal(selectedDate?: string, calendarioId?: string){
    const dialogRef = this.dialog.open(BloquearFechas, {
      disableClose: true,
      hasBackdrop: true,
      backdropClass: 'custom-backdrop',
      data: { 
        selectedDate,
        calendarioId,
        onReload: () => this.reloadCalendar()
      }
    });

    dialogRef.closed.subscribe((result: unknown) => {
      const typedResult = result as BloquearFechasResult;
      if (typedResult && typedResult.accion === 'bloquear') {
        console.log('Fechas bloqueadas exitosamente:', typedResult.fechaDesde, 'hasta', typedResult.fechaHasta);
        console.log('Respuesta del backend:', typedResult.response);
        
        // Recargar el calendario para mostrar los nuevos datos del backend
        if (typedResult.reload) {
          this.reloadCalendar();
        }
      }
    });
  }

  protected openUnblockModal() {
    // Obtener el ID del calendario desde el componente Calendar
    const calendarioId = this.calendarComponent?.calendario?.id;
    
    if (!calendarioId) {
      console.error('No se pudo obtener el ID del calendario');
      alert('Error: No se pudo obtener el calendario. Intenta recargar la página.');
      return;
    }
    
    const dialogRef = this.dialog.open(DesbloquearFechas, {
      disableClose: true,
      hasBackdrop: true,
      backdropClass: 'custom-backdrop',
      data: { 
        calendarioId,
        onReload: () => this.reloadCalendar()
      }
    });

    dialogRef.closed.subscribe((result: unknown) => {
      // Recargar calendario después de cerrar el modal
      this.reloadCalendar();
    });
  }

  private reloadCalendar(): void {
    if (this.calendarComponent) {
      this.calendarComponent.reloadData();
    }
  }

  onDateClicked(dateInfo: any) {
    console.log('Date clicked in parent component:', dateInfo);
    
    // Si la fecha tiene bloqueo completo, no hacer nada (ya fue manejado en el componente calendar)
    if (dateInfo.tieneBloqueoCompleto) {
      console.log('Fecha con bloqueo completo, click ignorado');
      return;
    }
    
    // Convertir la fecha del calendario al formato YYYY-MM-DD
    const selectedDate = dateInfo.dateStr;
    
    // Obtener el ID del calendario desde el componente Calendar
    const calendarioId = this.calendarComponent?.calendario?.id;
    console.log('Calendar ID:', calendarioId);
    
    // Si tiene bloqueo parcial, informar al usuario
    if (dateInfo.tieneBloqueoParcial) {
      console.log('Fecha con bloqueos horarios existentes, procediendo con precaución');
    }
    
    this.openBloquearFechasModal(selectedDate, calendarioId);
  }
}
