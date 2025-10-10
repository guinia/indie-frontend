import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Dialog } from '@angular/cdk/dialog';
import { AsyncPipe } from '@angular/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { PublicarEvento } from '../publicar-evento/publicar-evento';
import { AuthService } from '../../core/services/auth.service';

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

  protected readonly isAdmin$: Observable<boolean> = this.auth.userRole$.pipe(
    map(role => this.auth.isRoleAdmin(role))
  );

  protected openModal(): void {
    this.dialog.open(PublicarEvento, { disableClose: true });
  }

  protected logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
