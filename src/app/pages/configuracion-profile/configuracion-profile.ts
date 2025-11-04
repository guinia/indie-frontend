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
}
