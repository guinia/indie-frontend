import { Injectable, OnDestroy } from '@angular/core';
import { interval, Subscription, switchMap, filter, BehaviorSubject } from 'rxjs';
import { NotificationApiService } from '../core/services/notification-api.service';
import { PopupService } from './popup.service';
import { AuthService } from '../core/services/auth.service';

@Injectable({ providedIn: 'root' })
export class NotificationService implements OnDestroy {
  private sub?: Subscription;
  private started = false;
  unreadCount$ = new BehaviorSubject<number>(0);
  private processing = false;

  constructor(
    private api: NotificationApiService,
    private popup: PopupService,
    private auth: AuthService
  ) {}

  startPolling(periodMs = 5000) {
    if (this.started) return;
    this.started = true;

    this.sub = this.auth.currentUser$
      .pipe(
        filter(u => !!u),
        switchMap(() => interval(periodMs))
      )
      .subscribe(() => {
        this.api.getUnread().subscribe(ns => {
          if (this.processing) return; // evita duplicar mientras se muestran popups previos
          if (!ns || ns.length === 0) {
            this.unreadCount$.next(0);
            return;
          }
          // Actualiza contador
          this.unreadCount$.next(ns.length);

          // Mostrar notificaciones de forma escalonada
          const popupDuration = 2500; // ms visibles
          const gap = 800; // ms entre popups
          this.processing = true;
          ns.forEach((n, idx) => {
            setTimeout(() => this.popup.show(n.contenidoNotificacion, popupDuration), idx * gap);
          });

          // Marcar como leídas después de mostrar el último popup
          const lastIdx = ns.length - 1;
          const totalDelay = lastIdx * gap + popupDuration + 100; // margen pequeño
          const ids = ns.map(n => n.id);
          setTimeout(() => {
            this.api.markRead(ids).subscribe(() => {
              this.unreadCount$.next(0);
              this.processing = false;
            });
          }, totalDelay);
        });
      });
  }

  stop() {
    this.sub?.unsubscribe();
    this.sub = undefined;
    this.started = false;
  }

  ngOnDestroy(): void {
    this.stop();
  }

  getRecent(limit = 6) {
    return this.api.getRecent(limit);
  }
}
