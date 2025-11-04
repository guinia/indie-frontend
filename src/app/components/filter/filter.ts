import { CommonModule } from '@angular/common';
import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, Observable, of, switchMap } from 'rxjs';
import { AdminUsuariosService } from '../../services/panel-admin/admin-usuarios.service';
import {
  ConfiguracionSistemaService,
  PermisoUsuarioDTO
} from '../../services/panel-admin/configuracion-sistema.service';

interface TipoUsuario {
  id: string;
  nombreTipoUsuario: string;
  subtipos?: string[];
  permisos?: string[];
}

interface TipoUsuarioProcesado {
  id: string;
  nombreVisible: string;
  nombreNormalizado: string;
  subtipos: string[];
  permisosOriginales: string[];
  permisosResueltos: boolean;
  habilitadoPerfilPublico: boolean;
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

  private readonly tiposExcluidos = new Set([
    'administrador',
    'admin',
    'administrator',
    'root',
    'superuser',
    'moderador'
  ]);

  private readonly permisoPerfilPublico = 'perfil publico';

  constructor(
    private adminUsuariosService: AdminUsuariosService,
    private router: Router,
    private configuracionSistemaService: ConfiguracionSistemaService
  ) {}

  ngOnInit() {
    this.cargarTiposUsuario();
  }

