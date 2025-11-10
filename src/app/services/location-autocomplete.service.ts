import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map, from, of, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';

export interface SugerenciaUbicacion {
  displayName: string;
  lat?: number;
  lon?: number;
  placeId?: string; // cuando proviene de Google
  provider?: 'google' | 'osm';
}

@Injectable({ providedIn: 'root' })
export class LocationAutocompleteService {
  private nominatimUrl = 'https://nominatim.openstreetmap.org/search';
  private photonUrl = 'https://photon.komoot.io/api/';
  private googleApiKey = (environment as any).googleMapsApiKey as string | undefined;
  private googleLoaded = false;
  private googleLoading: Promise<void> | null = null;
  // Prioridad regional: Mendoza, Argentina
  private readonly mendoza = { lat: -32.8895, lon: -68.8458, bbox: { west: -69.4, south: -33.2, east: -68.2, north: -32.6 } };

  constructor(private http: HttpClient) {}

  buscar(query: string, limit: number = 6, countryBias: string = 'ar'): Observable<SugerenciaUbicacion[]> {
    if (!query || query.trim().length < 2) {
      return new Observable((obs) => {
        obs.next([]);
        obs.complete();
      });
    }
    if (this.googleApiKey && this.googleApiKey.trim().length > 0) {
      return from(this.buscarGoogle(query, limit, countryBias));
    }
    // Estrategia sin Google (priorizar Mendoza):
    // 1) OSM limitado a Mendoza (bounded)
    // 2) OSM con query + "Mendoza Argentina" (sin bounded)
    // 3) Photon con sesgo (lat/lon) + query + "Mendoza"
    // 4) Photon sesgado con query original
    // 5) OSM general para completar
    return this.buscarOSM(query, limit, countryBias, true).pipe(
      switchMap(mdzOnly => {
        if ((mdzOnly?.length || 0) > 0) return of(this.prioritizeMendoza(mdzOnly).slice(0, limit));
        // 2) OSM con query + Mendoza
        return this.buscarOSM(`${query} Mendoza Argentina`, limit, countryBias, false).pipe(
          switchMap(osmQ => {
            const pre2 = this.prioritizeMendoza(osmQ || []);
            const need2 = Math.max(0, limit - pre2.length);
            if (need2 <= 0) return of(pre2.slice(0, limit));
            // 3) Photon con query + Mendoza
            return from(this.buscarPhoton(`${query} Mendoza`, need2, countryBias, true)).pipe(
              switchMap(phQ => {
                const pre3 = this.mergeUnique(pre2, this.prioritizeMendoza(phQ || []));
                const need3 = Math.max(0, limit - pre3.length);
                if (need3 <= 0) return of(pre3.slice(0, limit));
                // 4) Photon con query original
                return from(this.buscarPhoton(query, need3, countryBias, true)).pipe(
                  switchMap(ph => {
                    const pre4 = this.mergeUnique(pre3, this.prioritizeMendoza(ph || []));
                    const still = Math.max(0, limit - pre4.length);
                    if (still <= 0) return of(pre4.slice(0, limit));
                    // 5) OSM general para completar
                    return this.buscarOSM(query, still, countryBias, false).pipe(
                      map(osmAll => this.mergeUnique(pre4, osmAll).slice(0, limit))
                    );
                  })
                );
              })
            );
          })
        );
      })
    );
  }

