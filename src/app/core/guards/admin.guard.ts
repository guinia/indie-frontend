import { Injectable } from '@angular/core';
import { CanActivate, CanActivateChild, Router, UrlTree } from '@angular/router';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';

@Injectable({ providedIn: 'root' })
export class AdminGuard implements CanActivate, CanActivateChild {
  constructor(private auth: AuthService, private router: Router) {}

  canActivate(): Observable<boolean | UrlTree> {
    return this.ensureAdmin();
  }

  canActivateChild(): Observable<boolean | UrlTree> {
    return this.ensureAdmin();
  }

  private ensureAdmin(): Observable<boolean | UrlTree> {
    if (!this.auth.isAuthenticated()) {
      return of(this.router.createUrlTree(['/login']));
    }

    return this.auth.loadUserRole().pipe(
      map(role => (this.auth.isRoleAdmin(role) ? true : this.router.createUrlTree(['/home']))),
      catchError(() => of(this.router.createUrlTree(['/home'])))
    );
  }
}