  private cargarTiposUsuario(): void {
    this.isLoading = true;
    this.adminUsuariosService.obtenerTiposUsuario().pipe(
      switchMap((tipos: any[] | null | undefined) =>
        this.procesarTiposUsuario(tipos ?? [])
      ),
      catchError((error) => {
        console.error('Error al cargar tipos de usuario:', error);
        return of(this.tiposPorDefecto());
      })
    )
    .subscribe((tiposFiltrados) => {
      this.tiposUsuario = tiposFiltrados;
      this.isLoading = false;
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

  private procesarTiposUsuario(tipos: any[]): Observable<TipoUsuario[]> {
    const enriquecidos = tipos
      .map((tipo) => this.enriquecerTipoUsuario(tipo))
      .filter((tipo) => !!tipo.nombreVisible && !!tipo.id);

    const pendientes = enriquecidos.some((tipo) => !tipo.permisosResueltos);
    if (!pendientes) {
      return of(this.mapearTiposUsuario(enriquecidos));
    }

    return this.configuracionSistemaService.obtenerConfiguraciones().pipe(
      map((configuracion) => {
        const permisosPorTipo = this.mapearPermisosPorTipo(configuracion?.permisos?.usuarios);

        for (const tipo of enriquecidos) {
          if (tipo.permisosResueltos) {
            continue;
          }

          const permisosConfig = permisosPorTipo.get(tipo.nombreNormalizado);
          if (permisosConfig) {
            tipo.permisosOriginales = permisosConfig.originales;
            tipo.permisosResueltos = true;
            tipo.habilitadoPerfilPublico = permisosConfig.normalizados.includes(this.permisoPerfilPublico);
          } else {
            tipo.permisosResueltos = true;
            tipo.permisosOriginales = [];
            tipo.habilitadoPerfilPublico = false;
          }
        }

        const resultado = this.mapearTiposUsuario(enriquecidos);
        return resultado.length ? resultado : this.tiposPorDefecto();
      }),
      catchError((error) => {
        console.warn('No se pudieron obtener los permisos desde la configuración:', error);
        const fallback = this.mapearTiposUsuario(enriquecidos);
        return of(fallback.length ? fallback : this.tiposPorDefecto());
      })
    );
  }

  private enriquecerTipoUsuario(tipo: any): TipoUsuarioProcesado {
    const nombreBruto = (tipo?.nombreTipoUsuario ?? tipo?.tipoUsuario ?? '').toString().trim();
    const nombreNormalizado = this.normalizarTexto(nombreBruto);
    const subtipos = Array.isArray(tipo?.subtipos) ? tipo.subtipos : [];
    const id =
      (tipo?.id ?? nombreBruto ?? nombreNormalizado) != null
        ? String(tipo?.id ?? nombreBruto ?? nombreNormalizado)
        : '';

    const permisosDesdeTipo = this.extraerPermisosDesdeTipo(tipo);
    if (permisosDesdeTipo) {
      const tienePerfilPublico = permisosDesdeTipo.normalizados.includes(this.permisoPerfilPublico);
      return {
        id,
        nombreVisible: nombreBruto,
        nombreNormalizado,
        subtipos,
        permisosOriginales: permisosDesdeTipo.originales,
        permisosResueltos: true,
        habilitadoPerfilPublico: tienePerfilPublico
      };
    }

    const flagPerfilPublico = this.resolverFlagPerfilPublico(tipo);
    if (flagPerfilPublico !== null) {
      return {
        id,
        nombreVisible: nombreBruto,
        nombreNormalizado,
        subtipos,
        permisosOriginales: flagPerfilPublico ? ['Perfil publico'] : [],
        permisosResueltos: true,
        habilitadoPerfilPublico: flagPerfilPublico
      };
    }

    return {
      id,
      nombreVisible: nombreBruto,
      nombreNormalizado,
      subtipos,
      permisosOriginales: [],
      permisosResueltos: false,
      habilitadoPerfilPublico: false
    };
  }

  private extraerPermisosDesdeTipo(tipo: any): { originales: string[]; normalizados: string[] } | null {
    if (!tipo || typeof tipo !== 'object') {
      return null;
    }

    const candidatas = [
      'permisos',
      'permissions',
      'permisosAsignados',
      'permisosActivos',
      'permisosDisponibles',
      'permisosUsuario',
      'permisosHabilitados'
    ];

    const originales: string[] = [];
    const normalizados: string[] = [];
    const visitados = new Set<any>();
    let encontradaPropiedad = false;

    const agregarPermiso = (nombre: string | null | undefined, activo: unknown): void => {
      if (!nombre) return;
      const normalizado = this.normalizarTexto(String(nombre));
      if (!normalizado) return;

      const estado = this.valorBooleanoDesdeCualquiera(activo);
      if (estado === false) {
        return;
      }

      if (!normalizados.includes(normalizado)) {
        normalizados.push(normalizado);
        originales.push(String(nombre));
      }
    };

    const recorrer = (valor: any): void => {
      if (valor == null || visitados.has(valor)) return;
      visitados.add(valor);

      if (typeof valor === 'string') {
        agregarPermiso(valor, true);
        return;
      }

      if (Array.isArray(valor)) {
        valor.forEach(recorrer);
        return;
      }

      if (typeof valor === 'object') {
        const objeto = valor as Record<string, any>;
        const nombre = objeto['nombre'] ?? objeto['name'] ?? objeto['permiso'] ?? objeto['id'] ?? objeto['titulo'] ?? objeto['descripcion'];
        const activo = objeto['activo'] ?? objeto['enabled'] ?? objeto['habilitado'] ?? objeto['value'] ?? objeto['asignado'] ?? objeto['seleccionado'] ?? objeto['checked'];

        if (nombre !== undefined) {
          agregarPermiso(nombre, activo);
        }

        const anidados = ['permisos', 'permissions', 'children', 'items', 'lista', 'values'];
        for (const key of anidados) {
          if (objeto[key] !== undefined) {
            recorrer(objeto[key]);
          }
        }
      }
    };

    for (const propiedad of candidatas) {
      if (Object.prototype.hasOwnProperty.call(tipo, propiedad)) {
        encontradaPropiedad = true;
        recorrer(tipo[propiedad]);
      }
    }

    if (!encontradaPropiedad) {
      return null;
    }

    return { originales, normalizados };
  }

  private resolverFlagPerfilPublico(tipo: any): boolean | null {
    if (!tipo || typeof tipo !== 'object') {
      return null;
    }

    const candidatas = [
      'perfilPublico',
      'perfil_publico',
      'publicProfile',
      'publicProfileEnabled',
      'public_profile',
      'perfilpublico',
      'tienePerfilPublico',
      'permitePerfilPublico'
    ];

    for (const propiedad of candidatas) {
      if (!Object.prototype.hasOwnProperty.call(tipo, propiedad)) {
        continue;
      }
      const valor = tipo[propiedad];
      if (typeof valor === 'boolean') {
        return valor;
      }
      if (typeof valor === 'number') {
        if (valor === 1) return true;
        if (valor === 0) return false;
      }
      if (typeof valor === 'string') {
        const normalizado = this.normalizarTexto(valor);
        if (['true', '1', 'si', 'habilitado', 'enabled'].includes(normalizado)) {
          return true;
        }
        if (['false', '0', 'no', 'deshabilitado', 'disabled'].includes(normalizado)) {
          return false;
        }
      }
    }

    return null;
  }

  private mapearTiposUsuario(enriquecidos: TipoUsuarioProcesado[]): TipoUsuario[] {
    return enriquecidos
      .filter((tipo) => {
        if (!tipo.permisosResueltos) {
          return false;
        }
        if (!tipo.habilitadoPerfilPublico) {
          return false;
        }
        return !this.tiposExcluidos.has(tipo.nombreNormalizado);
      })
      .map((tipo) => ({
        id: tipo.id,
        nombreTipoUsuario: tipo.nombreVisible,
        subtipos: tipo.subtipos,
        permisos: tipo.permisosOriginales
      }));
  }

  private mapearPermisosPorTipo(usuarios: PermisoUsuarioDTO[] | undefined): Map<string, { originales: string[]; normalizados: string[] }> {
    const mapa = new Map<string, { originales: string[]; normalizados: string[] }>();
    if (!Array.isArray(usuarios)) {
      return mapa;
    }

    for (const usuario of usuarios) {
      const tipo = this.normalizarTexto(usuario?.tipoUsuario ?? '');
      if (!tipo) {
        continue;
      }

      const originales: string[] = [];
      const normalizados: string[] = [];

      for (const asignacion of usuario?.permisos ?? []) {
        if (!asignacion?.nombre) {
          continue;
        }
        if (asignacion?.activo === false) {
          continue;
        }
        const normalizado = this.normalizarTexto(asignacion.nombre);
        if (!normalizado) {
          continue;
        }
        if (!normalizados.includes(normalizado)) {
          normalizados.push(normalizado);
          originales.push(asignacion.nombre);
        }
      }

      mapa.set(tipo, { originales, normalizados });
    }

    return mapa;
  }

  private normalizarTexto(valor: string | null | undefined): string {
    return (valor ?? '')
      .toString()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  private valorBooleanoDesdeCualquiera(valor: unknown): boolean | null {
    if (valor === undefined || valor === null) {
      return null;
    }
    if (typeof valor === 'boolean') {
      return valor;
    }
    if (typeof valor === 'number') {
      if (valor === 1) return true;
      if (valor === 0) return false;
      return null;
    }
    if (typeof valor === 'string') {
      const normalizado = this.normalizarTexto(valor);
      if (['true', '1', 'si', 'habilitado', 'enabled', 'activo'].includes(normalizado)) {
        return true;
      }
      if (['false', '0', 'no', 'deshabilitado', 'disabled', 'inactivo'].includes(normalizado)) {
        return false;
      }
    }
    return null;
  }

  private tiposPorDefecto(): TipoUsuario[] {
    return [
      { id: 'artista', nombreTipoUsuario: 'Artista', subtipos: [], permisos: ['Perfil publico'] },
      { id: 'establecimiento', nombreTipoUsuario: 'Establecimiento', subtipos: [], permisos: ['Perfil publico'] },
      { id: 'fan', nombreTipoUsuario: 'Fan', subtipos: [], permisos: ['Perfil publico'] }
    ];
  }
}
