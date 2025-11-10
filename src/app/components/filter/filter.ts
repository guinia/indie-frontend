import { Component, EventEmitter, Output, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AdminUsuariosService } from '../../services/panel-admin/admin-usuarios.service';

interface TipoUsuario {
  id: string;
  nombreTipoUsuario: string;
  subtipos?: string[];
}

@Component({
  selector: 'app-filter',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './filter.html',
  styleUrl: './filter.scss'
})
export class Filter implements OnInit {
  @Output() filterChange = new EventEmitter<string>();
  
  tiposUsuario: TipoUsuario[] = [];
  isLoading = false;

  constructor(
    private adminUsuariosService: AdminUsuariosService,
    private router: Router
  ) {}

  ngOnInit() {
    this.cargarTiposUsuario();
  }

  private cargarTiposUsuario(): void {
    this.isLoading = true;
    this.adminUsuariosService.obtenerTiposUsuario().subscribe({
      next: (tipos: any[]) => {
        this.tiposUsuario = (tipos ?? [])
          .filter((tipo: any) => {
            const nombreTipo = (tipo.nombreTipoUsuario || tipo.tipoUsuario || '').toLowerCase();
            // Excluir tipos administrativos
            const tiposExcluidos = ['administrador', 'admin', 'administrator', 'root', 'superuser', 'moderador'];
            return !tiposExcluidos.includes(nombreTipo);
          })
          .map((tipo: any) => ({
            id: tipo.id || tipo.nombreTipoUsuario,
            nombreTipoUsuario: tipo.nombreTipoUsuario || tipo.tipoUsuario || '',
            subtipos: Array.isArray(tipo?.subtipos) ? tipo.subtipos : []
          }));
        this.isLoading = false;
      },
      error: (error) => {
        console.error('Error al cargar tipos de usuario:', error);
        this.isLoading = false;
        // Fallback a tipos hardcodeados en caso de error (excluyendo administrador)
        this.tiposUsuario = [
          { id: '1', nombreTipoUsuario: 'Artista', subtipos: [] },
          { id: '2', nombreTipoUsuario: 'Establecimiento', subtipos: [] },
          { id: '3', nombreTipoUsuario: 'Fan', subtipos: [] }
        ];
      }
    });
  }

  onFilterSelect(tipoUsuario: TipoUsuario) {
    // Emitir el cambio de filtro para compatibilidad
    this.filterChange.emit(tipoUsuario.nombreTipoUsuario);
    
    // Navegar a la página de búsqueda con el filtro aplicado
    this.router.navigate(['/search-results'], {
      queryParams: {
        tipo: tipoUsuario.nombreTipoUsuario,
        filtroActivo: true
      }
    });
  }
}