  /**
   * Geocodifica un texto de dirección completo y devuelve lat/lon precisos.
   * - Si hay API key de Google: usa Geocoder con sesgo a AR y Mendoza.
   * - Caso contrario: usa Nominatim (OSM) con country bias.
   */
  async geocodeAddress(address: string, countryBias: string = 'ar'): Promise<{ lat: number; lon: number } | null> {
    const query = (address || '').trim();
    if (!query) return null;

    // Preferir Google si está disponible
    if (this.googleApiKey && this.googleApiKey.trim().length > 0) {
      try {
        await this.ensureGoogle();
        // @ts-ignore
        const geocoder = new (window as any).google.maps.Geocoder();
        // @ts-ignore
        const g = (window as any).google;
        // Construir bounds sesgados a Mendoza (no obligatorio, solo bias)
        const b = this.mendoza.bbox;
        // @ts-ignore
        const bounds = new g.maps.LatLngBounds(
          new g.maps.LatLng(b.south, b.west),
          new g.maps.LatLng(b.north, b.east)
        );
        return await new Promise<{ lat: number; lon: number } | null>((resolve) => {
          geocoder.geocode({ address: query, region: countryBias, bounds }, (results: any[], status: any) => {
            if (!results || !results.length) return resolve(null);
            const loc = results[0]?.geometry?.location;
            if (!loc) return resolve(null);
            const lat = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
            const lng = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
            resolve({ lat, lon: lng });
          });
        });
      } catch {
        // Si falla Google, continuar con OSM
      }
    }

    // Fallback OSM Nominatim
    try {
      const params = new URLSearchParams({
        q: query,
        format: 'jsonv2',
        addressdetails: '1',
        limit: '1',
        'accept-language': 'es'
      });
      if (countryBias) params.append('countrycodes', countryBias);
      const url = `${this.nominatimUrl}?${params.toString()}`;
      const data: any[] = await fetch(url).then(r => r.json());
      if (!Array.isArray(data) || data.length === 0) return null;
      const r = data[0];
      const lat = parseFloat(r.lat);
      const lon = parseFloat(r.lon);
      if (isFinite(lat) && isFinite(lon)) return { lat, lon };
      return null;
    } catch {
      return null;
    }
  }

