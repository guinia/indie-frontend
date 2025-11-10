
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';
import Swal from 'sweetalert2';
import {
  ConfiguracionSistemaService,
  ConfiguracionSistemaPayload,
  ConfiguracionesDTO,
  ConfiguracionItemDTO,
  PermisosDTO,
  PermisoAsignacionDTO
} from '../../../services/panel-admin/configuracion-sistema.service';

import { FormCheckboxComponent, FormButtonComponent } from '../../../components/form/form-components.component';
import { PermissionService } from '../../../services/permission.service';
import { DataTableComponent, TableColumn } from '../../../components/data-table/data-table.component';

type SectionKey = 'permissions' | 'profile' | 'events' | 'notifications' | 'recommendations' | 'reports';

interface PermissionDefinition {
  id: string;
  name: string;
}

interface EventConfig {
  descripcion: boolean;
  direccion: boolean;
  imagenes: number;
}

interface NotificationConfig {
  name: string;
  generaNotificacion: boolean;
  notificarPorMail: boolean;
  diasPrevios?: number;
}

interface RecommendationConfig {
  name: string;
  enabled: boolean;
  group: 'filter' | 'order';
  sourcePrefix?: string;
}

interface ReportConfig {
  category: string;
  items: {
    name: string;
    enabled: boolean;
  }[];
}

@Component({
  selector: 'config-parametros-page',
  standalone: true,
  imports: [FormsModule, FormCheckboxComponent, FormButtonComponent, DataTableComponent],
  templateUrl: './config-parametros.component.html',
  styleUrls: ['./config-parametros.component.css']
})
export class ConfigParametrosPage implements OnInit {
  private readonly configuracionSistemaService = inject(ConfiguracionSistemaService);
  private readonly perm = inject(PermissionService);

  // Limites para la cantidad de imágenes en detalle
  readonly IMAGENES_MIN = 0;
  readonly IMAGENES_MAX = 5;

  sectionState: Record<SectionKey, boolean> = {
    permissions: true,
    profile: false,
    events: false,
    notifications: false,
    recommendations: false,
    reports: false
  };

  readonly sectionTitles: Record<SectionKey, string> = {
    permissions: 'Configurar permisos',
    profile: 'Editar información de perfil',
    events: 'Configurar eventos',
    notifications: 'Configurar notificaciones',
    recommendations: 'Configurar recomendaciones',
    reports: 'Configurar reportes y estadisticas'
  };

  permissionDefinitions: PermissionDefinition[] = [];
  readonly PROFILE_PERMISSION_NAMES = [
    'Perfil - Editar descripcion',
    'Perfil - Editar redes sociales'
  ];

