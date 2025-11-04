import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface EventConfig {
  descripcion: boolean;
  direccion: boolean;
  imagenesMax: number;
}

@Injectable({ providedIn: 'root' })
export class PublicConfigService {
  private baseUrl = `${environment.apiUrl}/api/public/config`;
  private _event$ = new BehaviorSubject<EventConfig | null>(null);

  constructor(private http: HttpClient) {}

  loadEventConfig(): void {
    if (this._event$.value) return; // cache simple
    this.http.get<EventConfig>(`${this.baseUrl}/eventos`).subscribe({
      next: (cfg) => this._event$.next(cfg),
      error: () => this._event$.next({ descripcion: true, direccion: true, imagenesMax: 5 })
    });
  }

  refreshEventConfig(): void {
    this.http.get<EventConfig>(`${this.baseUrl}/eventos`).subscribe({
      next: (cfg) => this._event$.next(cfg),
      error: () => this._event$.next({ descripcion: true, direccion: true, imagenesMax: 5 })
    });
  }

  eventConfig$(): Observable<EventConfig | null> { return this._event$.asObservable(); }
  get eventConfig(): EventConfig | null { return this._event$.value; }
}
