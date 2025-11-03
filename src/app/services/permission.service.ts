import { Injectable } from '@angular/core';
import { BehaviorSubject, map, Observable } from 'rxjs';
import { PermissionApiService } from '../core/services/permission-api.service';
import { AuthService } from '../core/services/auth.service';

@Injectable({ providedIn: 'root' })
export class PermissionService {
  private allowed$ = new BehaviorSubject<Set<string>>(new Set());

  constructor(private api: PermissionApiService, private auth: AuthService) {}

  loadMine() {
    this.api.myPermissions().subscribe({
      next: (res) => {
        const names = (res?.permisos || []).map(this.normalize);
        this.allowed$.next(new Set(names));
      },
      error: () => this.allowed$.next(new Set())
    });
  }

  has(name: string): boolean {
    const key = this.normalize(name);
    return this.allowed$.value.has(key);
  }

  has$(name: string): Observable<boolean> {
    const key = this.normalize(name);
    return this.allowed$.pipe(map(set => set.has(key)));
  }

  private normalize(s: string): string {
    return (s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]+/g, '')
      .trim();
  }
}

