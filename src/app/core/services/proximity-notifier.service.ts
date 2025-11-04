import { Injectable } from '@angular/core';
import { AuthService } from './auth.service';
import { NotificationApiService } from './notification-api.service';

@Injectable({ providedIn: 'root' })
export class ProximityNotifierService {
  constructor(private auth: AuthService, private notifApi: NotificationApiService) {
    this.auth.currentUser$.subscribe(user => {
      if (user) {
        this.runCheck();
      }
    });
  }

  private runCheck() { this.notifApi.checkProximidadNow().subscribe({ next: () => {}, error: () => {} }); }
}
