import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { NotifyService } from '../../../core/services/notify.service';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  templateUrl: './verify-email.component.html',
  styleUrls: ['./verify-email.component.scss'],
  imports: [CommonModule, FormsModule]
})
export class VerifyEmailComponent implements OnInit {
  loading = true;
  error: string | null = null;
  emailToResend = '';

  constructor(
    private route: ActivatedRoute,
    public router: Router,
    private auth: AuthService,
    private notify: NotifyService
  ) {}

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    const errorParam = qp.get('error');
    if (errorParam) {
      this.loading = false;
      this.error = decodeURIComponent(errorParam);
      return;
    }
    const token = qp.get('token');
    if (!token) {
      this.error = 'Token no provisto';
      this.loading = false;
      return;
    }
    this.auth.verifyEmail(token).subscribe({
      next: () => {
        this.loading = false;
        this.notify.success('Correo verificado correctamente');
        this.router.navigate(['/email-verified']);
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error || 'No se pudo verificar el correo. Token inválido o vencido.';
      }
    });
  }

  resend() {
    const email = (this.emailToResend || '').trim();
    if (!email) {
      this.notify.warning('Ingresá tu email para reenviar la verificación');
      return;
    }
    this.auth.resendVerification(email).subscribe({
      next: (msg: any) => this.notify.success(typeof msg === 'string' ? msg : 'Email reenviado'),
      error: (err) => this.notify.error(err?.error || 'No se pudo reenviar el email')
    });
  }
}
