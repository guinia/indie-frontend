import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Dialog } from '@angular/cdk/dialog';
import { AsyncPipe } from '@angular/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { PublicarEvento } from '../publicar-evento/publicar-evento';
import { AuthService } from '../../core/services/auth.service';
import Swal from 'sweetalert2';
import { PermissionService } from '../../services/permission.service';

@Component({
  selector: 'app-dropdown',
  imports: [RouterLink, RouterLinkActive, AsyncPipe],
  templateUrl: './dropdown.html',
  styleUrl: './dropdown.scss'
})
export class Dropdown {
  private dialog = inject(Dialog);
  private router = inject(Router);
  private auth = inject(AuthService);
  public perm = inject(PermissionService);

  protected readonly isAdmin$: Observable<boolean> = this.auth.userRole$.pipe(
    map(role => this.auth.isRoleAdmin(role))
  );

  protected openModal(): void {
    this.dialog.open(PublicarEvento, { disableClose: true });
  }
  protected logout(){
    // Mostrar confirmación con SweetAlert2 antes de cerrar sesión
    Swal.fire({
      title: '¿Desea cerrar sesión?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Aceptar',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    }).then(result => {
      if (result.isConfirmed) {
        this.auth.logout();
      }
    });
    // No necesitamos navegar aquí ya que el servicio de autenticación se encarga de esto
  }
}
