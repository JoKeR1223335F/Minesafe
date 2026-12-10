import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MineStore } from '../../core/mine-store';
import { HistoryResponse } from '../../core/backend.service';
import { GasKey, MineEvent, StoredReading } from '../../core/models';
import { formatDate, formatTime } from '../../core/format';
import { Icon } from '../../shared/icon';
import { LineChart, ChartSeries, ChartThreshold } from '../../shared/line-chart';
import { latestReadings, snapshotDocument, ZoneSnapshot } from './zone-snapshot';

const GASES: Array<{ key: GasKey; label: string; unit: string }> = [
  { key: 'o2', label: 'Oxígeno (O₂)', unit: '%' },
  { key: 'co', label: 'Monóxido de carbono (CO)', unit: 'ppm' },
  { key: 'h2s', label: 'Sulfuro de hidrógeno (H₂S)', unit: 'ppm' },
  { key: 'lel', label: 'Gas combustible (LEL)', unit: '% LEL' },
  { key: 'co2', label: 'Dióxido de carbono (CO₂)', unit: 'ppm' },
  { key: 'no2', label: 'Dióxido de nitrógeno (NO₂)', unit: 'ppm' },
];

const EVENT_TYPES: Array<{ key: MineEvent['type']; label: string }> = [
  { key: 'alerta', label: 'Alerta' },
  { key: 'sos', label: 'SOS' },
  { key: 'conexion', label: 'Conexión' },
  { key: 'ubicacion', label: 'Ubicación' },
  { key: 'estado', label: 'Cambio de estado' },
  { key: 'supervisor', label: 'Acción supervisor' },
  { key: 'lectura', label: 'Lectura' },
];

