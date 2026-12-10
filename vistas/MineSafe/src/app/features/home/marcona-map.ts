import { ChangeDetectionStrategy, Component, computed, inject, model } from '@angular/core';
import { MARCONA, MARCONA_OSM, MARCONA_REFERENCES, inMarconaOutline, positionOrigin, projectMarcona, validPosition } from '../../core/marcona';
import { timeAgo } from '../../core/format';
import { MineStore } from '../../core/mine-store';

@Component({
  selector: 'app-marcona-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head">
        <div class="grow">
          <h3>Mapa de superficie · Mina Marcona</h3>
          <div class="card-sub">Cartografía real y ubicación de dispositivos · WGS 84</div>
        </div>
        <span class="badge badge-outline">{{ markers().length }} en el mapa</span>
      </div>
      <div class="field mb-3">
        <label for="marcona-device">Localizar dispositivo</label>
        <select id="marcona-device" class="input" [value]="selectedId()" (change)="selectDevice($event)">
          <option value="">Seleccionar dispositivo…</option>
          @for (item of located(); track item.device.id) {
            <option [value]="item.device.id" [selected]="selectedId() === item.device.id">{{ item.device.id }} · {{ item.origin }}</option>
          }
        </select>
      </div>
      <svg class="surface-map" [attr.viewBox]="viewBox" role="group" aria-label="Mapa de superficie de Marcona con dispositivos">
        <image href="marcona-base.svg" [attr.width]="map.size.width" [attr.height]="map.size.height" aria-hidden="true" />
        @for (site of references; track site.name) {
          <g class="reference" [attr.transform]="'translate(' + site.point?.x + ' ' + site.point?.y + ')'">
            <rect x="-5" y="-5" width="10" height="10" rx="2" />
            <text x="9" y="-10">{{ site.name }}</text>
          </g>
        }
        @for (item of markers(); track item.device.id) {
          <g class="device-marker" [class.simulated]="item.origin === 'Simulada'"
            [attr.transform]="'translate(' + item.point?.x + ' ' + item.point?.y + ')'"
            role="button" tabindex="0" [attr.aria-label]="item.device.id + ' · ' + item.origin"
            [attr.aria-pressed]="selectedId() === item.device.id"
            (click)="selectedId.set(item.device.id)" (keydown.enter)="selectedId.set(item.device.id)"
            (keydown.space)="$event.preventDefault(); selectedId.set(item.device.id)">
            <title>{{ item.device.id }} · {{ item.origin }}</title>
            <circle class="hit-area" r="13" />
            <circle class="pin" [attr.r]="selectedId() === item.device.id ? 9 : 6" />
          </g>
        }
      </svg>
      <div class="legend row wrap gap-3 mt-2 small">
        <span><i class="demo-key"></i> Simulada</span>
        <span><i class="reported-key"></i> Reportada por el equipo</span>
        <span><i class="reference-key"></i> Referencia pública</span>
      </div>
      @if (selected(); as item) {
        <div class="notice notice-info mt-3" aria-live="polite">
          <b>{{ item.device.id }} · {{ item.origin }}</b>
          <div class="small">
            <div>{{ item.device.zoneId ? 'Zona registrada: ' + item.device.zoneId : 'Sin zona operativa asignada' }}</div>
            @if (item.position) {
              {{ item.position.latitude.toFixed(6) }}, {{ item.position.longitude.toFixed(6) }} ·
              {{ !item.point ? 'Fuera de la cobertura de este mapa' : item.inside ? 'Dentro del contorno cartográfico OSM' : 'Fuera del contorno cartográfico OSM' }}
              @if (item.position.ts) { · Última posición {{ ago(item.position.ts) }} }
            } @else {
              Sin coordenadas válidas. La zona de registro no se convierte en un punto GPS.
            }
          </div>
        </div>
      }
      <p class="help mt-2">
        {{ missing() }} sin coordenadas válidas · {{ located().length - markers().length }} fuera de la vista.
        Los puntos virtuales son de demostración. La comparación cartográfica no mide precisión en campo.
      </p>
      <p class="help">
        <a [href]="osm" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> ·
        <a [href]="referencesUrl" target="_blank" rel="noopener noreferrer">Centroides publicados por Shougang (p. 7)</a>
      </p>
    </section>
  `,
  styles: `
    .surface-map { display: block; width: 100%; height: auto; border: 1px solid var(--color-neutral-300); border-radius: 12px; }
    .device-marker { cursor: pointer; }
    .hit-area { fill: transparent; }
    .pin { fill: #006caa; stroke: white; stroke-width: 2.5; }
    .simulated .pin { fill: #fff; stroke: #6438a2; }
    .device-marker:focus-visible .pin, .device-marker[aria-pressed='true'] .pin { stroke-width: 4; stroke: #231545; }
    .reference { pointer-events: none; }
    .reference rect { fill: #624927; stroke: white; stroke-width: 1.5; }
    .reference text { fill: #312418; font: 700 16px system-ui, sans-serif; paint-order: stroke; stroke: #fff; stroke-width: 4; stroke-linejoin: round; }
    .legend i { width: 11px; height: 11px; display: inline-block; vertical-align: -1px; border-radius: 50%; }
    .demo-key { border: 2px solid #6438a2; background: #fff; }
    .reported-key { background: #006caa; }
    .legend .reference-key { background: #624927; border-radius: 2px; }
  `,
})
export class MarconaMap {
  readonly store = inject(MineStore);
  readonly selectedId = model('');
  readonly map = MARCONA;
  readonly viewBox = `0 0 ${MARCONA.size.width} ${MARCONA.size.height}`;
  readonly references = MARCONA.references.map((site) => ({ ...site, point: projectMarcona(site) }));
  readonly osm = MARCONA_OSM;
  readonly referencesUrl = MARCONA_REFERENCES;
  readonly ago = timeAgo;
  readonly devices = computed(() => this.store.devices().map((device) => {
    const position = validPosition(device.position) ? device.position : null;
    const point = position ? projectMarcona(position) : null;
    return { device, position, point, origin: positionOrigin(device), inside: !!point && !!position && inMarconaOutline(position) };
  }));
  readonly located = computed(() => this.devices().filter((item) => !!item.position));
  readonly markers = computed(() => this.located().filter((item) => !!item.point));
  readonly missing = computed(() => this.devices().length - this.located().length);
  readonly selected = computed(() => this.devices().find((item) => item.device.id === this.selectedId()));

  selectDevice(event: Event): void {
    this.selectedId.set((event.target as HTMLSelectElement).value);
  }
}
