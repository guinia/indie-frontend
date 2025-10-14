import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-user-card',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './user-card.html',
  styleUrl: './user-card.scss'
})
export class UserCardComponent {
  @Input() id: string = '';
  @Input() name: string = '';
  @Input() username: string = '';
  @Input() image: string = '';
  @Input() subtitle: string = '';
  @Input() followers?: number;

  get initials(): string {
    const base = this.name || this.username || 'U';
    return base.charAt(0).toUpperCase();
  }
}