@Component({
  selector: 'app-history-page',
  imports: [Icon, LineChart],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div class="page-head-main">
        <h1>Historial</h1>
        <div class="page-desc">
          Consulta de lecturas y eventos por periodo, zona y trabajador.
        </div>
      </div>
      <div class="page-actions">
        @if (store.external()) {
          <button class="btn btn-secondary" type="button" (click)="loadHistory()" [disabled]="loading()">Actualizar desde servidor</button>
        }
        <button class="btn btn-secondary" type="button" (click)="exportCsv()">
          <app-icon name="download" [size]="15" /> Exportar {{ tab() === 'readings' ? 'lecturas' : 'eventos' }}
        </button>
        <button class="btn btn-primary" type="button" (click)="capture()" [disabled]="capturing() || !validRange()">
          {{ capturing() ? 'Generando…' : 'Capturar estado' }}
        </button>
      </div>
    </div>
    @if (store.external()) {
      <div class="notice notice-info mb-4">
        {{ loading() ? 'Consultando historial…' : historyError() || 'Historial persistido del servidor' }}
        · {{ remoteHistory()?.totalReadings ?? 0 }} lecturas · {{ remoteHistory()?.totalEvents ?? 0 }} eventos en el periodo.
        @if (remoteHistory(); as result) {
          <div class="row gap-2 mt-2">
            <button class="btn btn-secondary btn-sm" type="button" (click)="pageOffset.set(Math.max(0, pageOffset() - 5000))" [disabled]="pageOffset() === 0 || loading()">Más recientes</button>
            <span class="small">Bloque {{ pageOffset() / 5000 + 1 }} · hasta 5000 registros exportables</span>
            <button class="btn btn-secondary btn-sm" type="button" (click)="pageOffset.set(pageOffset() + 5000)"
              [disabled]="loading() || pageOffset() + 5000 >= (tab() === 'readings' ? result.totalReadings : result.totalEvents)">Más antiguos</button>
          </div>
        }
      </div>
    }

    @if (workerFilter()) {
      <div class="notice notice-info row wrap gap-2 mb-4">
        <span class="grow">Historial de <b>{{ store.worker(workerFilter())?.name ?? workerFilter() }}</b> · {{ workerFilter() }}</span>
        <button class="btn btn-secondary btn-sm" type="button" (click)="clearWorkerFilter()">Quitar filtro de trabajador</button>
      </div>
    }

    <section class="card mb-4">
      <div class="row wrap gap-3">
        <div class="seg">
          <button type="button" [class.on]="tab() === 'readings'" (click)="setTab('readings')">Lecturas</button>
          <button type="button" [class.on]="tab() === 'events'" (click)="setTab('events')">Eventos</button>
        </div>
        <div class="seg">
          @for (option of periods; track option.key) {
            <button type="button" [class.on]="period() === option.key" (click)="setPeriod(option.key)">{{ option.label }}</button>
          }
        </div>
        @if (period() === 'custom') {
          <input class="input" type="datetime-local" style="width: auto" [value]="fromDate()" (change)="setDate('from', $event)" aria-label="Desde" />
          <input class="input" type="datetime-local" style="width: auto" [value]="toDate()" (change)="setDate('to', $event)" aria-label="Hasta" />
        }
        <div class="topbar-spacer"></div>
        <select class="input" style="width: auto" aria-label="Zona" [value]="zoneId()" (change)="zoneId.set(value($event)); pageOffset.set(0)">
            <option value="" [selected]="zoneId() === ''">Todas las zonas</option>
            @for (zone of store.zones(); track zone.id) {
              <option [value]="zone.id" [selected]="zoneId() === zone.id">{{ zone.id }} · {{ zone.name }}</option>
            }
        </select>
        @if (tab() === 'readings') {
          <select class="input" style="width: auto" [value]="gas()" (change)="setGas($event)">
            @for (gasItem of gases; track gasItem.key) {
              <option [value]="gasItem.key" [selected]="gas() === gasItem.key">{{ gasItem.label }}</option>
            }
          </select>
        } @else {
          <select class="input" style="width: auto" [value]="eventType()" (change)="eventType.set(value($event))">
            <option value="" [selected]="eventType() === ''">Todo tipo de evento</option>
            @for (type of eventTypes; track type.key) {
              <option [value]="type.key" [selected]="eventType() === type.key">{{ type.label }}</option>
            }
          </select>
          <input class="input" style="max-width: 220px" type="search" placeholder="Buscar en eventos…" [value]="search()" (input)="search.set(value($event))" />
        }
      </div>
      <div class="row between mt-3 small muted">
        <span>Rango: {{ rangeLabel() }}</span>
        <span>{{ tab() === 'readings' ? filteredReadings().length : filteredEvents().length }} registros</span>
      </div>
      @if (!validRange()) {
        <p class="small" role="alert">El inicio y fin deben ser válidos y estar en orden.</p>
      }
    </section>

    <section class="card mb-4">
      <h2>Captura del estado por rango</h2>
      <p class="small muted">Genera una copia fija con la última lectura de cada dispositivo del rango y sus eventos recientes.
        Puedes adjuntar una foto local; quedará incluida solo en el documento descargado.</p>
      <label class="field mt-2">
        Foto opcional (PNG, JPEG o WebP, hasta 5 MB)
        <input type="file" class="input" accept="image/png,image/jpeg,image/webp" (change)="attachPhoto($event)" />
      </label>
      @if (photo(); as attachment) {
        <p class="small">Adjunta: {{ attachment.name }}</p>
      }
      @if (captureError()) { <p class="notice notice-warn" role="alert">{{ captureError() }}</p> }
      @if (captured(); as snapshot) {
        <div class="notice notice-info mt-2" role="status">
          {{ snapshot.zone }} · {{ dateTime(snapshot.created) }} · {{ snapshot.totalReadings }} lecturas y {{ snapshot.totalEvents }} eventos.
          {{ snapshot.rows.length }} dispositivos incluidos en la captura.
        </div>
        <button class="btn btn-secondary btn-sm mt-2" type="button" (click)="downloadCapture(snapshot)">Descargar documento HTML</button>
      }
    </section>

    @if (tab() === 'readings') {
      <div class="grid grid-4 mb-4">
        <div class="kpi">
          <div class="kpi-label">Muestras en el rango</div>
          <div class="kpi-value">{{ filteredReadings().length }}</div>
          <div class="kpi-sub">{{ zoneId() || 'Todas las zonas' }}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">{{ gasLabel(gas()) }} promedio</div>
          <div class="kpi-value">{{ averageGas() }}</div>
          <div class="kpi-sub">{{ gasUnit(gas()) }}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Máximo del rango</div>
          <div class="kpi-value">{{ maxGas() }}</div>
          <div class="kpi-sub">{{ gasUnit(gas()) }}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Alertas de la zona</div>
          <div class="kpi-value">{{ zoneAlerts() }}</div>
          <div class="kpi-sub">en el rango seleccionado</div>
        </div>
      </div>

      <section class="card mb-4">
        <div class="card-head">
          <div>
            <h3>{{ gasLabel(gas()) }} · {{ zoneId() || 'Todas las zonas' }}</h3>
            <div class="card-sub">Serie del rango con umbrales de advertencia y crítico</div>
          </div>
          <span class="badge badge-outline">{{ gasUnit(gas()) }}</span>
        </div>
        <app-line-chart [series]="chartSeries()" [thresholds]="chartThresholds()" [height]="210" [ariaLabel]="'Histórico de ' + gasLabel(gas())" />
        <div class="help mt-2">{{ store.external() ? 'Datos consultados al servidor; el CSV contiene el bloque cargado.' : 'Lecturas de demostración guardadas en el navegador.' }}</div>
      </section>

      <section class="card">
        <div class="card-head">
          <h3>Tabla de lecturas</h3>
          <div class="topbar-spacer"></div>
          <span class="badge badge-outline">Últimas {{ visibleReadings().length }} de {{ filteredReadings().length }}</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Fecha y hora</th><th>Zona</th><th>O₂ %</th><th>CO ppm</th><th>H₂S ppm</th><th>LEL %</th><th>CO₂ ppm</th><th>NO₂ ppm</th><th>Temp. °C</th><th>Hum. %</th>
                @if (store.external()) { <th>PM₂.₅ µg/m³</th><th>Ruido dB</th><th>Ubicación reportada</th> }
              </tr>
            </thead>
            <tbody>
              @for (row of visibleReadings(); track $index) {
                <tr>
                  <td class="nowrap">{{ dateTime(row.ts) }}</td>
                  <td>{{ row.zoneId }}</td>
                  <td [class]="cellClass('o2', row.o2)">{{ store.formatNumber(row.o2, 2) }}</td>
                  <td [class]="cellClass('co', row.co)">{{ store.formatNumber(row.co, 1) }}</td>
                  <td [class]="cellClass('h2s', row.h2s)">{{ store.formatNumber(row.h2s, 2) }}</td>
                  <td [class]="cellClass('lel', row.lel)">{{ store.formatNumber(row.lel, 1) }}</td>
                  <td [class]="cellClass('co2', row.co2)">{{ store.formatNumber(row.co2) }}</td>
                  <td [class]="cellClass('no2', row.no2)">{{ store.formatNumber(row.no2, 2) }}</td>
                  <td>{{ store.formatNumber(row.temp, 1) }}</td>
                  <td>{{ store.formatNumber(row.hum) }}</td>
                  @if (store.external()) {
                    <td>{{ store.formatNumber(row.pm25, 1) }}</td>
                    <td>{{ store.formatNumber(row.noise, 1) }}</td>
                    <td class="nowrap">{{ row.position ? row.position.latitude + ', ' + row.position.longitude : '—' }}</td>
                  }
                </tr>
              } @empty {
                <tr><td [attr.colspan]="store.external() ? 13 : 10"><div class="empty">Sin lecturas para el rango y la zona seleccionados.</div></td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    } @else {
      <section class="card">
        <div class="card-head">
          <div>
            <h3>Eventos registrados</h3>
            <div class="card-sub">Telemetría, cambios de estado y acciones del supervisor</div>
          </div>
          <span class="badge badge-outline">{{ filteredEvents().length }} eventos</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr><th>Hora</th><th>Tipo</th><th>Evento</th><th>Trabajador</th><th>Dispositivo</th><th>Zona</th><th>Prioridad</th></tr>
            </thead>
            <tbody>
              @for (event of filteredEvents(); track event.id) {
                <tr>
                  <td class="nowrap">{{ dateTime(event.ts) }}</td>
                  <td><span class="badge" [class]="eventBadge(event.type)">{{ store.eventLabel(event) }}</span></td>
                  <td style="max-width: 460px">{{ event.text }}</td>
                  <td>{{ event.workerId ?? '—' }}</td>
                  <td>{{ event.deviceId ?? '—' }}</td>
                  <td>{{ event.zoneId ?? '—' }}</td>
                  <td>
                    @if (event.priority !== null) {
                      <span class="badge" [class]="event.priority === 2 ? 'badge-critical' : event.priority === 1 ? 'badge-warn' : 'badge-info'">
                        {{ event.priority === 2 ? 'Crítica' : event.priority === 1 ? 'Advertencia' : 'Informativa' }}
                      </span>
                    } @else { — }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7"><div class="empty">Sin eventos para los filtros seleccionados.</div></td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
  `,
})
export class HistoryPage {
  readonly Math = Math;
  readonly store = inject(MineStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly periods = [
    { key: 'day', label: '24 h' },
    { key: 'week', label: '7 días' },
    { key: 'month', label: '30 días' },
    { key: 'custom', label: 'Personalizado' },
  ] as const;
  readonly gases = GASES;
  readonly eventTypes = EVENT_TYPES;

  readonly tab = signal<'readings' | 'events'>('readings');
  readonly period = signal<'day' | 'week' | 'month' | 'custom'>('week');
  readonly fromDate = signal(this.dateInput(Date.now() - 7 * 86_400_000));
  readonly toDate = signal(this.dateInput(Date.now()));
  readonly zoneId = signal('');
  readonly gas = signal<GasKey>('co');
  readonly eventType = signal('');
  readonly search = signal('');
  readonly workerFilter = signal('');
  readonly remoteHistory = signal<HistoryResponse | null>(null);
  readonly loading = signal(false);
  readonly historyError = signal('');
  readonly pageOffset = signal(0);
  readonly photo = signal<ZoneSnapshot['photo']>(null);
  readonly captured = signal<ZoneSnapshot | null>(null);
  readonly capturing = signal(false);
  readonly captureError = signal('');
  private requestId = 0;

  readonly range = computed(() => {
    this.store.state().tick;
    const now = Date.now();
    if (this.period() === 'custom') {
      return {
        from: new Date(this.fromDate()).getTime(),
        to: new Date(this.toDate()).getTime() + 59_999,
      };
    }
    const days = this.period() === 'day' ? 1 : this.period() === 'month' ? 30 : 7;
    return { from: now - days * 86_400_000, to: now };
  });
  readonly validRange = computed(() => {
    const { from, to } = this.range();
    return Number.isFinite(from) && Number.isFinite(to) && from <= to;
  });

  readonly rangeLabel = computed(() => {
    const range = this.range();
    if (!this.validRange()) return 'sin rango válido';
    return `${formatDate(range.from)} ${formatTime(range.from)} — ${formatDate(range.to)} ${formatTime(range.to)}`;
  });

  readonly filteredReadings = computed(() => {
    if (!this.validRange()) return [];
    const range = this.range();
    return (this.store.external() ? this.remoteHistory()?.readings ?? [] : this.store.readingsInRange(range.from, range.to))
      .filter((row) => !this.zoneId() || row.zoneId === this.zoneId())
      .filter((row) => !this.store.external() || !this.workerFilter() || row.workerId === this.workerFilter())
      .sort((a, b) => b.ts - a.ts);
  });

  readonly visibleReadings = computed(() => this.filteredReadings().slice(0, 120));

  readonly filteredEvents = computed(() => {
    if (!this.validRange()) return [];
    const range = this.range();
    const query = this.search().trim().toLowerCase();
    return (this.store.external() ? this.remoteHistory()?.events ?? [] : this.store.events())
      .filter((event) => event.ts >= range.from && event.ts <= range.to)
      .filter((event) => !this.zoneId() || event.zoneId === this.zoneId())
      .filter((event) => !this.workerFilter() || event.workerId === this.workerFilter())
      .filter((event) => !this.eventType() || event.type === this.eventType())
      .filter((event) => {
        if (!query) return true;
        return [event.text, event.workerId ?? '', event.deviceId ?? '', event.zoneId ?? ''].join(' ').toLowerCase().includes(query);
      })
      .slice(0, 300);
  });

  readonly averageGas = computed(() => {
    const values = this.filteredReadings().map((row) => row[this.gas()]).filter((value): value is number => value !== null);
    if (!values.length) return '—';
    return (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(this.gas() === 'co2' ? 0 : 1);
  });

  readonly maxGas = computed(() => {
    const values = this.filteredReadings().map((row) => row[this.gas()]).filter((value): value is number => value !== null);
    if (!values.length) return '—';
    return Math.max(...values).toFixed(this.gas() === 'co2' ? 0 : 1);
  });

  readonly zoneAlerts = computed(() => {
    const range = this.range();
    return this.store
      .alertsInRange(range.from, range.to)
      .filter((alert) => (!this.zoneId() || alert.zoneId === this.zoneId()) &&
        (!this.workerFilter() || alert.workerId === this.workerFilter())).length;
  });

  readonly chartSeries = computed<ChartSeries[]>(() => {
    const rows = [...this.filteredReadings()].reverse();
    return [
      {
        label: this.gasLabel(this.gas()),
        color: 'var(--ms-primary)',
        values: rows.map((row) => row[this.gas()]),
        fill: true,
      },
    ];
  });

  readonly chartThresholds = computed<ChartThreshold[]>(() => {
    const meta = this.store.gasMeta(this.gas());
    return [
      { value: meta.warning, color: 'var(--color-warn)', label: 'Advertencia' },
      { value: meta.critical, color: 'var(--color-accent)', label: 'Crítico' },
    ];
  });

  constructor() {
    effect(() => {
      this.period(); this.fromDate(); this.toDate(); this.zoneId(); this.workerFilter();
      this.pageOffset();
      if (this.store.external() && this.store.backend.status() === 'online') untracked(() => void this.loadHistory());
    });
    inject(DestroyRef).onDestroy(() => { this.requestId++; });
    this.route.queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((params) => {
      this.workerFilter.set(params.get('worker') ?? '');
      this.zoneId.set(params.get('zone') ?? '');
      this.pageOffset.set(0);
      if (this.workerFilter()) {
        this.tab.set(params.get('tab') === 'readings' ? 'readings' : 'events');
      }
    });
  }

  async loadHistory(): Promise<void> {
    const request = ++this.requestId;
    this.remoteHistory.set(null);
    this.loading.set(false);
    if (!this.validRange()) return;
    this.loading.set(true);
    this.historyError.set('');
    try {
      const range = this.range();
      const result = await this.store.backend.history(range.from, range.to, this.zoneId(), this.workerFilter(), this.pageOffset());
      if (request === this.requestId) this.remoteHistory.set(result);
    } catch (error) {
      if (request === this.requestId) this.historyError.set(error instanceof Error ? error.message : 'Error de consulta.');
    } finally {
      if (request === this.requestId) this.loading.set(false);
    }
  }

  clearWorkerFilter(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { worker: null },
      queryParamsHandling: 'merge',
    });
  }

  private dateInput(ts: number): string {
    const local = new Date(ts);
    return new Date(ts - local.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }

  setPeriod(period: 'day' | 'week' | 'month' | 'custom'): void {
    this.pageOffset.set(0);
    this.period.set(period);
  }

  setTab(tab: 'readings' | 'events'): void {
    this.pageOffset.set(0);
    this.tab.set(tab);
  }

  setDate(bound: 'from' | 'to', event: Event): void {
    this.pageOffset.set(0);
    (bound === 'from' ? this.fromDate : this.toDate).set(this.value(event));
  }

  attachPhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.photo.set(null);
    this.captureError.set('');
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5_000_000) {
      this.captureError.set('Selecciona una foto PNG, JPEG o WebP de hasta 5 MB.');
      input.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (input.files?.[0] === file && typeof reader.result === 'string') {
        this.photo.set({ name: file.name, data: reader.result });
      }
    };
    reader.onerror = () => this.captureError.set('No se pudo leer la foto.');
    reader.readAsDataURL(file);
  }

  async capture(): Promise<void> {
    if (!this.validRange() || this.capturing()) return;
    const { from, to } = this.range();
    const zone = this.zoneId();
    const worker = this.workerFilter();
    const photo = this.photo();
    const external = this.store.external();
    const zoneLabel = zone ? `${zone} · ${this.store.zone(zone)?.name ?? 'Zona registrada'}` : 'Todas las zonas';
    this.capturing.set(true);
    this.captureError.set('');
    try {
      const result = external ? await this.store.backend.history(from, to, zone, worker) : null;
      const rows = result?.readings ?? this.store.readingsInRange(from, to)
        .filter(row => (!zone || row.zoneId === zone) && (!worker || row.workerId === worker));
      const events = result?.events ?? this.store.events().filter(event =>
        event.ts >= from && event.ts <= to && (!zone || event.zoneId === zone) && (!worker || event.workerId === worker));
      this.captured.set({
        zone: zoneLabel, worker, photo, from, to, created: Date.now(),
        origin: external ? 'Historial persistido' : 'Demostración en el navegador',
        totalReadings: result?.totalReadings ?? rows.length,
        sampledReadings: rows.length,
        totalEvents: result?.totalEvents ?? events.length,
        rows: latestReadings(rows), events: [...events].sort((a, b) => b.ts - a.ts).slice(0, 10),
      });
    } catch (error) {
      this.captureError.set(error instanceof Error ? error.message : 'No se pudo generar la captura.');
    } finally {
      this.capturing.set(false);
    }
  }

  downloadCapture(snapshot: ZoneSnapshot): void {
    const url = URL.createObjectURL(new Blob([snapshotDocument(snapshot)], { type: 'text/html;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `minesafe-captura-${new Date(snapshot.created).toISOString().replace(/[:.]/g, '-')}.html`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  setGas(event: Event): void {
    this.gas.set((event.target as HTMLSelectElement).value as GasKey);
  }

  gasLabel(key: GasKey): string {
    return GASES.find((item) => item.key === key)?.label ?? key;
  }

  gasUnit(key: GasKey): string {
    return GASES.find((item) => item.key === key)?.unit ?? '';
  }

  cellClass(key: GasKey, value: number | null): string {
    const level = this.store.gasLevel(key, value);
    return level === 2 ? 'badge-critical' : level === 1 ? 'badge-warn' : '';
  }

  eventBadge(type: MineEvent['type']): string {
    if (type === 'alerta' || type === 'sos') return 'badge-critical';
    if (type === 'supervisor') return 'badge-info';
    if (type === 'ubicacion') return 'badge-warn';
    return 'badge-ok';
  }

  dateTime(ts: number): string {
    return new Date(ts).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
  }

  formatDate = formatDate;

  exportCsv(): void {
    if (this.tab() === 'readings') {
      const headers = ['Fecha y hora', 'Zona', 'O2 %', 'CO ppm', 'H2S ppm', 'LEL %', 'CO2 ppm', 'NO2 ppm', 'Temperatura C', 'Humedad %',
        'PM2.5 µg/m³', 'Ruido dB', 'Latitud', 'Longitud', 'Trabajador', 'Origen'];
      const rows = this.filteredReadings().map((row) => [
        new Date(row.ts).toISOString(),
        row.zoneId,
        row.o2,
        row.co,
        row.h2s,
        row.lel,
        row.co2,
        row.no2,
        row.temp,
        row.hum,
        row.pm25 ?? null,
        row.noise ?? null,
        row.position?.latitude ?? null,
        row.position?.longitude ?? null,
        row.workerId ?? null,
        row.source ?? null,
      ]);
      this.download('minesafe-lecturas.csv', headers, rows);
      return;
    }
    const headers = ['Fecha y hora', 'Tipo', 'Evento', 'Trabajador', 'Dispositivo', 'Zona', 'Prioridad'];
    const rows = this.filteredEvents().map((event) => [
      new Date(event.ts).toISOString(),
      this.store.eventLabel(event),
      event.text,
      event.workerId ?? '',
      event.deviceId ?? '',
      event.zoneId ?? '',
      event.priority === null ? '' : String(event.priority),
    ]);
    this.download('minesafe-eventos.csv', headers, rows);
  }

  private download(name: string, headers: string[], rows: Array<Array<string | number | null>>): void {
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  }
}
