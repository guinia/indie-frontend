import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class AuthAlertService {
  constructor(private router: Router, private authService: AuthService) {}

  /**
   * Shows a login required alert and redirects to login if confirmed
   * @returns boolean - True if user is already authenticated, false otherwise
   */
  showLoginRequiredAlert(): boolean {
    if (this.authService.isAuthenticated()) {
      return true;
    }
    
    Swal.fire({
      title: '¡Únete a la comunidad indie!',
      html: `
        <div style="text-align: center;">
          <img src="assets/logo/dark-theme/1.png" alt="INDIE Logo" style="max-width: 150px; margin-bottom: 0px;">
          <div style="background: linear-gradient(135deg, #9c27b0, #673ab7); padding: 15px; border-radius: 8px; margin-bottom: 15px; color: white;">
            <p style="font-size: 16px; margin-bottom: 10px;">Para disfrutar de todas las funcionalidades y conectar con la escena indie, necesitas iniciar sesión.</p>
            <p style="font-size: 14px; color: rgba(255, 255, 255, 0.85);">¡Descubre eventos, conecta con artistas y forma parte de la comunidad!</p>
          </div>
          <div style="display: flex; justify-content: center; margin-top: 10px;">
            <div style="display: inline-block; margin: 0 5px; text-align: center;">
              <i class="bi bi-calendar-event" style="font-size: 24px; color: #9c27b0;"></i>
              <p style="margin-top: 5px; font-size: 12px;">Eventos</p>
            </div>
            <div style="display: inline-block; margin: 0 5px; text-align: center;">
              <i class="bi bi-people" style="font-size: 24px; color: #9c27b0;"></i>
              <p style="margin-top: 5px; font-size: 12px;">Conexiones</p>
            </div>
            <div style="display: inline-block; margin: 0 5px; text-align: center;">
              <i class="bi bi-music-note" style="font-size: 24px; color: #9c27b0;"></i>
              <p style="margin-top: 5px; font-size: 12px;">Música</p>
            </div>
          </div>
        </div>
      `,
      icon: undefined,
      showClass: {
        popup: 'swal2-show'
      },
      hideClass: {
        popup: 'swal2-hide'
      },
      background: '#fff',
      confirmButtonText: '<i class="bi bi-door-open"></i> Iniciar sesión',
      confirmButtonColor: '#9c27b0', // Color primario
      showCancelButton: true,
      cancelButtonText: 'Cancelar',
      cancelButtonColor: '#4527a0', // Color secundario oscuro
      buttonsStyling: true,
      showCloseButton: true,
      focusConfirm: false,
      customClass: {
        popup: 'auth-popup',
        title: 'auth-popup-title',
        confirmButton: 'auth-popup-confirm',
        cancelButton: 'auth-popup-cancel'
      }
    }).then((result) => {
      if (result.isConfirmed) {
        this.router.navigate(['/login']);
      }
    });
    
    return false;
  }
}