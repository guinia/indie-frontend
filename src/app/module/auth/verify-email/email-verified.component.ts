import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';

@Component({
  selector: 'app-email-verified',
  standalone: true,
  templateUrl: './email-verified.component.html',
  styleUrls: ['./email-verified.component.scss'],
  imports: [CommonModule]
})
export class EmailVerifiedComponent {
  constructor(public router: Router) {}
  goHome() { this.router.navigate(['/login']); }
}

