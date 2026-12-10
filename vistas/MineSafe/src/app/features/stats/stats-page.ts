import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MineStore } from '../../core/mine-store';
import { EnvironmentStats } from '../../core/backend.service';
import { MlService } from '../../core/ml.service';
import { AlertType } from '../../core/models';
import { Icon } from '../../shared/icon';

const TYPE_LABELS: Record<AlertType, string> = {
  gas: 'Gas',
  o2: 'Oxígeno',
  sos: 'SOS',
  offline: 'Sin conexión',
  battery: 'Batería',
  sensor: 'Sensor',
  immobile: 'Inmovilidad',
  restricted: 'Restringida',
  unknown: 'Desconocida',
  expo: 'Exposición',
};

@Component({
  selector: 'app-stats-page',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      .bars { display: flex; align-items: flex-end; gap: 5px; height: 170px; border-bottom: 1px solid var(--color-neutral-200); padding-top: 8px; }
      .bar-col { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; }
      .bar { width: 100%; max-width: 34px; border-radius: 5px 5px 0 0; background: var(--ms-primary); min-height: 2px; }
      .bar.critical { background: var(--color-accent); }
      .bar-label { font-size: 8.5px; color: var(--color-neutral-600); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
      .rank-num { width: 22px; height: 22px; border-radius: 50%; background: var(--color-neutral-200); display: grid; place-items: center; font-size: 10px; font-weight: 700; flex: none; }
    `,
  ],
  template: `
    <div class="page-head">
      <div class="page-head-main">
        <h1>Estadísticas</h1>
        <div class="page-desc">
          Indicadores del periodo, distribución de alertas y desempeño del modelo. Datos sintéticos de demostración.
        </div>
      </div>
      <div class="page-actions">
        <div class="seg">
          @for (days of periods; track days) {
            <button type="button" [class.on]="period() === days" (click)="period.set(days)">{{ days }} días</button>
          }
        </div>
        <button class="btn btn-secondary" type="button" (click)="exportCsv()">
          <app-icon name="download" [size]="15" /> Exportar resumen
        </button>
      </div>
    </div>

    <div class="grid grid-4 mb-4">
      <div class="kpi">
        <div class="kpi-label">Alertas del periodo</div>
        <div class="kpi-value">{{ periodAlerts().length }}</div>
        <div class="kpi-sub">{{ criticalAlerts() }} críticas · {{ resolvedRate() }} % resueltas</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Tiempo medio de reconocimiento</div>
        <div class="kpi-value">{{ mtta() }}</div>
        <div class="kpi-sub">desde la detección</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Tiempo medio de cierre</div>
        <div class="kpi-value">{{ mttr() }}</div>
        <div class="kpi-sub">desde la detección</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Trabajadores afectados</div>
        <div class="kpi-value">{{ affectedWorkers() }}</div>
        <div class="kpi-sub">con al menos una alerta</div>
      </div>
    </div>

    <div class="grid grid-2 mb-4">
      <section class="card">
        <div class="card-head">
          <div>
            <h3>Alertas por día</h3>
            <div class="card-sub">Total diario y proporción de críticas</div>
          </div>
          <span class="badge badge-outline">{{ period() }} días</span>
        </div>
        <div class="bars">
          @for (day of daily(); track day.key) {
            <div class="bar-col">
              <div class="bar" [class.critical]="day.critical > 0" [style.height]="barHeight(day.total) + '%'" [title]="day.label + ': ' + day.total + ' alertas (' + day.critical + ' críticas)'"></div>
              <span class="bar-label">{{ day.short }}</span>
            </div>
          }
        </div>
        <div class="chart-legend mt-2">
          <span><i style="background: var(--color-accent)"></i>Día con alertas críticas</span>
          <span><i style="background: var(--ms-primary)"></i>Día con alertas</span>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3>Distribución por tipo</h3>
            <div class="card-sub">Participación en el periodo</div>
          </div>
        </div>
        <div class="stack gap-3">
          @for (type of typeStats(); track type.key) {
            <div>
              <div class="row between small">
                <span>{{ type.label }}</span>
                <span><b>{{ type.count }}</b> <span class="muted tiny">· {{ type.percent }} %</span></span>
              </div>
              <div class="bar-track mt-1">
                <div class="bar-fill" [style.width]="type.percent + '%'" [style.background]="type.color"></div>
              </div>
            </div>
          } @empty {
            <div class="empty">Sin alertas en el periodo.</div>
          }
        </div>
      </section>
    </div>

    <div class="grid grid-2 mb-4">
      <section class="card">
        <div class="card-head">
          <div>
            <h3>Zonas con más alertas</h3>
            <div class="card-sub">Ranking del periodo · estado actual de la zona</div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>#</th><th>Zona</th><th>Alertas</th><th>Críticas</th><th>Riesgo actual</th></tr></thead>
            <tbody>
              @for (zone of zoneStats(); track zone.zoneId; let index = $index) {
                <tr>
                  <td><span class="rank-num">{{ index + 1 }}</span></td>
                  <td><b>{{ zone.zoneId }}</b><span class="tiny muted" style="display:block">{{ zone.name }}</span></td>
                  <td>{{ zone.total }}</td>
                  <td>{{ zone.critical }}</td>
                  <td><span class="badge" [class]="riskBadge(zone.risk)">{{ riskLabel(zone.risk) }}</span></td>
                </tr>
              } @empty {
                <tr><td colspan="5"><div class="empty">Sin datos para el periodo.</div></td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3>Trabajadores con más alertas</h3>
            <div class="card-sub">Seguimiento de exposición y eventos</div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>#</th><th>Trabajador</th><th>Alertas</th><th>Críticas</th><th>Riesgo actual</th></tr></thead>
            <tbody>
              @for (worker of workerStats(); track worker.workerId; let index = $index) {
                <tr>
                  <td><span class="rank-num">{{ index + 1 }}</span></td>
                  <td><b>{{ worker.name }}</b><span class="tiny muted" style="display:block">{{ worker.workerId }}</span></td>
                  <td>{{ worker.total }}</td>
                  <td>{{ worker.critical }}</td>
                  <td><span class="badge" [class]="riskBadge(worker.risk)">{{ riskLabel(worker.risk) }}</span></td>
                </tr>
              } @empty {
                <tr><td colspan="5"><div class="empty">Sin datos para el periodo.</div></td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <div class="grid grid-2">
      <section class="card">
        <div class="card-head">
          <div>
            <h3>Calidad ambiental por zona</h3>
            <div class="card-sub">Promedios y máximos de las lecturas del periodo</div>
          </div>
        </div>
        <div class="table-wrap scroll-area">
          <table class="table">
            <thead><tr><th>Zona</th><th>Muestras</th><th>O₂ prom.</th><th>CO prom.</th><th>CO máx.</th><th>H₂S máx.</th></tr></thead>
            <tbody>
              @for (row of environmentRows(); track row.zoneId) {
                <tr>
                  <td>{{ row.zoneId }}</td>
                  <td>{{ row.samples }}</td>
                  <td>{{ row.o2 }}</td>
                  <td>{{ row.co }}</td>
                  <td>{{ row.coMax }}</td>
                  <td>{{ row.h2sMax }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3>Desempeño del modelo</h3>
            <div class="card-sub">Experimento GPR + K-means sobre datos sintéticos</div>
          </div>
          <span class="badge badge-warn">{{ ml.insights().synthetic ? 'Sintético' : 'Verificado' }}</span>
        </div>
        @for (model of ml.modelSummary(); track model.gas) {
          <div class="metric-tile mb-2">
            <div class="row between">
              <b>{{ model.label }}</b>
              <span class="tiny muted">MAE {{ model.mae.toFixed(2) }} {{ model.unit }}</span>
            </div>
            <div class="grid grid-2 mt-2">
              <div>
                <div class="tiny muted">Cobertura del intervalo 95 %</div>
                <div class="bar-track mt-1"><div class="bar-fill" [style.width]="model.coverage * 100 + '%'" style="background: var(--ms-primary)"></div></div>
                <div class="tiny muted mt-1">{{ (model.coverage * 100).toFixed(1) }} %</div>
              </div>
              <div>
                <div class="tiny muted">Cobertura segura (cruza en 15 min)</div>
                <div class="bar-track mt-1"><div class="bar-fill" [style.width]="model.safeCoverage * 100 + '%'" style="background: var(--color-warn)"></div></div>
                <div class="tiny muted mt-1">{{ (model.safeCoverage * 100).toFixed(1) }} %</div>
              </div>
            </div>
          </div>
        }
        <div class="notice notice-warn mt-2">
          La cobertura segura de O₂ es 0 % en el experimento publicado. El modelo no debe usarse como única barrera;
          las reglas del borde y la supervisión humana siguen siendo obligatorias.
        </div>
        <div class="help mt-2">Limitaciones declaradas: {{ ml.insights().limitations.join(' ') }}</div>
      </section>
    </div>
  `,
})
export class StatsPage {
  readonly store = inject(MineStore);
  readonly ml = inject(MlService);

  readonly periods = [7, 30, 90] as const;
  readonly period = signal<7 | 30 | 90>(30);
  readonly remoteEnvironment = signal<EnvironmentStats[]>([]);
  private statisticsRequest = 0;

  constructor() {
    effect(() => {
      const days = this.period();
      const external = this.store.external();
      if (external && this.store.backend.status() === 'online') {
        untracked(() => {
          const request = ++this.statisticsRequest;
          void this.store.backend.statistics(days).then((rows) => {
            if (request === this.statisticsRequest) this.remoteEnvironment.set(rows);
          }).catch((error: Error) => this.store.toast(error.message, 1));
        });
      }
    });
  }

  readonly periodAlerts = computed(() => {
    const now = Date.now();
    return this.store.alerts().filter((alert) => alert.ts >= now - this.period() * 86_400_000);
  });
  readonly criticalAlerts = computed(() => this.periodAlerts().filter((alert) => alert.priority === 2).length);
  readonly resolvedRate = computed(() => {
    if (!this.periodAlerts().length) return 0;
    return Math.round((this.periodAlerts().filter((alert) => alert.status === 'Resuelta').length / this.periodAlerts().length) * 100);
  });
  readonly affectedWorkers = computed(
    () => new Set(this.periodAlerts().filter((alert) => alert.workerId).map((alert) => alert.workerId)).size,
  );

  readonly mtta = computed(() => {
    const acked = this.periodAlerts().filter((alert) => alert.ackAt);
    if (!acked.length) return '—';
    const minutes = acked.reduce((sum, alert) => sum + ((alert.ackAt ?? alert.ts) - alert.ts) / 60_000, 0) / acked.length;
    return `${Math.round(minutes)} min`;
  });

  readonly mttr = computed(() => {
    const closed = this.periodAlerts().filter((alert) => alert.resolvedAt);
    if (!closed.length) return '—';
    const minutes = closed.reduce((sum, alert) => sum + ((alert.resolvedAt ?? alert.ts) - alert.ts) / 60_000, 0) / closed.length;
    return `${Math.round(minutes)} min`;
  });

  readonly daily = computed(() => {
    const days = this.period();
    const now = new Date();
    const buckets: Array<{ key: string; label: string; short: string; total: number; critical: number }> = [];
    for (let index = days - 1; index >= 0; index--) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - index);
      const key = date.toISOString().slice(0, 10);
      buckets.push({
        key,
        label: date.toLocaleDateString('es-PE', { day: '2-digit', month: 'short' }),
        short: date.toLocaleDateString('es-PE', { day: '2-digit' }),
        total: 0,
        critical: 0,
      });
    }
    const index = new Map(buckets.map((bucket) => [bucket.key, bucket]));
    for (const alert of this.periodAlerts()) {
      const key = new Date(alert.ts).toISOString().slice(0, 10);
      const bucket = index.get(key);
      if (!bucket) continue;
      bucket.total++;
      if (alert.priority === 2) bucket.critical++;
    }
    return buckets;
  });

  readonly maxDaily = computed(() => Math.max(1, ...this.daily().map((day) => day.total)));

  readonly typeStats = computed(() => {
    const map = new Map<AlertType, number>();
    for (const alert of this.periodAlerts()) {
      map.set(alert.type, (map.get(alert.type) ?? 0) + 1);
    }
    const total = Math.max(1, this.periodAlerts().length);
    const colors = ['var(--color-accent)', 'var(--color-warn)', 'var(--ms-primary)', 'var(--color-ok)', 'oklch(0.55 0.15 305)', 'oklch(0.6 0.14 150)'];
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([key, count], index) => ({
        key,
        label: TYPE_LABELS[key],
        count,
        percent: Math.round((count / total) * 100),
        color: colors[index % colors.length],
      }));
  });

  readonly zoneStats = computed(() => {
    const map = new Map<string, { zoneId: string; name: string; total: number; critical: number }>();
    for (const alert of this.periodAlerts()) {
      if (!alert.zoneId) continue;
      const zone = this.store.zone(alert.zoneId);
      const entry = map.get(alert.zoneId) ?? { zoneId: alert.zoneId, name: zone?.name ?? '', total: 0, critical: 0 };
      entry.total++;
      if (alert.priority === 2) entry.critical++;
      map.set(alert.zoneId, entry);
    }
    return [...map.values()]
      .sort((a, b) => b.total - a.total)
      .slice(0, 8)
      .map((entry) => {
        const zone = this.store.zone(entry.zoneId);
        return { ...entry, risk: zone ? this.store.zoneRisk(zone) : 0 };
      });
  });

  readonly workerStats = computed(() => {
    const map = new Map<string, { workerId: string; name: string; total: number; critical: number }>();
    for (const alert of this.periodAlerts()) {
      if (!alert.workerId) continue;
      const worker = this.store.worker(alert.workerId);
      const entry = map.get(alert.workerId) ?? {
        workerId: alert.workerId,
        name: worker?.name ?? alert.workerId,
        total: 0,
        critical: 0,
      };
      entry.total++;
      if (alert.priority === 2) entry.critical++;
      map.set(alert.workerId, entry);
    }
    return [...map.values()]
      .sort((a, b) => b.total - a.total)
      .slice(0, 8)
      .map((entry) => {
        const worker = this.store.worker(entry.workerId);
        return { ...entry, risk: worker ? this.store.workerRisk(worker) : 0 };
      });
  });

  readonly environmentRows = computed(() => {
    if (this.store.external()) return this.store.zones().map((zone) => {
      const item = this.remoteEnvironment().find((row) => row.zoneId === zone.id);
      return { zoneId: zone.id, samples: item?.samples ?? 0, o2: this.store.formatNumber(item?.o2, 1),
        co: this.store.formatNumber(item?.co, 1), coMax: this.store.formatNumber(item?.coMax, 1),
        h2sMax: this.store.formatNumber(item?.h2sMax, 1) };
    });
    const now = Date.now();
    const rows = this.store.readingsInRange(now - this.period() * 86_400_000, now);
    return this.store.zones().map((zone) => {
      const samples = rows.filter((row) => row.zoneId === zone.id);
      const values = (key: 'o2' | 'co' | 'h2s') => samples.map((row) => row[key]).filter((value): value is number => value !== null);
      const avg = (key: 'o2' | 'co' | 'h2s') => {
        const numbers = values(key);
        return numbers.length ? (numbers.reduce((sum, value) => sum + value, 0) / numbers.length).toFixed(1) : '—';
      };
      const max = (key: 'o2' | 'co' | 'h2s') => values(key).length ? Math.max(...values(key)).toFixed(1) : '—';
      return {
        zoneId: zone.id,
        samples: samples.length,
        o2: avg('o2'),
        co: avg('co'),
        coMax: max('co'),
        h2sMax: max('h2s'),
      };
    });
  });

  barHeight(value: number): number {
    return Math.max(2, Math.round((value / this.maxDaily()) * 100));
  }

  riskBadge(level: number): string {
    return level === 2 ? 'badge-critical' : level === 1 ? 'badge-warn' : level === -1 ? 'badge-off' : 'badge-ok';
  }

  riskLabel(level: number): string {
    return level === -1 ? 'Sin conexión' : level === 0 ? 'Normal' : level === 1 ? 'Precaución' : 'Crítico';
  }

  exportCsv(): void {
    const lines: string[][] = [
      ['Indicador', 'Valor'],
      ['Periodo (días)', String(this.period())],
      ['Alertas', String(this.periodAlerts().length)],
      ['Críticas', String(this.criticalAlerts())],
      ['Resueltas (%)', String(this.resolvedRate())],
      ['MTTA', this.mtta()],
      ['MTTR', this.mttr()],
      ['Trabajadores afectados', String(this.affectedWorkers())],
      [],
      ['Zona', 'Alertas', 'Críticas'],
      ...this.zoneStats().map((zone) => [zone.zoneId, String(zone.total), String(zone.critical)]),
      [],
      ['Trabajador', 'Alertas', 'Críticas'],
      ...this.workerStats().map((worker) => [`${worker.workerId} ${worker.name}`, String(worker.total), String(worker.critical)]),
    ];
    const csv = lines
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'minesafe-estadisticas.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }
}
