import { Injectable } from '@angular/core';
import { CanActivate } from '@angular/router';
import { AuthAlertService } from '../services/auth-alert.service';

@Injectable({ providedIn: 'root' })
export class AuthAlertGuard implements CanActivate {
  
  constructor(private authAlertService: AuthAlertService) {}

  canActivate(): boolean {
    return this.authAlertService.showLoginRequiredAlert();
  }
}