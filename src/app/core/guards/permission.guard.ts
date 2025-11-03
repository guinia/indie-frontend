import { Injectable } from '@angular/core';
import { CanActivate, ActivatedRouteSnapshot, RouterStateSnapshot, Router, UrlTree } from '@angular/router';
import { Observable, of } from 'rxjs';
import { switchMap, catchError } from 'rxjs/operators';
import { PermissionService } from '../../services/permission.service';

@Injectable({ providedIn: 'root' })
export class PermissionGuard implements CanActivate {
  constructor(private perm: PermissionService, private router: Router) {}

  canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Observable<boolean | UrlTree> | boolean | UrlTree {
    const required = (route.data?.['permission'] || '').toString();
    if (!required) return true;
    if (this.perm.has(required)) return true;
    // Intento de carga perezosa: pedir permisos y re-evaluar
    return this.perm['api'].myPermissions().pipe(
      switchMap((res: any) => {
        const names = (res?.permisos || []).map((s: string) => (s || '').toString());
        // actualizar set internamente si expone método privado
        (this.perm as any).allowed$.next(new Set(names.map((s: string) => (this.perm as any).normalize(s))));
        return of(this.perm.has(required) ? true : this.router.parseUrl('/home'));
      }),
      catchError(() => of(this.router.parseUrl('/home')))
    );
  }
}
