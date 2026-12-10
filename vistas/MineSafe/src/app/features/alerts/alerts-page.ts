import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MineStore } from '../../core/mine-store';
import { Alert, AlertPriority, AlertStatus, AlertType, GasKey } from '../../core/models';
import { formatTime, riskLabel, timeAgo } from '../../core/format';
import { Icon } from '../../shared/icon';
import { Drawer } from '../../shared/drawer';

const TYPE_LABELS: Record<AlertType, string> = {
  gas: 'Concentración de gas',
  o2: 'Oxígeno fuera de rango',
  sos: 'Señal SOS',
  offline: 'Dispositivo desconectado',
  battery: 'Batería baja',
  sensor: 'Fallo de sensor',
  immobile: 'Inmovilidad prolongada',
  restricted: 'Zona restringida',
  unknown: 'Sustancia no identificada',
  expo: 'Exposición acumulada',
};

const TYPE_ICONS: Partial<Record<AlertType, string>> = {
  sos: 'shield',
  unknown: 'warning',
  offline: 'wifi',
  battery: 'battery',
  sensor: 'cpu',
  restricted: 'pin',
  immobile: 'user',
};

@Component({
  selector: 'app-alerts-page',
  imports: [Icon, Drawer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div class="page-head-main">
        <h1>Alertas</h1>
        <div class="page-desc">
          Condiciones detectadas por las reglas del borde y avisos de la IA. Cada alerta conserva su bitácora de atención.
        </div>
      </div>
      <div class="page-actions">
        <button class="btn btn-secondary" type="button" (click)="exportCsv()">
          <app-icon name="download" [size]="15" /> Exportar
        </button>
        <button class="btn btn-primary" type="button" (click)="selectTab('open')">
          <app-icon name="bell" [size]="15" /> Abiertas ({{ store.openAlerts().length }})
        </button>
      </div>
    </div>

    <div class="grid grid-4 mb-4">
      <button class="kpi" type="button" (click)="selectTab('open')">
        <div class="kpi-label">Abiertas</div>
        <div class="kpi-value">{{ store.openAlerts().length }}</div>
        <div class="kpi-sub">{{ newCount() }} sin reconocer</div>
      </button>
      <button class="kpi" type="button" (click)="selectPriority(2)">
        <div class="kpi-label">Críticas abiertas</div>
        <div class="kpi-value" [style.color]="store.criticalAlerts().length ? 'var(--color-accent)' : 'var(--color-ok)'">{{ store.criticalAlerts().length }}</div>
        <div class="kpi-sub">requieren atención prioritaria</div>
      </button>
      <button class="kpi" type="button" (click)="selectTab('resolved')">
        <div class="kpi-label">Resueltas</div>
        <div class="kpi-value">{{ resolvedCount() }}</div>
          <div class="kpi-sub">historial de alertas cerradas</div>
      </button>
      <div class="kpi">
        <div class="kpi-label">Tiempo medio de cierre</div>
        <div class="kpi-value">{{ averageClose() }}</div>
        <div class="kpi-sub">desde la detección</div>
      </div>
    </div>

    <section class="card">
      <div class="card-head">
        <div class="seg">
          <button type="button" [class.on]="tab() === 'open'" (click)="selectTab('open')">Abiertas</button>
          <button type="button" [class.on]="tab() === 'all'" (click)="selectTab('all')">Todas</button>
          <button type="button" [class.on]="tab() === 'resolved'" (click)="selectTab('resolved')">Resueltas</button>
        </div>
        <div class="topbar-spacer"></div>
        <input class="input" style="max-width: 230px" type="search" placeholder="Buscar alerta, zona, trabajador…" [value]="search()" (input)="search.set(value($event))" />
        <select class="input" style="width: auto" [value]="priority()" (change)="priority.set(value($event))">
          <option value="" [selected]="priority() === ''">Toda prioridad</option>
          <option value="2" [selected]="priority() === '2'">Crítica</option>
          <option value="1" [selected]="priority() === '1'">Advertencia</option>
          <option value="0" [selected]="priority() === '0'">Informativa</option>
        </select>
        <select class="input" style="width: auto" [value]="type()" (change)="type.set(value($event))">
          <option value="" [selected]="type() === ''">Todo tipo</option>
          @for (label of typeEntries; track label[0]) {
            <option [value]="label[0]" [selected]="type() === label[0]">{{ label[1] }}</option>
          }
        </select>
      </div>

      @if (workerFilter() || zoneFilter()) {
        <div class="notice notice-info mb-3 row wrap gap-2">
          <span class="grow">
            Filtro activo:
            @if (workerFilter()) { trabajador <b>{{ workerFilter() }}</b> }
            @if (zoneFilter()) { zona <b>{{ zoneFilter() }}</b> }
          </span>
          <button class="btn btn-secondary btn-sm" type="button" (click)="clearContextFilter()">Quitar filtro</button>
        </div>
      }

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Alerta</th>
              <th>Tipo</th>
              <th>Ubicación</th>
              <th>Prioridad</th>
              <th>Estado</th>
              <th>Responsable</th>
              <th>Riesgo</th>
              <th class="text-right">Abrir</th>
            </tr>
          </thead>
          <tbody>
            @for (alert of filtered(); track alert.id) {
              <tr class="clickable" (click)="openAlert(alert.id)">
                <td>
                  <b class="mono">{{ alert.id }}</b>
                  <span class="tiny muted" style="display: block">{{ formatTime(alert.ts) }} · {{ ago(alert.ts) }}</span>
                </td>
                <td>
                  <div class="row gap-2">
                    <span class="state-dot" [class]="alert.priority === 2 ? 'dot-critical' : alert.priority === 1 ? 'dot-warn' : 'dot-primary'"></span>
                    <span>{{ typeLabel(alert.type) }}</span>
                  </div>
                  <span class="tiny muted" style="display: block; max-width: 330px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{ alert.description }}</span>
                </td>
                <td>
                  <b>{{ alert.zoneId }}</b>
                  <span class="tiny muted" style="display: block">{{ alert.workerId ?? 'Sensor fijo' }}</span>
                </td>
                <td><span class="badge" [class]="priorityClass(alert.priority)">{{ priorityLabel(alert.priority) }}</span></td>
                <td><span class="badge" [class]="statusClass(alert.status)">{{ alert.status }}</span></td>
                <td>{{ alert.owner || '—' }}</td>
                <td>
                  @if (alert.status === 'Resuelta') {
                    <span class="badge badge-ok">Cerrada</span>
                  } @else if (alert.riskCleared) {
                    <span class="badge badge-warn">Normalizada</span>
                  } @else {
                    <span class="badge badge-critical">Activa</span>
                  }
                </td>
                <td class="text-right">
                  <button class="btn btn-ghost btn-sm" type="button" (click)="openAlert(alert.id); $event.stopPropagation()">Gestionar</button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="8"><div class="empty">No hay alertas que coincidan con los filtros.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
      <div class="row between mt-3 small muted">
        <span>{{ filtered().length }} alertas mostradas</span>
        <span>El estado «Normalizada» indica que la condición volvió a rango, pero la alerta sigue pendiente de cierre.</span>
      </div>
    </section>

    <app-drawer [open]="!!selected()" [title]="(selected()?.id ?? '') + ' · ' + typeLabel(selected()?.type ?? 'gas')" [subtitle]="(selected()?.zoneId ?? '') + (selected()?.workerId ? ' · ' + selected()?.workerId : ' · sensor fijo')" (closed)="closeDrawer()">
      @if (selected(); as alert) {
        <div class="row wrap gap-2 mb-4">
          <span class="badge" [class]="priorityClass(alert.priority)">{{ priorityLabel(alert.priority) }}</span>
          <span class="badge" [class]="statusClass(alert.status)">{{ alert.status }}</span>
          @if (alert.status !== 'Resuelta') {
            <span class="badge" [class]="alert.riskCleared ? 'badge-warn' : 'badge-critical'">{{ alert.riskCleared ? 'Condición normalizada' : 'Condición activa' }}</span>
          }
        </div>

        @if (alert.priority === 2 && alert.status !== 'Resuelta') {
          <div class="notice notice-danger mb-3">
            <b>Alerta crítica.</b> Verifique la condición, aleje al personal y registre las acciones antes de resolver.
          </div>
        }

        <div class="notice mb-4">{{ alert.description }}</div>

        <h4 class="mb-2">Información de la alerta</h4>
        <div class="info-list">
          <div class="info-row"><span class="k">Hora exacta</span><span class="v">{{ dateTime(alert.ts) }}</span></div>
          <div class="info-row"><span class="k">Tipo</span><span class="v">{{ typeLabel(alert.type) }}</span></div>
          <div class="info-row"><span class="k">Zona</span><span class="v">{{ alert.zoneId }}</span></div>
          <div class="info-row"><span class="k">Trabajador</span><span class="v">{{ alert.workerId ?? '—' }}</span></div>
          <div class="info-row"><span class="k">Dispositivo</span><span class="v">{{ alert.deviceId ?? '—' }}</span></div>
          <div class="info-row"><span class="k">Reconocida</span><span class="v">{{ alert.ackAt ? dateTime(alert.ackAt) : 'Pendiente' }}</span></div>
          <div class="info-row"><span class="k">Resuelta</span><span class="v">{{ alert.resolvedAt ? dateTime(alert.resolvedAt) : 'Abierta' }}</span></div>
          <div class="info-row"><span class="k">Responsable</span><span class="v">{{ alert.owner || 'Sin asignar' }}</span></div>
          @if (alert.position; as position) {
            <div class="info-row"><span class="k">Ubicación reportada</span><span class="v">{{ position.latitude }}, {{ position.longitude }}</span></div>
          }
        </div>

        @if (alert.reading) {
          <h4 class="mt-5 mb-2">Lectura registrada</h4>
          <div class="grid grid-3">
            @for (gas of readingGases(alert); track gas.key) {
              <div class="metric-tile">
                <div class="tiny muted">{{ gas.label }}</div>
                <div class="strong">{{ store.gasValue(gas.key, readingValue(alert, gas.key)) }}</div>
                <div class="tiny muted">Umbral {{ store.gasMeta(gas.key).warning }} / {{ store.gasMeta(gas.key).critical }}</div>
              </div>
            }
          </div>
        }

        <h4 class="mt-5 mb-2">Bitácora de atención</h4>
        <div class="timeline">
          @for (action of alert.actions; track $index) {
            <div class="timeline-item">
              <span class="timeline-dot" [style.background]="action.by === 'Sistema' ? 'var(--color-warn)' : 'var(--ms-primary)'"></span>
              <span class="grow">
                <span>{{ action.text }}</span>
                <span class="tiny muted" style="display: block">{{ action.by }} · {{ dateTime(action.ts) }}</span>
              </span>
            </div>
          } @empty {
            <div class="empty">Sin acciones registradas. Reconozca o atienda la alerta para iniciar la bitácora.</div>
          }
        </div>

        @if (alert.status !== 'Resuelta') {
          <h4 class="mt-5 mb-2">Gestión</h4>
          @if (actionError()) { <div class="form-error mb-2">{{ actionError() }}</div> }
          <div class="field mb-3">
            <label for="alert-owner">Responsable</label>
            <input id="alert-owner" class="input" [value]="owner()" (input)="owner.set(value($event))" placeholder="Nombre del responsable" />
          </div>
          <div class="field mb-3">
            <label for="alert-note">Observación o acción realizada</label>
            <textarea id="alert-note" class="input" [value]="note()" (input)="note.set(value($event))" placeholder="Ej.: brigada verificó la zona y cerró la ventilación…"></textarea>
          </div>
          <div class="row wrap gap-2">
            <button class="btn btn-secondary btn-sm" type="button" [disabled]="alert.status !== 'Nueva' || !store.canWrite()" (click)="acknowledge(alert)">Reconocer</button>
            <button class="btn btn-secondary btn-sm" type="button" [disabled]="alert.status === 'En atención' || !store.canWrite()" (click)="attend(alert)">En atención</button>
            <button class="btn btn-secondary btn-sm" type="button" [disabled]="!store.canWrite()" (click)="saveNote(alert)">Agregar observación</button>
            <button class="btn btn-danger btn-sm" type="button" [disabled]="!store.canWrite()" (click)="resolve(alert)">Resolver y cerrar</button>
          </div>
          <div class="row gap-2 mt-3">
            <button class="btn btn-ghost btn-sm" type="button" (click)="setOwner(alert)">Guardar responsable</button>
            @if (alert.workerId) {
              <button class="btn btn-ghost btn-sm" type="button" (click)="openWorker(alert.workerId ?? '')">Ver trabajador</button>
            }
            @if (alert.zoneId) {
              <button class="btn btn-ghost btn-sm" type="button" (click)="openZone(alert.zoneId ?? '')">Ver zona</button>
            }
          </div>
        } @else {
          <div class="notice notice-info mt-4">Alerta cerrada. La bitácora se conserva para auditoría y análisis estadístico.</div>
          @if (store.external() && alert.priority === 2) {
            <button class="btn btn-secondary btn-sm mt-2" type="button" (click)="exportIncident(alert)">Descargar informe del incidente</button>
          }
        }
      }
    </app-drawer>
  `,
})
export class AlertsPage {
  readonly store = inject(MineStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly tab = signal<'open' | 'all' | 'resolved'>('open');
  readonly search = signal('');
  readonly priority = signal('');
  readonly type = signal('');
  readonly workerFilter = signal('');
  readonly zoneFilter = signal('');
  readonly selectedId = signal<string | null>(null);
  readonly note = signal('');
  readonly owner = signal('');
  readonly actionError = signal('');

  readonly typeEntries = Object.entries(TYPE_LABELS);

  async exportIncident(alert: Alert): Promise<void> {
    try {
      const incident = await this.store.backend.incident(alert.id);
      if (!incident) {
        this.store.toast('Esta alerta histórica no tiene un informe de incidente asociado.');
        return;
      }
      const url = URL.createObjectURL(new Blob([JSON.stringify(incident, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `incidente-${alert.id}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      this.store.toast(error instanceof Error ? error.message : 'Error de descarga.');
    }
  }

  readonly selected = computed(() => this.store.alert(this.selectedId()));
  readonly newCount = computed(() => this.store.openAlerts().filter((alert) => alert.status === 'Nueva').length);
  readonly resolvedCount = computed(() => this.store.alerts().filter((alert) => alert.status === 'Resuelta').length);
  readonly averageClose = computed(() => {
    const closed = this.store.alerts().filter((alert) => alert.resolvedAt);
    if (!closed.length) return '—';
    const minutes = closed.reduce((sum, alert) => sum + ((alert.resolvedAt ?? alert.ts) - alert.ts) / 60_000, 0) / closed.length;
    return `${Math.round(minutes)} min`;
  });

  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.store.alerts().filter((alert) => {
      if (this.tab() === 'open' && alert.status === 'Resuelta') return false;
      if (this.tab() === 'resolved' && alert.status !== 'Resuelta') return false;
      if (this.priority() && String(alert.priority) !== this.priority()) return false;
      if (this.type() && alert.type !== this.type()) return false;
      if (this.workerFilter() && alert.workerId !== this.workerFilter()) return false;
      if (this.zoneFilter() && alert.zoneId !== this.zoneFilter()) return false;
      if (!query) return true;
      return [alert.id, alert.description, alert.zoneId, alert.workerId ?? '', alert.status, TYPE_LABELS[alert.type]]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const alertId = params.get('alert');
      const worker = params.get('worker');
      const zone = params.get('zone');
      if (worker) this.workerFilter.set(worker);
      if (zone) this.zoneFilter.set(zone);
      if (alertId) {
        this.tab.set('all');
        this.openAlert(alertId);
      }
    });
  }

  selectTab(tab: 'open' | 'all' | 'resolved'): void {
    this.tab.set(tab);
  }

  selectPriority(value: number): void {
    this.priority.set(String(value));
    this.tab.set('open');
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  clearContextFilter(): void {
    this.workerFilter.set('');
    this.zoneFilter.set('');
    void this.router.navigate(['/alertas']);
  }

  openAlert(id: string): void {
    this.selectedId.set(id);
    const alert = this.store.alert(id);
    this.note.set('');
    this.owner.set(alert?.owner ?? '');
    this.actionError.set('');
  }

  closeDrawer(): void {
    this.selectedId.set(null);
  }

  acknowledge(alert: Alert): void {
    this.store.acknowledgeAlert(alert.id, this.owner());
    this.owner.set(this.store.alert(alert.id)?.owner ?? this.owner());
  }

  attend(alert: Alert): void {
    this.store.attendAlert(alert.id);
    this.owner.set(this.store.alert(alert.id)?.owner ?? this.owner());
  }

  async saveNote(alert: Alert): Promise<void> {
    const error = await this.store.addAlertNote(alert.id, this.note());
    if (error) {
      this.actionError.set(error);
      return;
    }
    this.note.set('');
    this.actionError.set('');
  }

  setOwner(alert: Alert): void {
    this.store.setAlertOwner(alert.id, this.owner());
  }

  async resolve(alert: Alert): Promise<void> {
    const error = await this.store.resolveAlert(alert.id, this.note());
    if (error) {
      this.actionError.set(error);
      return;
    }
    this.note.set('');
    this.actionError.set('');
  }

  openWorker(workerId: string): void {
    void this.router.navigate(['/trabajadores'], { queryParams: { worker: workerId } });
  }

  openZone(zoneId: string): void {
    void this.router.navigate(['/ambiente'], { queryParams: { zone: zoneId } });
  }

  readingGases(alert: Alert): Array<{ key: GasKey; label: string }> {
    const all: Array<{ key: GasKey; label: string }> = [
      { key: 'o2', label: 'O₂' },
      { key: 'co', label: 'CO' },
      { key: 'h2s', label: 'H₂S' },
      { key: 'lel', label: 'CH₄ (LEL)' },
      { key: 'co2', label: 'CO₂' },
      { key: 'no2', label: 'NO₂' },
    ];
    if (alert.gas) return all.filter((gas) => gas.key === alert.gas);
    return all;
  }

  readingValue(alert: Alert, key: GasKey): number | null {
    return alert.reading?.[key] ?? null;
  }

  typeLabel(type: AlertType): string {
    return TYPE_LABELS[type] ?? type;
  }

  priorityLabel(priority: AlertPriority): string {
    return ['Informativa', 'Advertencia', 'Crítica'][priority];
  }

  priorityClass(priority: AlertPriority): string {
    return priority === 2 ? 'badge-critical' : priority === 1 ? 'badge-warn' : 'badge-info';
  }

  statusClass(status: AlertStatus): string {
    if (status === 'Nueva') return 'badge-info';
    if (status === 'Reconocida') return 'badge-warn';
    if (status === 'En atención') return 'badge-outline';
    return 'badge-ok';
  }

  dateTime(ts: number): string {
    return new Date(ts).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'medium' });
  }

  formatTime = formatTime;
  ago = timeAgo;

  exportCsv(): void {
    const headers = ['Código', 'Fecha', 'Tipo', 'Descripción', 'Prioridad', 'Zona', 'Trabajador', 'Estado', 'Responsable', 'Reconocida', 'Resuelta'];
    const rows = this.filtered().map((alert) => [
      alert.id,
      this.dateTime(alert.ts),
      this.typeLabel(alert.type),
      alert.description,
      this.priorityLabel(alert.priority),
      alert.zoneId,
      alert.workerId ?? '',
      alert.status,
      alert.owner,
      alert.ackAt ? this.dateTime(alert.ackAt) : '',
      alert.resolvedAt ? this.dateTime(alert.resolvedAt) : '',
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'minesafe-alertas.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }
}
