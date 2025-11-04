import { Component, Input, OnDestroy, OnInit, HostListener, HostBinding } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { ContenidoDigitalService, ArchivoMeta } from '../../services/contenido-digital.service';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-galleria',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './galleria.html',
  styleUrl: './galleria.scss'
})
export class Galleria implements OnInit, OnDestroy {
  @Input() userId?: string | null;
  @Input() canEdit: boolean = false;
  @HostBinding('class.is-empty') get isEmpty() { return !this.loading && this.images.length === 0; }
  @HostBinding('class.has-images') get hasImages() { return !this.loading && this.images.length > 0; }

  images: { id: string; url: string; name: string; mime?: string; isVideo?: boolean }[] = [];
  // Permitir claves faltantes para que el template pueda usar "?."
  metas: Partial<Record<string, { titulo?: string; descripcion?: string }>> = {};
  private _urls: string[] = [];

  // carousel state
  visibleCount = 3;
  index = 0;

  // lightbox
  showLightbox = false;
  lightboxIndex = 0;

  loading = false;
  errorMsg = '';

  constructor(private cdSvc: ContenidoDigitalService) {}

  ngOnInit(): void {
    this.updateVisibleCount();
    this.loadImages();
  }

  ngOnDestroy(): void {
    this._urls.forEach(u => { try { URL.revokeObjectURL(u); } catch {} });
    this._urls = [];
  }

  @HostListener('window:resize')
  updateVisibleCount() {
    const w = window.innerWidth || 1024;
    if (w <= 480) this.visibleCount = 1;
    else if (w <= 768) this.visibleCount = 2;
    else this.visibleCount = 3;
  }

  private loadImages(): void {
    if (!this.userId) { this.images = []; return; }
    this.loading = true; this.errorMsg = '';
    this.cdSvc.listarPorUsuario(this.userId).subscribe({
      next: (list: ArchivoMeta[]) => {
        // descargar blobs
        const arr: { id: string; url: string; name: string; mime?: string; isVideo?: boolean }[] = [];
        let pending = list.length;
        if (pending === 0) { this.images = []; this.loading = false; return; }
        // ordenar por 'orden' y luego por nombre si viene cargado
        const sorted = [...list].sort((a,b) => (a.orden ?? 0) - (b.orden ?? 0) || a.nombreArchivo.localeCompare(b.nombreArchivo));
        sorted.forEach(meta => {
          this.metas[meta.id] = { titulo: meta.titulo, descripcion: meta.descripcion };
          this.cdSvc.getBytesBlob(meta.id).subscribe({
            next: (blob: Blob) => {
              if (!blob || blob.size === 0) { pending--; if (pending===0){this.finishLoad(arr);} return; }
              const url = URL.createObjectURL(blob);
              this._urls.push(url);
              const mime = (blob && (blob as any).type) ? (blob as any).type as string : meta.tipoArchivo;
              const isVideo = (mime || '').startsWith('video/');
              arr.push({ id: meta.id, url, name: meta.nombreArchivo, mime, isVideo });
              pending--; if (pending === 0) this.finishLoad(arr);
            },
            error: () => { pending--; if (pending===0){this.finishLoad(arr);} }
          });
        });
      },
      error: () => { this.errorMsg = 'No se pudo cargar el contenido digital.'; this.loading = false; }
    });
  }

  private finishLoad(arr: {id:string;url:string;name:string;mime?:string;isVideo?:boolean}[]) {
    // ordenar por nombre o dejar como viene
    this.images = arr;
    this.loading = false;
    this.index = 0;
  }

  canPrev(): boolean { return this.index > 0; }
  canNext(): boolean { return this.index + this.visibleCount < this.images.length; }
  prev(): void { if (this.canPrev()) this.index--; }
  next(): void { if (this.canNext()) this.index++; }

  open(i: number): void { this.lightboxIndex = i; this.showLightbox = true; }
  close(): void { this.showLightbox = false; }
  lbPrev(): void { if (this.images.length) this.lightboxIndex = (this.lightboxIndex - 1 + this.images.length) % this.images.length; }
  lbNext(): void { if (this.images.length) this.lightboxIndex = (this.lightboxIndex + 1) % this.images.length; }

