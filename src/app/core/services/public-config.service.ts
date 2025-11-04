import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface EventConfig {
  descripcion: boolean;
  direccion: boolean;
  imagenesMax: number;
}

export interface HomeRecommendationsConfig {
  usuariosMasSeguidores: boolean;
  usuariosEventosRecientes: boolean;
  eventosMasProximos: boolean;
  eventosMasInteresados: boolean;
  ordenEventosPrimero?: boolean;
  ordenUsuariosPrimero?: boolean;
}

export interface NotificationPublicItem {
  name: string;
  generaNotificacion: boolean;
  notificarPorMail: boolean;
  diasPrevios?: number;
}

export interface NotificationsPublicConfig {
  items: NotificationPublicItem[];
}

@Injectable({ providedIn: 'root' })
export class PublicConfigService {
  private baseUrl = `${environment.apiUrl}/api/public/config`;
  private _event$ = new BehaviorSubject<EventConfig | null>(null);
  private _homeReco$ = new BehaviorSubject<HomeRecommendationsConfig | null>(null);
  private _notif$ = new BehaviorSubject<NotificationsPublicConfig | null>(null);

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

  loadHomeRecommendations(): void {
    if (this._homeReco$.value) return;
    this.http.get<HomeRecommendationsConfig>(`${this.baseUrl}/recomendaciones`).subscribe({
      next: (cfg) => this._homeReco$.next(cfg),
      error: () => this._homeReco$.next({
        usuariosMasSeguidores: true,
        usuariosEventosRecientes: false,
        eventosMasProximos: true,
        eventosMasInteresados: false,
        ordenEventosPrimero: false,
        ordenUsuariosPrimero: true
      })
    });
  }

  // Fuerza recarga desde el backend (no usa cache)
  refreshHomeRecommendations(): void {
    this.http.get<HomeRecommendationsConfig>(`${this.baseUrl}/recomendaciones`).subscribe({
      next: (cfg) => this._homeReco$.next(cfg),
      error: () => this._homeReco$.next({
        usuariosMasSeguidores: true,
        usuariosEventosRecientes: false,
        eventosMasProximos: true,
        eventosMasInteresados: false,
        ordenEventosPrimero: false,
        ordenUsuariosPrimero: true
      })
    });
  }

  homeRecommendations$(): Observable<HomeRecommendationsConfig | null> { return this._homeReco$.asObservable(); }
  get homeRecommendations(): HomeRecommendationsConfig | null { return this._homeReco$.value; }

  // Notifications public config (admin-driven flags)
  loadNotificationsConfig(): void {
    if (this._notif$.value) return;
    this.http.get<NotificationsPublicConfig>(`${this.baseUrl}/notificaciones`).subscribe({
      next: (cfg) => this._notif$.next(cfg ?? { items: [] }),
      error: () => this._notif$.next({ items: [] })
    });
  }

  refreshNotificationsConfig(): void {
    this.http.get<NotificationsPublicConfig>(`${this.baseUrl}/notificaciones`).subscribe({
      next: (cfg) => this._notif$.next(cfg ?? { items: [] }),
      error: () => this._notif$.next({ items: [] })
    });
  }

  notificationsConfig$(): Observable<NotificationsPublicConfig | null> { return this._notif$.asObservable(); }
  get notificationsConfig(): NotificationsPublicConfig | null { return this._notif$.value; }
}
