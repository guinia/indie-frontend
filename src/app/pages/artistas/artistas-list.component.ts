import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { UserService } from '../../services/user.service';
import { SeguimientoService } from '../../services/seguimiento.service';

interface ArtistItem {
  id: string;
  name: string;
  username: string;
  image?: string;
  followers?: number;
}

@Component({
  selector: 'app-artistas-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './artistas-list.component.html',
  styleUrl: './artistas-list.component.scss'
})
export class ArtistasListComponent implements OnInit {
  loading = false; error = '';
  all: ArtistItem[] = []; shown: ArtistItem[] = [];
  searchTerm = '';
  sortBy: 'mas_seguidores' | 'nombre_asc' = 'mas_seguidores';

  constructor(private userService: UserService, private segSrv: SeguimientoService) {}

  ngOnInit(): void { this.cargar(); }

  private cargar(): void {
    this.loading = true; this.error='';
    // Pedimos un lote grande para cubrir "todos" en la UI actual
    this.userService.getTopPorSeguidores('ARTISTA', 100).subscribe({
      next: (usuarios: any[]) => {
        this.all = (usuarios||[]).map((u, idx) => ({
          id: u.id,
          name: u.nombreUsuario || u.username || 'Artista',
          username: u.username || '',
          followers: undefined
        }));
        // Cargar foto real
        this.all.forEach((a, i) => {
          if (!a.id) return;
          this.userService.getFotoPerfilBlobById(a.id).subscribe({
            next: (blob) => {
              if (!blob || (blob as Blob).size===0) return; const url = URL.createObjectURL(blob);
              this.all[i].image = url;
            }, error: () => {
              this.all[i].image = `assets/logo/images/artist${(i%4)+1}.jpg`;
            }
          });
          // Cargar seguidores para ordenamiento
          if (a.username) {
            this.segSrv.estadisticas(a.username).subscribe({
              next: (st) => { this.all[i].followers = st?.totalSeguidores || 0; this.applyFilters(); },
              error: () => { this.all[i].followers = 0; this.applyFilters(); }
            });
          }
        });
        this.applyFilters();
        this.loading = false;
      },
      error: () => { this.error = 'No se pudieron cargar artistas'; this.loading=false; }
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