  // edit actions
  onFileChange(ev: any) {
    const files: FileList = ev?.target?.files;
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    // validación de tamaño para videos (máx 50MB)
    const MAX_VIDEO = 50 * 1024 * 1024; // 50MB
    const filtered = list.filter(f => {
      const isVideo = (f.type || '').startsWith('video/');
      if (isVideo && f.size > MAX_VIDEO) {
        Swal.fire({ icon: 'error', title: 'Video demasiado grande', text: 'El video no debe superar 50MB.', heightAuto: false, returnFocus: false, scrollbarPadding: false });
        return false;
      }
      return true;
    });
    if (filtered.length === 0) return;
    // subir en serie para simplificar
    const uploadNext = () => {
      const f = filtered.shift();
      if (!f) { this.loadImages(); return; }
      this.cdSvc.subir(f).subscribe({ next: () => uploadNext(), error: () => uploadNext() });
    };
    uploadNext();
  }

  eliminar(id: string) {
    if (!this.canEdit) return;
    Swal.fire({
      icon: 'question',
      title: '¿Eliminar contenido?',
      text: 'Esta acción eliminará el archivo permanentemente',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
      heightAuto: false,
      returnFocus: false,
      scrollbarPadding: false,
      focusConfirm: true
    }).then((result) => {
      if (result.isConfirmed) {
        this.cdSvc.eliminarMio(id).subscribe({
          next: () => {
            this.loadImages();
            Swal.fire({ icon: 'success', title: 'Contenido eliminado', timer: 1500, showConfirmButton: false, heightAuto: false, returnFocus: false, scrollbarPadding: false });
          },
          error: () => {
            Swal.fire({ icon: 'error', title: 'Error', text: 'No se pudo eliminar el archivo', timer: 2000, showConfirmButton: false, heightAuto: false, returnFocus: false, scrollbarPadding: false });
          }
        });
      }
    });
  }

  // ===== Drag & Drop reorder (solo si canEdit) =====
  draggingIndex: number | null = null;
  onDragStart(idx: number, ev: DragEvent) { if (!this.canEdit) return; this.draggingIndex = idx; ev.dataTransfer?.setData('text/plain', String(idx)); }
  onDragOver(idx: number, ev: DragEvent) { if (!this.canEdit) return; ev.preventDefault(); }
  onDrop(idx: number, ev: DragEvent) {
    if (!this.canEdit) return; ev.preventDefault();
    const fromStr = ev.dataTransfer?.getData('text/plain');
    const from = fromStr ? parseInt(fromStr, 10) : this.draggingIndex;
    if (from == null || isNaN(from)) return;
    if (from === idx) return;
    const arr = [...this.images];
    const [moved] = arr.splice(from, 1);
    arr.splice(idx, 0, moved);
    this.images = arr;
    this.draggingIndex = null;
    // persistir
    this.cdSvc.reordenar(this.images.map(it => it.id)).subscribe();
  }

  // ===== Editar titulo/descripcion =====
  editing = false;
  editTitulo = '';
  editDescripcion = '';
  startEditCurrent() {
    if (!this.canEdit || !this.images.length) return;
    const id = this.images[this.lightboxIndex].id;
    const m = this.metas[id] || {};
    this.editTitulo = m.titulo || '';
    this.editDescripcion = m.descripcion || '';
    this.editing = true;
  }
  cancelEdit() { this.editing = false; }
  saveEdit() {
    if (!this.canEdit) return;
    const id = this.images[this.lightboxIndex].id;
    this.cdSvc.actualizarMeta(id, { titulo: this.editTitulo, descripcion: this.editDescripcion }).subscribe({
      next: (meta) => { this.metas[id] = { titulo: meta.titulo, descripcion: meta.descripcion }; this.editing = false; },
      error: () => { this.editing = false; }
    });
  }
}