  private normalizeName(s: string): string {
    return (s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]+/g, '')
      .trim();
  }

  userTypes: string[] = [];
  selectedUserType: string | null = null;
  permissionAssignments: Record<string, Record<string, boolean>> = {};
  loadingUserTypes = false;
  userTypesError: string | null = null;

  eventConfig: EventConfig = {
    descripcion: false,
    direccion: false,
    imagenes: 0
  };

  notifications: NotificationConfig[] = [];
  // Parámetro: días previos para notificar proximidad de eventos
  proximityDays: number = 2;

  notificationColumns: TableColumn[] = [
    { key: 'name', label: 'Actividad' },
    { key: 'generaNotificacion', label: 'Genera notificacion', type: 'checkbox' },
    { key: 'diasPrevios', label: 'Días previos', type: 'number', checkboxDisabled: (row) => (row?.name || '').toLowerCase() !== 'proximidad de eventos' },
    { key: 'notificarPorMail', label: 'Notificar por mail', type: 'checkbox' }
  ];

  recommendations: RecommendationConfig[] = [];
  reportGroups: ReportConfig[] = [];

  ngOnInit(): void {
    this.loadInitialData();
  }

  toggleSection(section: SectionKey): void {
    this.sectionState[section] = !this.sectionState[section];
  }

  isSectionOpen(section: SectionKey): boolean {
    return this.sectionState[section];
  }

  selectUserType(userType: string): void {
    this.selectedUserType = userType;
  }

  onPermissionToggle(permissionId: string, value: boolean): void {
    const userType = this.selectedUserType;
    if (!userType) {
      return;
    }

    const assignment = this.permissionAssignments[permissionId];
    if (!assignment) {
      return;
    }

    assignment[userType] = value;
  }

  onProfilePermissionToggle(permissionName: string, value: boolean): void {
    const def = this.permissionDefinitions.find(d => d.name === permissionName);
    if (!def) return;
    this.onPermissionToggle(def.id, value);
  }

  onNotificationCheckboxChange(event: { column: TableColumn; row: NotificationConfig; value: boolean }): void {
    const key = event?.column?.key;
    const row = event?.row;
    if (!row || !key) {
      return;
    }

    if (key === 'generaNotificacion') {
      row.generaNotificacion = event.value;
    } else if (key === 'notificarPorMail') {
      row.notificarPorMail = event.value;
    }
  }

  get selectedPermissions(): { id: string; name: string; enabled: boolean }[] {
    const userType = this.selectedUserType;
    if (!userType) {
      return [];
    }

    const excluded = new Set(this.PROFILE_PERMISSION_NAMES.map(n => this.normalizeName(n)));
    return this.permissionDefinitions
      .filter(p => !excluded.has(this.normalizeName(p.name)))
      .map((permission) => ({
        ...permission,
        enabled: this.permissionAssignments[permission.id]?.[userType] ?? false
      }));
  }

  get selectedProfilePermissions(): { name: string; enabled: boolean }[] {
    const userType = this.selectedUserType;
    if (!userType) return [];

    return this.PROFILE_PERMISSION_NAMES
      .map(name => {
        const norm = this.normalizeName(name);
        const def = this.permissionDefinitions.find(d => this.normalizeName(d.name) === norm);
        const enabled = def ? (this.permissionAssignments[def.id]?.[userType] ?? false) : false;
        return { name, enabled };
      });
  }

  private loadInitialData(): void {
    this.loadingUserTypes = true;
    this.userTypesError = null;

    this.configuracionSistemaService
      .obtenerConfiguraciones()
      .pipe(take(1))
      .subscribe({
        next: (configuracion) => {
          this.applyConfiguracion(configuracion);
          this.loadingUserTypes = false;

          if (!this.userTypes.length) {
            this.userTypesError = 'No hay tipos de usuario disponibles.';
          }
        },
        error: () => {
          this.loadingUserTypes = false;
          this.userTypesError = 'No se pudieron cargar las configuraciones.';
          this.resetState();
        }
      });
  }

  private resetState(): void {
    this.permissionDefinitions = [];
    this.permissionAssignments = {};
    this.userTypes = [];
    this.selectedUserType = null;
    this.applyConfiguracionesItems([]);
  }

  private setUserTypes(userTypes: string[]): void {
    this.userTypes = [...userTypes];

    if (!this.userTypes.length) {
      this.selectedUserType = null;
      this.permissionAssignments = {};
      return;
    }

    if (!this.selectedUserType || !this.userTypes.includes(this.selectedUserType)) {
      this.selectedUserType = this.userTypes[0];
    }
  }

  private initializePermissionAssignments(): void {
    if (!this.permissionDefinitions.length || !this.userTypes.length) {
      this.permissionAssignments = {};
      return;
    }

    const nextAssignments: Record<string, Record<string, boolean>> = {};

    for (const definition of this.permissionDefinitions) {
      const existing = this.permissionAssignments[definition.id] ?? {};
      const assignmentForPermission: Record<string, boolean> = {};

      for (const userType of this.userTypes) {
        assignmentForPermission[userType] = existing[userType] ?? false;
      }

      nextAssignments[definition.id] = assignmentForPermission;
    }

    this.permissionAssignments = nextAssignments;
  }

  async saveChanges(): Promise<void> {
    const { isConfirmed } = await Swal.fire({
      title: '¿Desea confirmar los cambios hechos?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Confirmar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#C567FF',
      cancelButtonColor: '#2C2048',
      background: '#261C38',
      color: '#ffffff'
    });

    if (!isConfirmed) {
      return;
    }

    const payload = this.buildConfiguracionPayload();

    try {
      await firstValueFrom(this.configuracionSistemaService.guardarConfiguraciones(payload));
      // Refrescar permisos del usuario actual para reflejar cambios sin F5
      try { this.perm.loadMine(); } catch {}

      await Swal.fire({
        icon: 'success',
        title: 'Cambios guardados',
        background: '#261C38',
        color: '#ffffff',
        confirmButtonText: 'Aceptar',
        confirmButtonColor: '#C567FF'
      });
    } catch (error) {
      const message = this.resolveErrorMessage(error);

      await Swal.fire({
        icon: 'error',
        title: 'No se pudieron guardar los cambios',
        text: message,
        background: '#261C38',
        color: '#ffffff',
        confirmButtonText: 'Entendido',
        confirmButtonColor: '#C567FF'
      });
    }
  }

  private buildConfiguracionPayload(): ConfiguracionSistemaPayload {
    const configuraciones = this.buildConfiguraciones();
    const permisos = this.buildPermisos();

    return {
      configuraciones,
      permisos
    };
  }

  private buildConfiguraciones(): ConfiguracionesDTO {
    const items: ConfiguracionItemDTO[] = [];

    const addConfiguracion = (nombre: string, activo: boolean, valor?: number | string | null) => {
      const entry: ConfiguracionItemDTO = { nombre, activo };
      if (valor !== undefined) {
        entry.valor = valor;
      }
      items.push(entry);
    };

    addConfiguracion('Eventos - descripcion', this.eventConfig.descripcion);
    addConfiguracion('Eventos - direccion', this.eventConfig.direccion);
    const imagenesClamped = this.clampImagenes(this.eventConfig.imagenes);
    // Asegurar que el estado y el valor respeten los limites definidos
    this.eventConfig.imagenes = imagenesClamped;
    addConfiguracion('Eventos - cantidad de imagenes', imagenesClamped > 0, imagenesClamped);

    for (const notification of this.notifications) {
      addConfiguracion(`Notificaciones - ${notification.name} - genera`, notification.generaNotificacion);
      addConfiguracion(`Notificaciones - ${notification.name} - notificarPorMail`, notification.notificarPorMail);
    }

    // Guardar parámetro de proximidad (0 desactiva notificación anticipada)
    const proxRow = this.notifications.find(n => (n.name || '').toLowerCase() === 'proximidad de eventos');
    const days = Number(proxRow?.diasPrevios ?? this.proximityDays);
    const safeDays = Number.isFinite(days) && days >= 0 ? Math.trunc(days) : 2;
    this.proximityDays = safeDays;
    if (proxRow) proxRow.diasPrevios = safeDays;
    addConfiguracion('Notificaciones - Proximidad de eventos - dias previos', safeDays > 0, safeDays);

    for (const recommendation of this.recommendations) {
      const prefix = recommendation.sourcePrefix ?? (recommendation.group === 'order' ? 'Orden - ' : 'Filtro - ');
      addConfiguracion(`Recomendaciones - ${prefix}${recommendation.name}`, recommendation.enabled);
    }

    for (const group of this.reportGroups) {
      for (const item of group.items) {
        addConfiguracion(`Reportes - ${group.category} - ${item.name}`, item.enabled);
      }
    }

    return { items };
  }

  private buildPermisos(): PermisosDTO {
    const usuarios: { tipoUsuario: string; permisos: PermisoAsignacionDTO[] }[] = [];

    for (const userType of this.userTypes) {
      const permisos: PermisoAsignacionDTO[] = this.permissionDefinitions.map((definition) => ({
        nombre: definition.name,
        activo: this.permissionAssignments[definition.id]?.[userType] ?? false
      }));

      usuarios.push({ tipoUsuario: userType, permisos });
    }

    return { usuarios };
  }

  private applyConfiguracion(payload: ConfiguracionSistemaPayload): void {
    const configuraciones = payload?.configuraciones?.items ?? [];
    this.applyConfiguracionesItems(configuraciones);

    const permisosUsuarios = payload?.permisos?.usuarios ?? [];
    const userTypes = permisosUsuarios
      .map((usuario) => (usuario?.tipoUsuario ?? '').trim())
      .filter((name, index, array) => name && array.indexOf(name) === index);

    this.setUserTypes(userTypes);

    if (!this.userTypes.length) {
      this.permissionDefinitions = [];
      this.permissionAssignments = {};
      return;
    }

    const definitions: PermissionDefinition[] = [];
    const nameToId = new Map<string, string>();
    let counter = 0;

    for (const usuario of permisosUsuarios) {
      for (const asignacion of usuario?.permisos ?? []) {
        const nombre = asignacion?.nombre?.trim();
        if (!nombre || nameToId.has(nombre)) {
          continue;
        }

        const id = `perm-${counter++}`;
        nameToId.set(nombre, id);
        definitions.push({ id, name: nombre });
      }
    }

    this.permissionDefinitions = definitions;
    this.permissionAssignments = {};
    this.initializePermissionAssignments();

    for (const usuario of permisosUsuarios) {
      const userType = usuario?.tipoUsuario?.trim();
      if (!userType || !this.userTypes.includes(userType)) {
        continue;
      }

      for (const asignacion of usuario?.permisos ?? []) {
        const nombre = asignacion?.nombre?.trim();
        if (!nombre) {
          continue;
        }

        const permissionId = nameToId.get(nombre);
        if (!permissionId) {
          continue;
        }

        if (!this.permissionAssignments[permissionId]) {
          this.permissionAssignments[permissionId] = {};
        }

        this.permissionAssignments[permissionId][userType] = !!asignacion.activo;
      }
    }

    if (!this.selectedUserType || !this.userTypes.includes(this.selectedUserType)) {
      this.selectedUserType = this.userTypes[0] ?? null;
    }
  }

  private applyConfiguracionesItems(items: ConfiguracionItemDTO[]): void {
    const eventConfig: EventConfig = { descripcion: false, direccion: false, imagenes: 0 };
    const notificationsMap = new Map<string, NotificationConfig>();
    const recommendationsMap = new Map<string, RecommendationConfig>();
    const reportsMap = new Map<string, { name: string; enabled: boolean }[]>();

    for (const item of items ?? []) {
      const rawName = item?.nombre ?? '';
      const name = String(rawName).trim();
      if (!name) {
        continue;
      }

      if (name.startsWith('Eventos - ')) {
        const detail = name.substring('Eventos - '.length).trim().toLowerCase();
        if (detail === 'descripcion') {
          eventConfig.descripcion = !!item.activo;
        } else if (detail === 'direccion') {
          eventConfig.direccion = !!item.activo;
        } else if (detail === 'cantidad de imagenes') {
          const parsed = Number(item.valor);
          if (!Number.isNaN(parsed)) {
            eventConfig.imagenes = this.clampImagenes(parsed);
          }
        }
        continue;
      }

      

      if (name.startsWith('Notificaciones - ')) {
        const remainder = name.substring('Notificaciones - '.length);
        const segments = remainder.split(' - ').map((segment) => segment.trim()).filter(Boolean);
        if (!segments.length) {
          continue;
        }
        const notifName = segments[0];
        const entry = notificationsMap.get(notifName) ?? { name: notifName, generaNotificacion: false, notificarPorMail: false } as NotificationConfig;
        // Capturar parámetro de días previos para proximidad
        if (segments.length >= 2 && notifName.toLowerCase() === 'proximidad de eventos' && segments[1].toLowerCase() === 'dias previos') {
          const parsed = Number(item.valor);
          const days = Number.isFinite(parsed) && parsed >= 0 ? Math.trunc(parsed) : 2;
          this.proximityDays = days;
          entry.diasPrevios = days;
          notificationsMap.set(notifName, entry);
          continue;
        }
        const property = (segments[1] ?? '').toLowerCase();
        if (property === 'genera') {
          entry.generaNotificacion = !!item.activo;
        } else if (property === 'notificarpormail' || property === 'notificar por mail') {
          entry.notificarPorMail = !!item.activo;
        }
        notificationsMap.set(notifName, entry);
        continue;
      }

      if (name.startsWith('Recomendaciones - ')) {
        const remainder = name.substring('Recomendaciones - '.length);
        const segments = remainder.split(' - ').map((segment) => segment.trim()).filter(Boolean);
        if (!segments.length) {
          continue;
        }
        let group: RecommendationConfig['group'] = 'filter';
        let recName: string;
        let sourcePrefix = '';
        const firstSegment = segments[0]?.toLowerCase();
        if (firstSegment === 'filtro') {
          group = 'filter';
          sourcePrefix = 'Filtro - ';
          recName = segments.slice(1).join(' - ');
        } else if (firstSegment === 'orden' || firstSegment === 'order') {
          group = 'order';
          sourcePrefix = 'Orden - ';
          recName = segments.slice(1).join(' - ');
        } else {
          recName = segments.join(' - ');
        }
        recName = recName.trim();
        if (!recName) {
          recName = segments[0];
        }

        const normalizedName = recName.toLowerCase();
        if (normalizedName === 'eventos cercanos' || normalizedName === 'seguidores o interesados') {
          group = 'order';
          sourcePrefix = 'Orden - ';
        }

        const existingRecommendation = recommendationsMap.get(recName);
        if (existingRecommendation) {
          existingRecommendation.enabled = !!item.activo;
          if (group === 'order') {
            existingRecommendation.group = 'order';
            existingRecommendation.sourcePrefix = 'Orden - ';
          }
        } else {
          recommendationsMap.set(recName, { name: recName, enabled: !!item.activo, group, sourcePrefix });
        }
        continue;
      }

      if (name.startsWith('Reportes - ')) {
        const remainder = name.substring('Reportes - '.length);
        const segments = remainder.split(' - ').map((segment) => segment.trim()).filter(Boolean);
        if (!segments.length) {
          continue;
        }
        const category = segments.shift() ?? 'Otros';
        const reportName = segments.join(' - ') || category;
        const list = reportsMap.get(category) ?? [];
        const existingReport = list.find((entry) => entry.name === reportName);
        if (existingReport) {
          existingReport.enabled = !!item.activo;
        } else {
          list.push({ name: reportName, enabled: !!item.activo });
        }
        reportsMap.set(category, list);
        continue;
      }
    }

    this.eventConfig = eventConfig;
    this.notifications = Array.from(notificationsMap.values()).sort((a, b) => a.name.localeCompare(b.name));

    const recommendationOrder = { filter: 0, order: 1 } as const;
    this.recommendations = Array.from(recommendationsMap.values()).sort((a, b) => {
      const groupDiff = recommendationOrder[a.group] - recommendationOrder[b.group];
      return groupDiff !== 0 ? groupDiff : a.name.localeCompare(b.name);
    });

    // Enforce exclusivity and at least one enabled per pair
    this.normalizeRecommendationExclusivity();

    const reportGroups: ReportConfig[] = Array.from(reportsMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([category, entries]) => ({
        category,
        items: entries.sort((a, b) => a.name.localeCompare(b.name))
      }));
    this.reportGroups = reportGroups;
  }


  // Controlador del input para mantener el rango [IMAGENES_MIN, IMAGENES_MAX]
  onImagenesChange(value: number | string): void {
    const n = Number(value);
    if (Number.isNaN(n)) {
      this.eventConfig.imagenes = this.IMAGENES_MIN;
      return;
    }
    this.eventConfig.imagenes = this.clampImagenes(n);
  }

  private clampImagenes(value: number): number {
    if (value == null || Number.isNaN(value)) return this.IMAGENES_MIN;
    return Math.min(this.IMAGENES_MAX, Math.max(this.IMAGENES_MIN, Math.trunc(value)));
  }

  private resolveErrorMessage(error: unknown): string {
    if (!error) {
      return 'Error desconocido.';
    }

    if (typeof error === 'string') {
      return error;
    }

    if (error instanceof Error) {
      return error.message || 'Error desconocido.';
    }

    const maybeError = error as { error?: { message?: string; error?: string } };
    if (maybeError?.error?.message) {
      return String(maybeError.error.message);
    }

    if (maybeError?.error?.error) {
      return String(maybeError.error.error);
    }

    return 'Error desconocido.';
  }

  // ================= Recomendaciones: Exclusividad =================
  onRecommendationFilterToggle(item: RecommendationConfig, value: boolean): void {
    if (!item || item.group !== 'filter') return;
    item.enabled = !!value;
    this.applyExclusiveRuleFor(item);
  }

  private normalizeRecommendationExclusivity(): void {
    // Usuarios: Mas seguidores vs Eventos recien creados
    const usuariosSeg = this.findRecommendation('Usuarios - Mas seguidores');
    const usuariosRec = this.findRecommendation('Usuarios - Eventos recien creados');
    if (usuariosSeg && usuariosRec) {
      if (!usuariosSeg.enabled && !usuariosRec.enabled) usuariosSeg.enabled = true;
      if (usuariosSeg.enabled && usuariosRec.enabled) usuariosRec.enabled = false;
    }

    // Eventos: Mas proximos vs Mas interesados
    const eventosProx = this.findRecommendation('Eventos - Mas proximos');
    const eventosInt = this.findRecommendation('Eventos - Mas interesados');
    if (eventosProx && eventosInt) {
      if (!eventosProx.enabled && !eventosInt.enabled) eventosProx.enabled = true;
      if (eventosProx.enabled && eventosInt.enabled) eventosInt.enabled = false;
    }
  }

  private applyExclusiveRuleFor(changed: RecommendationConfig): void {
    const name = (changed?.name || '').toLowerCase();
    const isUsuariosSeg = name.includes('usuarios') && name.includes('mas seguidores');
    const isUsuariosRec = name.includes('usuarios') && name.includes('eventos recien creados');
    const isEventosProx = name.includes('eventos') && name.includes('mas proximos');
    const isEventosInt = name.includes('eventos') && name.includes('mas interesados');

    if (isUsuariosSeg || isUsuariosRec) {
      const a = this.findRecommendation('Usuarios - Mas seguidores');
      const b = this.findRecommendation('Usuarios - Eventos recien creados');
      if (a && b) {
        if (changed.enabled) {
          (changed === a ? b : a).enabled = false;
        } else {
          if (!a.enabled && !b.enabled) (changed === a ? b : a).enabled = true;
        }
      }
    }

    if (isEventosProx || isEventosInt) {
      const a = this.findRecommendation('Eventos - Mas proximos');
      const b = this.findRecommendation('Eventos - Mas interesados');
      if (a && b) {
        if (changed.enabled) {
          (changed === a ? b : a).enabled = false;
        } else {
          if (!a.enabled && !b.enabled) (changed === a ? b : a).enabled = true;
        }
      }
    }
  }

  private findRecommendation(name: string): RecommendationConfig | undefined {
    return this.recommendations.find(r => r.group === 'filter' && r.name.toLowerCase() === name.toLowerCase());
  }
}
