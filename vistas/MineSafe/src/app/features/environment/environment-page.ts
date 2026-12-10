import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MineStore } from '../../core/mine-store';
import { Device, GasKey, RiskLevel, Zone } from '../../core/models';
import { riskLabel, timeAgo } from '../../core/format';
import { Icon } from '../../shared/icon';
import { LineChart, ChartSeries, ChartThreshold } from '../../shared/line-chart';
import { Drawer } from '../../shared/drawer';

const LEVELS = [
  { id: 1, depth: 350 },
  { id: 2, depth: 450 },
  { id: 3, depth: 550 },
];

const GASES: Array<{ key: GasKey; label: string; unit: string }> = [
  { key: 'o2', label: 'Oxígeno', unit: '%' },
  { key: 'co', label: 'Monóxido de carbono', unit: 'ppm' },
  { key: 'h2s', label: 'Sulfuro de hidrógeno', unit: 'ppm' },
  { key: 'lel', label: 'Gas combustible', unit: '% LEL' },
  { key: 'co2', label: 'Dióxido de carbono', unit: 'ppm' },
  { key: 'no2', label: 'Dióxido de nitrógeno', unit: 'ppm' },
];

const COLORS = ['#3f5fbf', '#d47a2c', '#2f8f6a', '#b4455a', '#7b5ea7', '#3a7d8c'];

