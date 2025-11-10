import { DialogRef, DIALOG_DATA } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, HostListener, OnInit, Inject, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { HttpEventType } from '@angular/common/http';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';

import { EventoService } from '../../services/evento.service';
import { CalendarioService } from '../../services/calendario.service';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { ColaboradoresService } from '../../services/colaboradores.service';
import { ArchivoEventoService, ImagenEvento } from '../../services/archivo-evento.service';
import { Usuario } from '../../core/models/usuario.model';
import { NgZone } from '@angular/core';
import Swal from 'sweetalert2';
import { ImageDisplayComponent } from '../image-display/image-display.component';
import { FechaBloqueadaResponseDTO } from '../../core/models/calendario.model';
import { PublicConfigService, EventConfig } from '../../core/services/public-config.service';
import { LocationAutocompleteService, SugerenciaUbicacion } from '../../services/location-autocomplete.service';

@Component({
  selector: 'app-publicar-evento',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule, ImageDisplayComponent],
  templateUrl: './publicar-evento.html',
  styleUrls: ['./publicar-evento.scss', './imagen-modal.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PublicarEvento implements OnInit {
  borradores: any[] = [];
  borradorSeleccionado: any = null;
  currentUserId: string | null = null;
  draftId: string | null = null;
  isPublishedEdit = false;

  // Colaboradores
  usuariosBuscados: Usuario[] = [];
  colaboradores: Usuario[] = [];
  mostrarResultados = false;
  cargandoUsuarios = false;
  isSaving = false;
  private isInteractingWithDropdown = false;

  // Imágenes
  imagenes: {file?: File, url?: string, preview?: string, id?: string, loadError?: boolean, safeUrl?: SafeUrl}[] = [];
  imagenesGuardadas: ImagenEvento[] = [];
  mostrarModalImagen = false;
  isDragging = false;
  uploadProgress = 0;
  isUploading = false;

  // Calendario/conflictos
  fechasBloqueadas: FechaBloqueadaResponseDTO[] = [];
  eventosPublicados: any[] = [];
  calendarioCompleto: any = null;
  calendarioId: string | null = null;
  hasConflicts = false;

  // Config eventos
  eventConfig: EventConfig = { descripcion: true, direccion: true, imagenesMax: 5 };
  imagenesMax = 5;
  dirSugerencias: SugerenciaUbicacion[] = [];
  dirSeleccion?: SugerenciaUbicacion;
  private dialogRef = inject<DialogRef | null>(DialogRef as any, { optional: true });

  constructor(
    private eventoService: EventoService,
    private calendarioService: CalendarioService,
    private authService: AuthService,
    private publicConfig: PublicConfigService,
    private autoService: LocationAutocompleteService,
    private colaboradoresService: ColaboradoresService,
    private archivoEventoService: ArchivoEventoService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone,
    private elementRef: ElementRef,
    private sanitizer: DomSanitizer,
    @Inject(DIALOG_DATA) public data: { draftId?: string, isPublishedEdit?: boolean } = {}
  ) {}

  @HostListener('document:click', ['$event'])
  clickAfuera(event: Event) {
    if (this.mostrarResultados && !this.elementRef.nativeElement.querySelector('.search-container')?.contains(event.target)) {
      this.mostrarResultados = false; this.cdr.markForCheck();
    }
  }

  // Form principal
  applyForm = new FormGroup({
    nombreEvento: new FormControl(''),
    hora: new FormControl(''),
    fecha: new FormControl(''),
    direccion: new FormControl(''),
    descripcion: new FormControl(''),
    usuarioSearch: new FormControl('')
  });
  formSubmitted = false;
  camposRequeridos: string[] = ['nombreEvento', 'fecha', 'hora', 'direccion', 'descripcion'];

  ngOnInit(): void {
    this.isPublishedEdit = !!this.data?.isPublishedEdit;
    if (this.data?.draftId) this.cargarBorradorDirecto(this.data.draftId);

    this.currentUserId = this.authService.getCurrentUserId?.() ?? null;
    this.loadDrafts();

    // Config pública de eventos
    // Forzar actualización por si cambió desde la última carga
    this.publicConfig.refreshEventConfig();
    this.publicConfig.eventConfig$().subscribe(cfg => {
      if (!cfg) return;
      this.eventConfig = cfg; this.imagenesMax = (cfg.imagenesMax ?? 3);
      const base = ['nombreEvento', 'fecha', 'hora'];
      if (cfg.direccion) base.push('direccion');
      if (cfg.descripcion) base.push('descripcion');
      this.camposRequeridos = base;
      if (!cfg.direccion) { this.dirSugerencias = []; this.dirSeleccion = undefined; }
      this.cdr.markForCheck();
    });

    // Búsqueda de colaboradores
    this.applyForm.get('usuarioSearch')?.valueChanges.pipe(debounceTime(300), distinctUntilChanged()).subscribe(v => {
      if (v && v.length >= 2) this.buscarUsuarios(v); else { this.usuariosBuscados = []; this.mostrarResultados = false; }
    });

    // Validaciones stub
    this.applyForm.get('fecha')?.valueChanges.subscribe(() => this.validateConflicts());
    this.applyForm.get('hora')?.valueChanges.subscribe(() => this.validateConflicts());

    // Autocomplete dirección
    this.applyForm.get('direccion')?.valueChanges.pipe(debounceTime(220), distinctUntilChanged()).subscribe((txt) => {
      if (!this.eventConfig.direccion) return;
      const q = (txt ?? '').toString().trim();
      this.dirSeleccion = undefined;
      if (!q || q.length < 2) { this.dirSugerencias = []; this.cdr.markForCheck(); return; }
      this.autoService.buscar(q, 6, 'ar').subscribe(list => { this.dirSugerencias = list || []; this.cdr.markForCheck(); });
    });
  }

  // Borradores
  private loadDrafts(): void { if (!this.currentUserId) return; this.eventoService.getBorradoresPorUsuario(this.currentUserId).subscribe({ next: (d) => this.borradores = d || [], error: () => {} }); }
  cargarBorradorDirecto(id: string): void {
    this.colaboradores = []; this.imagenes = []; this.imagenesGuardadas = [];
    this.zone.run(() => { this.cdr.markForCheck(); this.cdr.detectChanges(); });
    this.eventoService.getEventoPorId(id).subscribe({ next: (evento) => {
      this.borradorSeleccionado = evento; this.draftId = evento.id;
      this.applyForm.patchValue({ nombreEvento: evento.titulo || '', fecha: evento.fechaHoraEvento ? evento.fechaHoraEvento.substring(0,10) : '', hora: evento.fechaHoraEvento ? evento.fechaHoraEvento.substring(11,16) : '', direccion: evento.ubicacion || '', descripcion: evento.descripcion || '' });
      if (evento.colaboradoresIds && Array.isArray(evento.colaboradoresIds)) evento.colaboradoresIds.forEach((uid: string) => this.obtenerDatosColaborador(uid));
    } });
  }
  onBorradorSelect(event: Event) {
    const id = (event.target as HTMLSelectElement).value;
    if (!id) { this.borradorSeleccionado = null; this.draftId = null; this.applyForm.reset(); this.colaboradores = []; this.imagenes = []; this.imagenesGuardadas = []; return; }
    this.colaboradores = []; this.imagenes = []; this.imagenesGuardadas = [];
    this.zone.run(() => { this.cdr.markForCheck(); this.cdr.detectChanges(); });
    this.eventoService.getEventoPorId(id).subscribe({ next: (evento) => {
      this.borradorSeleccionado = evento; this.draftId = evento.id;
      this.applyForm.patchValue({ nombreEvento: evento.titulo, fecha: evento.fechaHoraEvento ? evento.fechaHoraEvento.substring(0,10) : '', hora: evento.fechaHoraEvento ? evento.fechaHoraEvento.substring(11,16) : '', direccion: evento.ubicacion || '', descripcion: evento.descripcion || '' });
      if (evento.colaboradoresIds?.length) evento.colaboradoresIds.forEach((uid: string) => this.obtenerDatosColaborador(uid));
    } });
  }

  // Colaboradores
  get colaboradoresCount(): number { return this.colaboradores ? this.colaboradores.length : 0; }
  get searchTerm(): string { return this.applyForm.get('usuarioSearch')?.value || ''; }
  get isSearchTermTooShort(): boolean { const term = this.searchTerm; return term.length > 0 && term.length < 2; }
  buscarUsuarios(termino: string): void { this.cargandoUsuarios = true; this.mostrarResultados = true; const t = (termino || '').trim(); if (!t || t.length < 2) { this.cargandoUsuarios = false; return; } this.colaboradoresService.buscarUsuariosPorUsername(t).subscribe({ next: (usuarios) => { this.usuariosBuscados = Array.isArray(usuarios) ? usuarios.filter(u => u && u.id && !this.colaboradores.some(c => c && c.id === u.id) && u.id !== this.currentUserId) : []; this.cargandoUsuarios = false; this.cdr.markForCheck(); }, error: () => { this.cargandoUsuarios = false; this.usuariosBuscados = []; } }); }
  agregarColaborador(usuario: Usuario): void { if (!usuario || !usuario.id) return; if (!this.colaboradores.some(c => c && c.id === usuario.id)) { this.colaboradores = [...this.colaboradores, { ...usuario }]; this.cdr.markForCheck(); } this.applyForm.get('usuarioSearch')?.setValue(''); this.usuariosBuscados = []; this.mostrarResultados = false; }
  quitarColaborador(usuario: Usuario): void { if (!usuario || !usuario.id) return; this.colaboradores = this.colaboradores.filter(c => c && c.id !== usuario.id); this.cdr.markForCheck(); }
  obtenerDatosColaborador(userId: string): void { if (!userId) return; this.colaboradoresService.obtenerUsuarioPorId(userId).subscribe({ next: (u) => { if (u && u.id && !this.colaboradores.some(c => c.id === u.id)) { this.colaboradores = [...this.colaboradores, u]; this.zone.run(() => { this.cdr.markForCheck(); this.cdr.detectChanges(); }); } } }); }

  cerrarResultados(): void {
    if (!this.mostrarResultados) return;
    if (!this.isInteractingWithDropdown) {
      setTimeout(() => { this.mostrarResultados = false; this.cdr.markForCheck(); }, 150);
    }
    setTimeout(() => { this.isInteractingWithDropdown = false; }, 200);
  }
  mantenerAbierto(event: MouseEvent): void { this.isInteractingWithDropdown = true; event.stopPropagation(); }

  // Dirección
  seleccionarDireccion(s: SugerenciaUbicacion) { if (!s) return; this.dirSeleccion = s; this.applyForm.get('direccion')?.setValue(s.displayName); this.dirSugerencias = []; this.cdr.markForCheck(); }

  // Imágenes
  abrirModalImagen($event?: Event) {
    $event?.preventDefault();
    this.mostrarModalImagen = true;
    // Cargar imágenes existentes para poder gestionarlas aunque el límite sea 0
    if (this.draftId) {
      this.archivoEventoService.getImagenesEvento(this.draftId).subscribe({
        next: (imgs) => {
          this.imagenesGuardadas = Array.isArray(imgs) ? imgs : [];
          const existentes = (this.imagenesGuardadas || []).map(img => ({ id: img.id, url: img.url }));
          const nuevas = (this.imagenes || []).filter(i => !i.id);
          this.imagenes = [...existentes, ...nuevas];
          if ((this.imagenesMax ?? 0) <= 0) {
            Swal.fire({
              icon: 'info',
              title: 'Imágenes deshabilitadas',
              text: 'Solo podrás ver o eliminar las imágenes existentes. Para subir nuevas, aumenta el límite en configuración.',
              timer: 2800,
              showConfirmButton: false
            });
          }
          this.cdr.markForCheck();
        },
        error: () => {
          if ((this.imagenesMax ?? 0) <= 0) {
            Swal.fire({ icon: 'info', title: 'Imágenes deshabilitadas', text: 'No puedes subir imágenes con el límite actual en 0.', timer: 2400, showConfirmButton: false });
          }
          this.cdr.markForCheck();
        }
      });
    } else {
      if ((this.imagenesMax ?? 0) <= 0) {
        Swal.fire({ icon: 'info', title: 'Imágenes deshabilitadas', text: 'No puedes subir imágenes con el límite actual en 0.', timer: 2400, showConfirmButton: false });
      }
      this.cdr.markForCheck();
    }
  }
  cerrarModalImagen() { this.mostrarModalImagen = false; this.cdr.markForCheck(); }
  onDrop(event: DragEvent): void {
    event.preventDefault(); event.stopPropagation(); this.isDragging = false; const dt = event.dataTransfer; if (!dt || !dt.files) return;
    const disponibles = this.disponiblesParaSubir;
    if (disponibles <= 0) {
      const msg = (this.imagenesMax ?? 0) <= 0 ? 'No se permiten imágenes para este evento.' : `Límite ${this.imagenesMax}. No hay cupo disponible.`;
      Swal.fire({ icon: 'warning', title: 'Límite alcanzado', text: msg, timer: 2000, showConfirmButton: false });
      return;
    }
    const files = Array.from(dt.files).slice(0, disponibles); this.procesarArchivos(files);
  }
  onDragOver(event: DragEvent): void { event.preventDefault(); event.stopPropagation(); this.isDragging = true; }
  onDragLeave(event: DragEvent): void { event.preventDefault(); event.stopPropagation(); this.isDragging = false; }
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement; if (!input.files || input.files.length === 0) return;
    const disponibles = this.disponiblesParaSubir;
    if (disponibles <= 0) {
      const msg = (this.imagenesMax ?? 0) <= 0 ? 'No se permiten imágenes para este evento.' : `Límite ${this.imagenesMax}. No hay cupo disponible.`;
      Swal.fire({ icon: 'warning', title: 'Límite alcanzado', text: msg, timer: 2000, showConfirmButton: false });
      return;
    }
    const files = Array.from(input.files).slice(0, disponibles); this.procesarArchivos(files); input.value = '';
  }
  procesarArchivos(files: File[]): void { const imgs = files.filter(f => f.type.startsWith('image/')); imgs.forEach(file => { const reader = new FileReader(); reader.onload = (e: any) => { const safePreview = this.getSafeUrl(e.target.result); this.imagenes.push({ file, preview: e.target.result, safeUrl: safePreview }); this.cdr.markForCheck(); }; reader.readAsDataURL(file); }); if (imgs.length < files.length) Swal.fire({ icon: 'warning', title: 'Archivos no válidos', text: 'Solo se permiten archivos de imagen.', timer: 2000, showConfirmButton: false }); }
  eliminarImagen(index: number): void { const imagen = this.imagenes[index]; if (imagen?.id) { this.archivoEventoService.deleteImagen(imagen.id).subscribe({ next: () => { this.imagenesGuardadas = this.imagenesGuardadas.filter(x => x.id !== imagen.id); this.imagenes.splice(index, 1); this.cdr.markForCheck(); }, error: () => Swal.fire({ icon: 'error', title: 'No se pudo eliminar la imagen' }) }); } else { this.imagenes.splice(index, 1); this.cdr.markForCheck(); } }
  async guardarImagenes(): Promise<void> {
    if (!this.draftId) { Swal.fire({ icon: 'warning', title: 'Borrador requerido', text: 'Primero debes guardar el borrador', timer: 3000, showConfirmButton: false }); return; }
    const nuevas = this.imagenes.filter(i => i.file && !i.id).map(i => i.file!);
    if (!nuevas.length) { Swal.fire({ icon: 'info', title: 'Sin imágenes nuevas', timer: 2000, showConfirmButton: false }); return; }
    if ((this.imagenesMax ?? 0) <= 0) { Swal.fire({ icon: 'info', title: 'Imágenes deshabilitadas', text: 'La configuración actual no permite subir imágenes.', timer: 2200, showConfirmButton: false }); return; }
    let existentes = 0;
    try { const imgs = await this.archivoEventoService.getImagenesEvento(this.draftId).toPromise(); existentes = Array.isArray(imgs) ? imgs.length : 0; } catch { existentes = 0; }
    const disponibles = Math.max(0, (this.imagenesMax ?? 0) - existentes);
    if (disponibles <= 0) { Swal.fire({ icon: 'warning', title: 'Límite alcanzado', text: `Ya alcanzaste el máximo de ${this.imagenesMax} imágenes para este evento.`, timer: 2600, showConfirmButton: false }); return; }
    const aSubir = nuevas.slice(0, disponibles);
    if (aSubir.length < nuevas.length) {
      Swal.fire({ icon: 'info', title: 'Límite de imágenes', text: `Solo se subirán ${aSubir.length} de ${nuevas.length} imágenes por límite de ${this.imagenesMax}.`, timer: 2800, showConfirmButton: false });
    }
    this.isUploading = true; this.uploadProgress = 0;
    this.archivoEventoService.uploadImagenesWithProgress(this.draftId, aSubir).subscribe({
      next: (evt) => {
        if ((evt as any).type === HttpEventType.UploadProgress) {
          const pe = evt as any; const pct = pe.total ? Math.round((pe.loaded / pe.total) * 100) : 100; this.uploadProgress = pct; this.cdr.markForCheck();
        }
      },
      error: () => { this.isUploading = false; Swal.fire({ icon: 'error', title: 'Error al subir imágenes' }); },
      complete: () => { this.isUploading = false; this.cerrarModalImagen(); this.cdr.markForCheck(); }
    });
  }

  // Validaciones/Conflictos (stub)
  validateConflicts() {}

  protected getSafeUrl(src: string): SafeUrl { return this.sanitizer.bypassSecurityTrustUrl(src); }

  // Cerrar modal (usado por la plantilla)
  closeModal() { try { this.dialogRef?.close(); } catch { /* ignore */ } }

  // Guardar como borrador
  guardarComoBorrador() {
    if (!this.currentUserId) { Swal.fire({ icon: 'warning', title: 'Acceso restringido', text: 'Necesitas iniciar sesión para guardar borradores.', timer: 2000, showConfirmButton: false }); return; }
    this.isSaving = true;
    const form = this.applyForm.value as any;
    let fechaHoraEvento: string | null = null;
    if (form.fecha && form.hora) fechaHoraEvento = `${form.fecha}T${form.hora}`;
    else if (form.fecha) fechaHoraEvento = `${form.fecha}T12:00`;
    else if (form.hora) { const today = new Date().toISOString().split('T')[0]; fechaHoraEvento = `${today}T${form.hora}`; }
    const validCols = this.colaboradores.filter(c => c && c.id);
    const eventoDTO: any = { id: this.draftId, titulo: form.nombreEvento, fechaHoraEvento, ubicacion: this.eventConfig.direccion ? (form.direccion || null) : 'Mendoza, Argentina', descripcion: this.eventConfig.descripcion ? (form.descripcion || null) : 'Evento de INDIE!', idUsuario: this.currentUserId, estadoEvento: 'BORRADOR', colaboradores: validCols.map(c => c.id) };
    this.eventoService.guardarBorrador(eventoDTO).subscribe({ next: (resp) => { this.draftId = resp.id; this.isSaving = false; Swal.fire({ icon: 'success', title: 'Borrador guardado', timer: 1600, showConfirmButton: false }); this.loadDrafts(); }, error: (err) => { this.isSaving = false; const msg = err?.error?.message || 'Error al guardar borrador'; Swal.fire({ icon: 'error', title: 'Error', text: msg }); } });
  }

  // Publicar
  submitApplication() {
    this.formSubmitted = true;
    if (!this.currentUserId) { Swal.fire({ icon: 'warning', title: 'Acceso restringido', text: 'Necesitas iniciar sesión para publicar eventos.', timer: 2000, showConfirmButton: false }); return; }
    const form = this.applyForm.value as any;
    const reqDir = this.eventConfig.direccion; const reqDesc = this.eventConfig.descripcion;
    const faltantes = ['nombreEvento', 'fecha', 'hora'].filter(k => !form[k] || String(form[k]).trim() === '');
    if (reqDir && (!form.direccion || String(form.direccion).trim() === '')) faltantes.push('direccion');
    if (reqDesc && (!form.descripcion || String(form.descripcion).trim() === '')) faltantes.push('descripcion');
    if (faltantes.length) { return; }
    const hoy = new Date(); const fechaIngresada = new Date(`${form.fecha}T${form.hora}`);
    if (fechaIngresada <= hoy) { Swal.fire({ icon: 'warning', title: 'Fecha inválida', text: 'La fecha debe ser posterior a la de hoy' }); return; }
    this.isSaving = true;
    const validCols = this.colaboradores.filter(c => c && c.id);
    const eventoDTO: any = { titulo: form.nombreEvento, fechaHoraEvento: `${form.fecha}T${form.hora}`, ubicacion: this.eventConfig.direccion ? form.direccion : 'Mendoza, Argentina', descripcion: this.eventConfig.descripcion ? form.descripcion : 'Evento de INDIE!', idUsuario: this.currentUserId, estadoEvento: 'PUBLICADO', colaboradores: validCols.map(c => c.id) };
    const obs$ = (this.isPublishedEdit && this.draftId) ? this.eventoService.actualizarEvento(this.draftId, eventoDTO) : this.eventoService.crearEvento(eventoDTO);
    obs$.subscribe({
      next: async (response) => {
        const finalId = response.id;
        const nuevas = (this.imagenes || []).filter(i => i.file).map(i => i.file as File);
        if ((this.imagenesMax ?? 0) <= 0) {
          if (nuevas.length > 0) {
            await Swal.fire({ icon: 'info', title: 'Se publicará sin imágenes', text: 'El límite actual es 0; no se subirán imágenes. Puedes cambiarlos en Configuración.', timer: 2600, showConfirmButton: false });
          }
        } else if (nuevas.length > 0) {
          let existentes = 0;
          try { const imgs = await this.archivoEventoService.getImagenesEvento(finalId).toPromise(); existentes = Array.isArray(imgs) ? imgs.length : 0; } catch { existentes = 0; }
          const disponibles = Math.max(0, (this.imagenesMax ?? 0) - existentes);
          if (disponibles <= 0) {
            await Swal.fire({ icon: 'info', title: 'Límite de imágenes alcanzado', text: `Ya hay ${existentes} imágenes en este evento (máximo ${this.imagenesMax}).`, timer: 2800, showConfirmButton: false });
          } else {
            const aSubir = nuevas.slice(0, disponibles);
            if (aSubir.length < nuevas.length) {
              await Swal.fire({ icon: 'info', title: 'Límite de imágenes', text: `Solo se subirán ${aSubir.length} de ${nuevas.length} imágenes por límite de ${this.imagenesMax}.`, timer: 2800, showConfirmButton: false });
            }
            try { await this.archivoEventoService.uploadImagenes(finalId, aSubir).toPromise(); } catch { /* ignore upload error here; already handled server-side */ }
          }
        }
        this.isSaving = false; this.dialogRef?.close('updated');
      },
      error: (err) => { this.isSaving = false; const msg = err?.error?.message || 'Error al publicar'; Swal.fire({ icon: 'error', title: 'Error', text: msg }); }
    });
  }

  // Estado derivado para mensajes/visibilidad
  get totalImagenesActuales(): number { return (this.imagenes?.length || 0); }
  get disponiblesParaSubir(): number { return Math.max(0, (this.imagenesMax ?? 0) - this.totalImagenesActuales); }
  get canAgregarImagenes(): boolean { return (this.imagenesMax ?? 0) > 0 && this.disponiblesParaSubir > 0; }
}
