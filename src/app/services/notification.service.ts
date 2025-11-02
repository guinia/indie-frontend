import { Injectable, OnDestroy } from '@angular/core';
import { interval, Subscription, switchMap, filter, BehaviorSubject } from 'rxjs';
import { NotificationApiService } from '../core/services/notification-api.service';
import { AuthService } from '../core/services/auth.service';

@Injectable({ providedIn: 'root' })
export class NotificationService implements OnDestroy {
  private sub?: Subscription;
  private started = false;
  unreadCount$ = new BehaviorSubject<number>(0);

  constructor(
    private api: NotificationApiService,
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
          if (!ns || ns.length === 0) {
            this.unreadCount$.next(0);
            return;
          }
          // Solo actualizar contador, sin mostrar popups
          this.unreadCount$.next(ns.length);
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