@Component({
  selector: 'app-environment-page',
  imports: [Icon, LineChart, Drawer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div class="page-head-main">
        <h1>Control ambiental</h1>
        <div class="page-desc">
           Gases y calidad del aire por zona. Las mediciones disponibles dependen de los sensores conectados.
        </div>
      </div>
      <div class="page-actions">
        <button class="btn btn-secondary" type="button" (click)="openAlerts()">
          <app-icon name="bell" [size]="15" /> Alertas ambientales
        </button>
      </div>
    </div>

    <div class="row wrap between gap-3 mb-4">
      <div class="seg">
        @for (level of levels; track level.id) {
          <button type="button" [class.on]="levelId() === level.id" (click)="setLevel(level.id)">
            <span class="dot" [style.background]="levelId() === level.id ? 'var(--ms-primary)' : 'var(--color-neutral-400)'"></span>
            Nivel −{{ level.depth }} m
          </button>
        }
      </div>
      <div class="row wrap gap-2">
        <select class="input" style="width: auto" [value]="gas()" (change)="setGas(value($event))">
          @for (item of gases; track item.key) {
            <option [value]="item.key" [selected]="gas() === item.key">{{ item.label }} ({{ item.unit }})</option>
          }
        </select>
        <button class="btn btn-secondary" type="button" (click)="exportCsv()">
          <app-icon name="download" [size]="15" /> Exportar lecturas
        </button>
      </div>
    </div>

    @if (evacuationLevels().includes(levelId())) {
      <div class="notice notice-danger mb-4">
        <b>Evacuación en curso en este nivel.</b> El personal se dirige a la salida. No autorice el reingreso hasta identificar la sustancia.
      </div>
    }

    <div class="grid grid-4 mb-4">
      <div class="kpi">
        <div class="kpi-label">Zonas monitoreadas</div>
        <div class="kpi-value">{{ levelZones().length }}</div>
        <div class="kpi-sub">{{ store.zones().length }} en toda la mina</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Zonas críticas</div>
        <div class="kpi-value" [style.color]="criticalCount() ? 'var(--color-accent)' : 'var(--color-ok)'">{{ criticalCount() }}</div>
        <div class="kpi-sub">{{ warningCount() }} en precaución</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">{{ gasLabel(gas()) }} promedio</div>
        <div class="kpi-value">{{ averageValue() }}</div>
        <div class="kpi-sub">{{ gasUnit(gas()) }} · nivel −{{ depth(levelId()) }} m</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Trabajadores en el nivel</div>
        <div class="kpi-value">{{ levelWorkers() }}</div>
        <div class="kpi-sub">{{ zonesWithWorkers() }} zonas ocupadas</div>
      </div>
    </div>

    <section class="card mb-4">
      <div class="card-head">
        <div>
          <h3>Comparativa de {{ gasLabel(gas()) }} por zona</h3>
          <div class="card-sub">Últimas {{ chartPoints() }} muestras · umbral de advertencia y crítico</div>
        </div>
        <span class="badge badge-outline">{{ gasUnit(gas()) }}</span>
      </div>
      <app-line-chart [series]="comparisonSeries()" [thresholds]="comparisonThresholds()" [height]="190" [legend]="true" [ariaLabel]="'Comparativa de ' + gasLabel(gas())" />
    </section>

    <div class="grid grid-2">
      @for (zone of levelZones(); track zone.id) {
        <section class="card pointer" (click)="selectZone(zone.id)">
          <div class="card-head">
            <div>
              <h3>{{ zone.id }} · {{ zone.name }}</h3>
            <div class="card-sub">{{ zoneWorkers(zone.id) }} trabajadores · ventilación {{ store.formatNumber(zone.vent, 2) }} m³/s</div>
            </div>
            <span class="badge" [class]="riskBadge(store.zoneRisk(zone))">{{ riskLabel(store.zoneRisk(zone)) }}</span>
          </div>
          <div class="grid grid-3">
            @for (gasItem of gases.slice(0, 6); track gasItem.key) {
              <div>
                <div class="tiny muted">{{ gasItem.label }}</div>
                <div class="row between gap-1">
                  <b class="mono">{{ store.gasValue(gasItem.key, zone.reading[gasItem.key]) }}</b>
                  <span class="state-dot" [class]="dot(store.gasLevel(gasItem.key, zone.reading[gasItem.key]))"></span>
                </div>
                <div class="bar-track mt-1">
                  <div class="bar-fill" [style.width]="barWidth(gasItem.key, zone.reading[gasItem.key]) + '%'" [style.background]="gasColor(store.gasLevel(gasItem.key, zone.reading[gasItem.key]))"></div>
                </div>
              </div>
            }
          </div>
          <div class="row wrap between mt-3 small muted">
            <span>{{ store.external() ? 'Fuente: ' + (zone.source ?? 'sin datos') : 'Lecturas del simulador local' }}</span>
            <span>Temp. {{ store.formatNumber(zone.reading.temp, 1) }} °C · Hum. {{ store.formatNumber(zone.reading.hum) }} %</span>
          </div>
          @if (store.external()) {
            <div class="small mt-2">
              Sensor fijo · PM₂.₅ {{ airValue(zone.id, 'pm25') }} · Ruido {{ airValue(zone.id, 'noise') }}
            </div>
          }
        </section>
      }
    </div>

    <app-drawer [open]="!!selected()" [title]="(selected()?.id ?? '') + ' · ' + (selected()?.name ?? '')" subtitle="Detalle ambiental y telemetría de la zona" (closed)="selectedId.set(null)">
      @if (selected(); as zone) {
        <div class="row wrap gap-2 mb-4">
          <span class="badge" [class]="riskBadge(store.zoneRisk(zone))">{{ riskLabel(store.zoneRisk(zone)) }}</span>
          <span class="badge badge-outline">Nivel −{{ zone.depth }} m</span>
          <span class="badge" [class]="zone.restricted ? 'badge-warn' : 'badge-info'">{{ zone.restricted ? 'Zona restringida' : 'Zona general' }}</span>
        </div>

        <div class="grid grid-2">
          @for (gasItem of gases; track gasItem.key) {
            <div class="metric-tile">
              <div class="row between">
                <span class="tiny muted">{{ gasItem.label }}</span>
                <span class="state-dot" [class]="dot(store.gasLevel(gasItem.key, zone.reading[gasItem.key]))"></span>
              </div>
              <div class="strong mt-1">{{ store.gasValue(gasItem.key, zone.reading[gasItem.key]) }}</div>
              <div class="tiny muted">Advertencia {{ store.gasMeta(gasItem.key).warning }} · crítico {{ store.gasMeta(gasItem.key).critical }} {{ gasItem.unit }}</div>
            </div>
          }
        </div>

        <div class="row between mt-5 mb-2">
          <h4>Tendencia histórica</h4>
          <select class="input" style="width: auto" [value]="detailGas()" (change)="setDetailGas($event)">
            @for (gasItem of gases; track gasItem.key) {
              <option [value]="gasItem.key" [selected]="detailGas() === gasItem.key">{{ gasItem.label }}</option>
            }
          </select>
        </div>
        <app-line-chart [series]="detailSeries()" [thresholds]="detailThresholds()" [height]="170" [ariaLabel]="'Tendencia de ' + gasLabel(detailGas())" />
        <div class="tiny muted mt-2">{{ store.external() ? 'Muestras recibidas por MQTT. La zona corresponde al registro del dispositivo.' : 'Muestras del simulador local.' }}</div>

        <h4 class="mt-5 mb-2">Trabajadores en la zona</h4>
        @for (worker of zoneWorkerList(zone.id); track worker.id) {
          <div class="row between" style="padding: 6px 0; border-bottom: 1px solid var(--color-neutral-100)">
            <span>{{ worker.name }}</span>
            <span class="badge" [class]="riskBadge(store.workerRisk(worker))">{{ riskLabel(store.workerRisk(worker)) }}</span>
          </div>
        } @empty {
          <div class="empty">Sin personal asignado en este momento.</div>
        }

        <h4 class="mt-5 mb-2">Últimas muestras</h4>
        <div class="table-wrap scroll-area-sm">
          <table class="table">
            <thead><tr><th>Hora</th><th>O₂</th><th>CO</th><th>H₂S</th><th>CH₄</th></tr></thead>
            <tbody>
              @for (row of recentRows(zone.id); track row.ts) {
                <tr>
                  <td>{{ time(row.ts) }}</td>
                  <td>{{ store.formatNumber(row.o2, 2) }}</td>
                  <td>{{ store.formatNumber(row.co, 1) }}</td>
                  <td>{{ store.formatNumber(row.h2s, 2) }}</td>
                  <td>{{ store.formatNumber(row.lel, 1) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <div class="row gap-2 mt-4">
          <button class="btn btn-primary btn-sm" type="button" (click)="openZoneAlerts(zone.id)">Ver alertas de la zona</button>
          <button class="btn btn-secondary btn-sm" type="button" (click)="openZoneHistory(zone.id)">Historial y captura</button>
          <button class="btn btn-secondary btn-sm" type="button" (click)="openZoneReports(zone.id)">Reportes de IA</button>
          <button class="btn btn-secondary btn-sm" type="button" (click)="selectedId.set(null)">Cerrar</button>
        </div>
      }
    </app-drawer>
  `,
})
export class EnvironmentPage {
  private readonly requestedZone = signal<string | null>(null);
  private readonly requestedLevel = computed(() => this.store.zone(this.requestedZone())?.level ?? null);
  readonly airSensors = computed(() => {
    const sensors = new Map<string, Device>();
    for (const device of this.store.onlineDevices()) {
      if (device.kind !== 'fixed' || !device.zoneId) continue;
      const previous = sensors.get(device.zoneId);
      if (!previous || (device.lastAcquired ?? device.lastSeen) > (previous.lastAcquired ?? previous.lastSeen)) {
        sensors.set(device.zoneId, device);
      }
    }
    return sensors;
  });

  airValue(zone: string, key: 'pm25' | 'noise'): string {
    const measurement = this.airSensors().get(zone)?.measurements?.[key];
    return measurement?.quality === 'valid' && measurement.value !== null
      ? `${this.store.formatNumber(measurement.value, 1)} ${measurement.unit}` : '—';
  }
  readonly store = inject(MineStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly levels = LEVELS;
  readonly gases = GASES;
  readonly levelId = signal(2);
  readonly gas = signal<GasKey>('co');
  readonly detailGas = signal<GasKey>('co');
  readonly selectedId = signal<string | null>(null);

  readonly levelZones = computed(() => this.store.zones().filter((zone) => zone.level === this.levelId()));
  readonly selected = computed(() => this.store.zone(this.selectedId()));
  readonly evacuationLevels = computed(() => Object.keys(this.store.sim().evacuation).map(Number));
  readonly criticalCount = computed(() => this.levelZones().filter((zone) => this.store.zoneRisk(zone) === 2).length);
  readonly warningCount = computed(() => this.levelZones().filter((zone) => this.store.zoneRisk(zone) === 1).length);
  readonly levelWorkers = computed(() => this.store.workers().filter((worker) => worker.level === this.levelId() && worker.status === 'Activo').length);
  readonly zonesWithWorkers = computed(() => this.levelZones().filter((zone) => this.store.zoneWorkers(zone.id).length).length);
  readonly chartPoints = computed(() => Math.min(20, this.store.readings().filter((row) => row.zoneId === this.levelZones()[0]?.id).length));

  readonly averageValue = computed(() => {
    const key = this.gas();
    const values = this.levelZones().filter((zone) => zone.monitored).map((zone) => zone.reading[key]).filter((value): value is number => value !== null);
    if (!values.length) return '—';
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    return average.toFixed(key === 'co2' ? 0 : key === 'o2' ? 2 : 1);
  });

  readonly comparisonSeries = computed<ChartSeries[]>(() => {
    const key = this.gas();
    return this.levelZones().map((zone, index) => ({
      label: zone.id,
      color: COLORS[index % COLORS.length],
      values: this.store
        .readings()
        .filter((row) => row.zoneId === zone.id)
        .slice(-20)
        .map((row) => row[key]),
    }));
  });

  readonly comparisonThresholds = computed<ChartThreshold[]>(() => {
    const meta = this.store.gasMeta(this.gas());
    if (this.gas() === 'o2') {
      return [
        { value: meta.warning, color: 'var(--color-warn)', label: 'Advertencia' },
        { value: meta.critical, color: 'var(--color-accent)', label: 'Crítico' },
      ];
    }
    return [
      { value: meta.warning, color: 'var(--color-warn)', label: 'Advertencia' },
      { value: meta.critical, color: 'var(--color-accent)', label: 'Crítico' },
    ];
  });

  readonly detailSeries = computed<ChartSeries[]>(() => {
    const zone = this.selected();
    if (!zone) return [];
    return [
      {
        label: this.gasLabel(this.detailGas()),
        color: this.gasColor(this.store.gasLevel(this.detailGas(), zone.reading[this.detailGas()])),
        values: this.store
          .readings()
          .filter((row) => row.zoneId === zone.id)
          .slice(-40)
          .map((row) => row[this.detailGas()]),
        fill: true,
      },
    ];
  });

  readonly detailThresholds = computed<ChartThreshold[]>(() => {
    const meta = this.store.gasMeta(this.detailGas());
    return [
      { value: meta.warning, color: 'var(--color-warn)', label: 'Advertencia' },
      { value: meta.critical, color: 'var(--color-accent)', label: 'Crítico' },
    ];
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.requestedZone.set(params.get('zone'));
    });
    effect(() => {
      const zone = this.requestedZone();
      const level = this.requestedLevel();
      if (!zone || level === null) return;
      this.levelId.set(level);
      this.selectedId.set(zone);
    });
  }

  setLevel(level: number): void {
    this.levelId.set(level);
    this.selectedId.set(null);
  }

  setGas(value: string): void {
    this.gas.set(value as GasKey);
  }

  setDetailGas(event: Event): void {
    this.detailGas.set((event.target as HTMLSelectElement).value as GasKey);
  }

  value(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  selectZone(id: string): void {
    const zone = this.store.zone(id);
    if (zone) this.levelId.set(zone.level);
    this.selectedId.set(id);
  }

  openZoneAlerts(zoneId: string): void {
    void this.router.navigate(['/alertas'], { queryParams: { zone: zoneId } });
  }

  openZoneHistory(zone: string): void {
    void this.router.navigate(['/historial'], { queryParams: { zone } });
  }

  openZoneReports(zone: string): void {
    void this.router.navigate(['/reportes-ia'], { queryParams: { zone } });
  }

  openAlerts(): void {
    void this.router.navigate(['/alertas']);
  }

  zoneWorkers(zoneId: string): number {
    return this.store.zoneWorkers(zoneId).length;
  }

  zoneWorkerList(zoneId: string) {
    return this.store.zoneWorkers(zoneId);
  }

  recentRows(zoneId: string) {
    return this.store
      .readings()
      .filter((row) => row.zoneId === zoneId)
      .slice(-8)
      .reverse();
  }

  riskLabel(level: RiskLevel): string {
    return riskLabel(level);
  }

  riskBadge(level: RiskLevel): string {
    return level === 2 ? 'badge-critical' : level === 1 ? 'badge-warn' : level === -1 ? 'badge-off' : 'badge-ok';
  }

  dot(level: RiskLevel): string {
    return level === 2 ? 'dot-critical' : level === 1 ? 'dot-warn' : level === -1 ? 'dot-muted' : 'dot-ok';
  }

  gasColor(level: RiskLevel): string {
    return level === 2 ? 'var(--color-accent)' : level === 1 ? 'var(--color-warn)' : level === -1 ? 'var(--color-neutral-500)' : 'var(--color-ok)';
  }

  gasLabel(key: GasKey): string {
    return this.gases.find((item) => item.key === key)?.label ?? key;
  }

  gasUnit(key: GasKey): string {
    return this.gases.find((item) => item.key === key)?.unit ?? '';
  }

  barWidth(key: GasKey, value: number | null): number {
    if (value === null) return 0;
    const meta = this.store.gasMeta(key);
    if (key === 'o2') return Math.max(2, Math.min(100, ((22 - value) / 7) * 100));
    return Math.max(2, Math.min(100, (value / (meta.critical * 1.25 || 1)) * 100));
  }

  depth(level: number): number {
    return level === 1 ? 350 : level === 2 ? 450 : 550;
  }

  time(ts: number): string {
    return new Date(ts).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  exportCsv(): void {
    const key = this.gas();
    const rows = this.store
      .readings()
      .filter((row) => this.levelZones().some((zone) => zone.id === row.zoneId))
      .slice(-500)
      .map((row) => [new Date(row.ts).toISOString(), row.zoneId, row[key]]);
    const csv = [['fecha_hora', 'zona', 'valor'], ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `minesafe-ambiente-${key}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  protected readonly timeAgo = timeAgo;
}