  private ensureGoogle(): Promise<void> {
    if (this.googleLoaded) return Promise.resolve();
    if (this.googleLoading) return this.googleLoading;
    const key = this.googleApiKey || '';
    this.googleLoading = new Promise<void>((resolve, reject) => {
      const scriptId = 'google-maps-places-script';
      if (document.getElementById(scriptId)) {
        this.googleLoaded = true;
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.defer = true;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places&language=es`;
      script.onload = () => { this.googleLoaded = true; resolve(); };
      script.onerror = (e) => reject(e);
      document.head.appendChild(script);
    });
    return this.googleLoading;
  }

  private async buscarGoogle(query: string, limit: number, countryBias?: string): Promise<SugerenciaUbicacion[]> {
    await this.ensureGoogle();
    // @ts-ignore
    const svc = new (window as any).google.maps.places.AutocompleteService();
    return new Promise((resolve) => {
      const req: any = { input: query, types: ['geocode'] };
      if (countryBias) {
        req.componentRestrictions = { country: countryBias };
      }
      // Dar prioridad a Mendoza usando locationBias (si el SDK lo soporta)
      req.locationBias = { radius: 100000, center: { lat: this.mendoza.lat, lng: this.mendoza.lon } } as any;
      svc.getPlacePredictions(req, (preds: any[]) => {
        const out: SugerenciaUbicacion[] = (preds || []).slice(0, limit).map(p => ({
          displayName: p.description,
          placeId: p.place_id,
          provider: 'google'
        }));
        resolve(out);
      });
    });
  }

  async resolverLatLonDePlace(placeId: string): Promise<{ lat: number; lon: number } | null> {
    await this.ensureGoogle();
    return new Promise((resolve) => {
      // Necesita un mapa o un div para PlacesService
      const div = document.createElement('div');
      // @ts-ignore
      const svc = new (window as any).google.maps.places.PlacesService(div);
      // @ts-ignore
      svc.getDetails({ placeId, fields: ['geometry'] }, (place: any, status: any) => {
        if (!place || !place.geometry || !place.geometry.location) {
          resolve(null);
          return;
        }
        const g = place.geometry.location;
        // g may be LatLng or function-like
        const lat = typeof g.lat === 'function' ? g.lat() : g.lat;
        const lng = typeof g.lng === 'function' ? g.lng() : g.lng;
        resolve({ lat, lon: lng });
      });
    });
  }

  private async buscarPhoton(query: string, limit: number, countryBias?: string, preferMendoza = false): Promise<SugerenciaUbicacion[]> {
    // Photon solo soporta lang: default|en|de|fr (no 'es')
    const params = new URLSearchParams({ q: query, lang: 'en', limit: String(limit * 2) });
    if (preferMendoza) {
      params.append('lat', String(this.mendoza.lat));
      params.append('lon', String(this.mendoza.lon));
    }
    const url = `${this.photonUrl}?${params.toString()}`;
    try {
      const resp: any = await fetch(url).then(r => r.json());
      const feats = (resp?.features ?? []) as any[];
      const mapped = feats.map(f => {
        const p = f.properties || {};
        const c = f.geometry?.coordinates || [];
        const parts = [p.name, p.city, p.state, p.country].filter(Boolean);
        const display = parts.join(', ');
        const cc = (p.countrycode || '').toLowerCase();
        return {
          displayName: display || p.name || '',
          lat: c?.length ? c[1] : undefined,
          lon: c?.length ? c[0] : undefined,
          provider: 'osm' as const,
          // Photon es OSM-based
          placeId: undefined,
          countrycode: cc
        } as any as SugerenciaUbicacion & { countrycode?: string };
      }).filter(s => s.displayName);

      const prefer = (mapped as any[]).filter(m => !countryBias || m.countrycode === countryBias.toLowerCase());
      const mendozaFirst = (arr: any[]) => arr.sort((a,b) => (/(mendoza)/i.test(a.displayName) ? -1 : 1));
      const preferred = mendozaFirst(prefer);
      const others = (mapped as any[]).filter(m => !prefer.includes(m));
      return ([...preferred, ...others] as SugerenciaUbicacion[]).slice(0, limit);
    } catch {
      return [];
    }
  }

  private buscarOSM(query: string, limit: number, countryBias?: string, preferMendoza = false): Observable<SugerenciaUbicacion[]> {
    let params = new HttpParams()
      .set('q', query)
      .set('format', 'jsonv2')
      .set('addressdetails', '1')
      .set('limit', (limit * 2).toString())
      .set('accept-language', 'es');
    if (countryBias) params = params.set('countrycodes', countryBias);
    if (preferMendoza) {
      const b = this.mendoza.bbox;
      params = params.set('viewbox', `${b.west},${b.north},${b.east},${b.south}`);
      params = params.set('bounded', '1');
    }

    return this.http.get<any[]>(this.nominatimUrl, { params }).pipe(
      map(results => {
        const list = (results || []).map(r => ({
          displayName: r.display_name as string,
          lat: parseFloat(r.lat),
          lon: parseFloat(r.lon),
          provider: 'osm' as const,
        } as SugerenciaUbicacion));
        return this.prioritizeMendoza(list).slice(0, limit);
      })
    );
  }

  private mergeUnique(a: SugerenciaUbicacion[] = [], b: SugerenciaUbicacion[] = []): SugerenciaUbicacion[] {
    const seen = new Set<string>();
    const out: SugerenciaUbicacion[] = [];
    const push = (x: SugerenciaUbicacion) => {
      const k = (x.displayName || '').toLowerCase();
      if (k && !seen.has(k)) { seen.add(k); out.push(x); }
    };
    a.forEach(push); b.forEach(push);
    return out;
  }

  private prioritizeMendoza(list: SugerenciaUbicacion[] = []): SugerenciaUbicacion[] {
    const containsMdz = (s: SugerenciaUbicacion) => /mendoza|argentina/i.test(s.displayName || '');
    const dist = (s: SugerenciaUbicacion) => {
      if (typeof s.lat !== 'number' || typeof s.lon !== 'number') return Number.POSITIVE_INFINITY;
      const dLat = (s.lat - this.mendoza.lat);
      const dLon = (s.lon - this.mendoza.lon);
      return Math.sqrt(dLat * dLat + dLon * dLon);
    };
    return [...list].sort((a, b) => {
      const am = containsMdz(a) ? 0 : 1;
      const bm = containsMdz(b) ? 0 : 1;
      if (am !== bm) return am - bm;
      return dist(a) - dist(b);
    });
  }
}
