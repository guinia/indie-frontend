import { Component, inject } from '@angular/core';
import { RouterModule, RouterOutlet } from '@angular/router';
import { PermissionService } from '../../services/permission.service';

@Component({
  selector: 'app-configuracion-profile',
  imports: [ RouterOutlet, RouterModule ],
  standalone: true,
  templateUrl: './configuracion-profile.html',
  styleUrl: './configuracion-profile.scss'
})
export class ConfiguracionProfile {
  public perm = inject(PermissionService);

  projectorEnabled = false;

  constructor() {
    try {
      const saved = localStorage.getItem('projectorMode');
      this.projectorEnabled = saved === '1';
      this.applyProjectorClass();
    } catch {}
  }

  toggleProjectorMode() {
    this.projectorEnabled = !this.projectorEnabled;
    try { localStorage.setItem('projectorMode', this.projectorEnabled ? '1' : '0'); } catch {}
    this.applyProjectorClass();
  }

  private applyProjectorClass() {
    const root = document.documentElement || document.body;
    if (!root) return;
    if (this.projectorEnabled) root.classList.add('projector-mode');
    else root.classList.remove('projector-mode');
  }
}
