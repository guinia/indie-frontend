import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import Swal from 'sweetalert2';

import { DataTableComponent, TableColumn } from '../../../components/data-table/data-table.component';
import { FormButtonComponent, FormInputComponent } from '../../../components/form/form-components.component';
import { BackupRecuperacionService, OperacionBDResponse } from '../../../services/panel-admin/backup-recuperacion.service';
import { HistorialOperacionesService, Operacion } from '../../../services/panel-admin/historial-operaciones.service';

@Component({
  selector: 'backup-recuperacion-page',
  standalone: true,
  imports: [DataTableComponent, FormButtonComponent, FormInputComponent, FormsModule],
  templateUrl: './backup-recuperacion.component.html',
  styleUrls: ['./backup-recuperacion.component.css']
})
export class BackupRecuperacionPage implements OnInit {
  private historialOperacionesService = inject(HistorialOperacionesService);
  private backupRecuperacionService = inject(BackupRecuperacionService);

  operaciones = signal<Operacion[]>([]);
  backupModalOpen = signal(false);
  restoreModalOpen = signal(false);
  backupSubmitting = signal(false);
  restoreSubmitting = signal(false);
  backupNameTouched = signal(false);
  restoreNameTouched = signal(false);

  backupName = '';
  restoreName = '';

  constructor() {
    this.cargarActividadReciente();
  }

  operacionesColumns: TableColumn[] = [
    { key: 'nombreOperacion', label: 'Nombre' },
    { key: 'tipo', label: 'Tipo de operación' },
    { key: 'fechaRealizacion', label: 'Fecha y hora' },
    { key: 'username', label: 'Iniciado por' },
    { key: 'estado', label: 'Estado', type: 'badge' }
  ];

  ngOnInit() {
    // Inicialización del componente
  }

  realizarBackupManual() {
    this.backupName = '';
    this.backupNameTouched.set(false);
    this.backupModalOpen.set(true);
  }

  realizarRecuperacion() {
    this.restoreName = '';
    this.restoreNameTouched.set(false);
    this.restoreModalOpen.set(true);
  }

  cerrarBackupModal() {
    if (!this.backupSubmitting()) {
      this.backupModalOpen.set(false);
      this.backupName = '';
      this.backupNameTouched.set(false);
    }
  }

  cerrarRestoreModal() {
    if (!this.restoreSubmitting()) {
      this.restoreModalOpen.set(false);
      this.restoreName = '';
      this.restoreNameTouched.set(false);
    }
  }

  onBackupNameInput(value: string) {
    this.backupName = value;
    this.backupNameTouched.set(true);
  }

  onRestoreNameInput(value: string) {
    this.restoreName = value;
    this.restoreNameTouched.set(true);
  }

  isBackupNameValid(): boolean {
    return this.isNombreOperacionValido(this.backupName);
  }

  isRestoreNameValid(): boolean {
    return this.isNombreOperacionValido(this.restoreName);
  }

  backupNameHasError(): boolean {
    return this.backupNameTouched() && !this.isBackupNameValid();
  }

  restoreNameHasError(): boolean {
    return this.restoreNameTouched() && !this.isRestoreNameValid();
  }

  backupNameErrorMessage(): string {
    return this.backupNameHasError() ? 'Debe ingresar mas de 5 caracteres.' : '';
  }

  restoreNameErrorMessage(): string {
    return this.restoreNameHasError() ? 'Debe ingresar mas de 5 caracteres.' : '';
  }

  async confirmarBackup() {
    const nombre = this.backupName.trim();
    if (this.backupSubmitting()) {
      return;
    }

    if (!this.isNombreOperacionValido(nombre)) {
      this.backupNameTouched.set(true);
      return;
    }

    this.backupSubmitting.set(true);
    try {
      const response = await firstValueFrom(this.backupRecuperacionService.crearBackup(nombre));
      this.backupModalOpen.set(false);
      this.backupName = '';
      this.backupNameTouched.set(false);
      this.cargarActividadReciente();
      this.mostrarExito('Backup realizada correctamente', response);
    } catch (error) {
      Swal.fire({
        icon: 'error',
        title: 'No se pudo realizar el backup',
        text: this.resolveErrorMessage(error),
        confirmButtonText: 'Aceptar'
      });
    } finally {
      this.backupSubmitting.set(false);
    }
  }

  async confirmarRestore() {
    const nombre = this.restoreName.trim();
    if (this.restoreSubmitting()) {
      return;
    }

    if (!this.isNombreOperacionValido(nombre)) {
      this.restoreNameTouched.set(true);
      return;
    }

    this.restoreSubmitting.set(true);
    try {
      const response = await firstValueFrom(this.backupRecuperacionService.restaurarBackup(nombre));
      this.restoreModalOpen.set(false);
      this.restoreName = '';
      this.restoreNameTouched.set(false);
      this.cargarActividadReciente();
      this.mostrarExito('Recuperación realizada correctamente', response);
    } catch (error) {
      Swal.fire({
        icon: 'error',
        title: 'No se pudo realizar la recuperación',
        text: this.resolveErrorMessage(error),
        confirmButtonText: 'Aceptar'
      });
    } finally {
      this.restoreSubmitting.set(false);
    }
  }

  irPanelAWS() {
    window.open('https://aws.amazon.com/console/', '_blank');
  }

  private cargarActividadReciente() {
    this.historialOperacionesService.getActividadReciente().subscribe({
      next: (data) => this.operaciones.set(data),
      error: (err) => console.error('Error cargando actividad', err)
    });
  }

  private mostrarExito(titulo: string, response?: OperacionBDResponse | null) {
    const detalle = this.resolveBackendMessage(response);
    Swal.fire({
      icon: 'success',
      title: titulo,
      text: detalle ?? undefined,
      timer: 2000,
      showConfirmButton: false
    });
  }

  private resolveBackendMessage(response?: OperacionBDResponse | null): string | undefined {
    if (!response) {
      return undefined;
    }
    return response.mensaje ?? response.message ?? response.detalle ?? response.detail ?? response.estado ?? undefined;
  }

  private resolveErrorMessage(error: unknown): string {
    if (!error) {
      return 'Error desconocido.';
    }
    if (typeof error === 'string') {
      return error;
    }
    if (error instanceof Error && error.message) {
      return error.message;
    }
    const maybeHttpError = error as { error?: any; message?: string };
    const payload = maybeHttpError?.error;
    if (payload) {
      return (
        payload.message ??
        payload.mensaje ??
        payload.detail ??
        payload.detalle ??
        payload.error ??
        'Error desconocido.'
      );
    }
    return maybeHttpError?.message ?? 'Error desconocido.';
  }

  private isNombreOperacionValido(nombre: string): boolean {
    return nombre.trim().length > 5;
  }
}
