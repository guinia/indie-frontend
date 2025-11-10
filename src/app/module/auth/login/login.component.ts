import { Component } from '@angular/core';
import { NgIf } from '@angular/common';
import { FormBuilder, Validators, ReactiveFormsModule, FormGroup } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { NotifyService } from '../../../core/services/notify.service';
import { UserService } from '../../../services/user.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, NgIf, MatFormFieldModule, MatInputModule, MatIconModule, MatButtonModule, MatCheckboxModule]
})
export class LoginComponent {

  loginForm: FormGroup;
  showPassword: boolean = false;
  loading: boolean = false;
  resendLoading: boolean = false;
  unverified: boolean = false;

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private router: Router,
    private notify: NotifyService,
    private userService: UserService
  ) {
    this.loginForm = this.fb.group({
      emailUsuario: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      rememberMe: [false]
    });
  }

  togglePassword() {
    this.showPassword = !this.showPassword;
  }

  // Maneja el envio del formulario de login
  onSubmit() {
    // Verifica que el formulario sea valido
    if (this.loginForm.valid) { 
      // Muestra estado de carga
      this.loading = true; 
      // Construye el payload esperado por el backend
      const formData = {
        emailUsuario: this.loginForm.value.emailUsuario,
        password: this.loginForm.value.password
      };
      // Llama al backend (POST /api/auth/login) y procesa la respuesta
      this.unverified = false;
      this.auth.login(formData).subscribe({
        next: (resp) => {
          // Mantiene la lógica de "recordarme"
          if (this.loginForm.value.rememberMe) {
            localStorage.setItem('rememberMe', 'true');
          }
          // Intentamos obtener el token:
          // - si AuthService devuelve { token }, usamos resp.token
          // - si AuthService ya lo guardó en localStorage, lo tomamos de ahí
          // Recupera el token desde la respuesta o desde localStorage como respaldo
          const token: string | null = (resp as any)?.token ?? localStorage.getItem('token');
          if (token) {
            // Si hay token, se asegura el token y carga /me, guardando el usuario actual
            this.userService.hydrateFromToken(token);
          } else {
            // Si no hay token, maneja el error
            console.warn('Login OK pero no se encontró token en resp ni en localStorage');
          }
          // Cierra el estado de carga
          this.loading = false;
          // Login exitoso: aseguramos que no se muestre el aviso de no verificado
          this.unverified = false;
          // Redireccion tras inicio de sesion exitoso
          this.router.navigate(['/home']);
        },
        error: (err) => {
          // Si hay error lo muestra en consola
          console.error('Error en login:', err);
          // Toma mensaje del backend si existe o usa uno generico
          const errorMessage = err.error?.message || 
                              err.error?.error || 
                              err.error ||
                              'Credenciales incorrectas. Por favor, verifica tu email y contraseña.';
          // Cierra el estado de carga y muestra el error
          this.loading = false;
          this.notify.error(errorMessage, 'Error de Autenticación', 5000);
        }
      }
    );
    } else {
      // Si el formulario no es válido, marcar todos los campos como tocados
      Object.keys(this.loginForm.controls).forEach(key => {
        this.loginForm.get(key)?.markAsTouched();
      });
      // Mostrar toast de error para formulario inválido
      this.notify.warning('Por favor, completa todos los campos requeridos correctamente.', 'Formulario Incompleto', 4000);
    }
  }
  // Indica si el boton de envio debe habilitarse
  get isFormValid(): boolean {
    return this.loginForm.valid;
  }

  // Método para verificar si un campo tiene errores y ha sido tocado
  // Indica si un control es invalido y ya fue tocado
  hasError(fieldName: string): boolean {
    const field = this.loginForm.get(fieldName);
    return field ? field.invalid && field.touched : false;
  }

  // Devuelve un mensaje legible segun los errores del control
  getErrorMessage(fieldName: string): string {
    const field = this.loginForm.get(fieldName);
    // Verifica si el campo tiene errores
    if (field?.errors) {
      // Si tiene error de requerido
      if (field.errors['required']) return `${fieldName} es requerido`;
      // Si tiene error de email
      if (field.errors['email']) return 'Email inválido';
      // Si tiene error de longitud mínima
      if (field.errors['minlength']) return `Mínimo ${field.errors['minlength'].requiredLength} caracteres`;
    }
    return '';
  }

  resendVerification() {
    if (this.resendLoading) return;
    const email: string = (this.loginForm.value.emailUsuario || '').toString().trim();
    if (!email) {
      this.notify.warning('Ingresá tu email para reenviar la verificación');
      return;
    }
    this.resendLoading = true;
    this.auth.resendVerification(email).subscribe({
      next: (msg: any) => {
        this.resendLoading = false;
        const text = typeof msg === 'string' ? msg : 'Email de verificación reenviado';
        this.notify.success(text, 'Verificación');
      },
      error: (err) => {
        this.resendLoading = false;
        const text = err?.error || 'No se pudo reenviar el email';
        this.notify.error(text, 'Verificación');
      }
    });
  }
}









