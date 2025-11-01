import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { UserService } from '../../services/user.service';
import { SeguimientoService } from '../../services/seguimiento.service';

interface PlaceItem {
  id: string;
  name: string;
  username: string;
  image?: string;
  followers?: number;
}

@Component({
  selector: 'app-establecimientos-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './establecimientos-list.component.html',
  styleUrl: './establecimientos-list.component.scss'
})
export class EstablecimientosListComponent implements OnInit {
  loading = false; error = '';
  all: PlaceItem[] = []; shown: PlaceItem[] = [];
  searchTerm = '';
  sortBy: 'mas_seguidores' | 'nombre_asc' = 'mas_seguidores';

  constructor(private userService: UserService, private segSrv: SeguimientoService) {}

  ngOnInit(): void { this.cargar(); }

  private cargar(): void {
    this.loading = true; this.error='';
    this.userService.getTopPorSeguidores('ESTABLECIMIENTO', 100).subscribe({
      next: (usuarios: any[]) => {
        this.all = (usuarios||[]).map((u, idx) => ({
          id: u.id,
          name: u.nombreUsuario || u.username || 'Establecimiento',
          username: u.username || '',
          image: `assets/logo/images/artist${(idx%4)+1}.jpg`,
          followers: undefined
        }));
        this.all.forEach((p, i) => {
          if (!p.id) return;
          this.userService.getFotoPerfilBlobById(p.id).subscribe({
            next: (blob) => { if (!blob || (blob as Blob).size===0) return; const url = URL.createObjectURL(blob); this.all[i].image = url; },
            error: () => {}
          });
          if (p.username) {
            this.segSrv.estadisticas(p.username).subscribe({
              next: (st) => { this.all[i].followers = st?.totalSeguidores || 0; this.applyFilters(); },
              error: () => { this.all[i].followers = 0; this.applyFilters(); }
            });
          }
        });
        this.applyFilters();
        this.loading = false;
      },
      error: () => { this.error = 'No se pudieron cargar establecimientos'; this.loading=false; }
    });
  }

  applyFilters(): void {
    let list = [...this.all];
    if (this.searchTerm?.trim()) {
      const t = this.searchTerm.trim().toLowerCase();
      list = list.filter(a => (a.name||'').toLowerCase().includes(t) || (a.username||'').toLowerCase().includes(t));
    }
    if (this.sortBy === 'mas_seguidores') {
      list.sort((a,b) => (b.followers||0) - (a.followers||0));
    } else {
      list.sort((a,b) => (a.name||'').localeCompare(b.name||''));
    }
    this.shown = list;
  }
}


