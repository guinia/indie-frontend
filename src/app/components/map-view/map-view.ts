import { Component, Input, ElementRef, AfterViewInit, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';

type Marker = { lat: number; lon: number; title?: string };

@Component({
  selector: 'app-map-view',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="map-container">
      <div class="map" #container></div>
      <button *ngIf="showControls" class="map-ctrl" type="button" (click)="recenter()" title="Centrar en mis ubicaciones">
        ⤢
      </button>
    </div>
  `,
  styleUrls: ['./map-view.scss']
})
export class MapViewComponent implements AfterViewInit, OnChanges {
  @Input() markers: Marker[] = [];
  @Input() zoom = 12;
  @Input() showControls = true;

  private map: any;
  private L: any;
  private container?: HTMLDivElement;

  constructor(private el: ElementRef) {}

  async ngAfterViewInit() {
    this.container = this.el.nativeElement.querySelector('.map');
    await this.ensureLeaflet();
    this.initMap();
    this.updateMarkers();
  }

  async ngOnChanges(ch: SimpleChanges) {
    if (!this.map) return;
    this.updateMarkers();
  }

  private async ensureLeaflet(): Promise<void> {
    const win = window as any;
    if (win.L) { this.L = win.L; return; }
    await new Promise<void>((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(css);
      const s = document.createElement('script');
      s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject();
      document.body.appendChild(s);
    });
    this.L = (window as any).L;
  }

  private initMap() {
    const L = this.L;
    if (!this.container) return;
    // Default center: UTN FR Mendoza
    const center = this.getDefaultCenter();
    this.map = L.map(this.container).setView([center.lat, center.lon], this.zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(this.map);
  }

  private updateMarkers() {
    if (!this.map || !this.L) return;
    const L = this.L;
    // remove previous layers except tile layer
    this.map.eachLayer((layer: any) => {
      if (!layer.getAttribution) { this.map.removeLayer(layer); }
    });
    const list = this.markers && this.markers.length ? this.markers : [this.getDefaultCenter(true)];
    const group: any[] = [];
    list.forEach(m => {
      const marker = L.marker([m.lat, m.lon]);
      if (m.title) {
        marker.bindPopup(m.title);
        marker.bindTooltip(m.title, { direction: 'top', offset: [0, -8] });
      }
      marker.addTo(this.map);
      group.push(marker);
    });
    if (group.length > 1) {
      const g = L.featureGroup(group);
      this.map.fitBounds(g.getBounds().pad(0.25));
    } else {
      const c = list[0];
      this.map.setView([c.lat, c.lon], this.zoom);
    }
  }

  private getDefaultCenter(asMarker = false): Marker {
    // Universidad Tecnologica Nacional - Facultad Regional Mendoza
    const lat = -32.8895; const lon = -68.8458;
    return asMarker ? { lat, lon, title: 'UTN FR Mendoza' } : { lat, lon } as Marker;
  }

  recenter() {
    if (!this.map) return;
    this.updateMarkers();
  }
}
