import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MineStore } from '../../core/mine-store';
import { PERSONAL_GASES } from '../../core/seed';
import { riskLabel, timeAgo } from '../../core/format';
import { Icon } from '../../shared/icon';

@Component({
  selector: 'app-worker-preview',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (worker(); as person) {
      <section class="card worker-preview" aria-label="Detalle del trabajador seleccionado">
        <div class="card-head">
          <div class="avatar">{{ initials() }}</div>
          <div class="grow">
            <h3>{{ person.name }}</h3>
            <div class="card-sub">{{ person.id }} · {{ person.cargo }}</div>
          </div>
          <button class="icon-close" type="button" (click)="closed.emit()" aria-label="Cerrar detalle del trabajador"><app-icon name="x" [size]="16" /></button>
        </div>
        <div class="notice mb-3" [class.notice-danger]="risk() === 2" [class.notice-warn]="risk() === 1">
          <div class="small">Nivel de riesgo</div>
          <b>{{ person.evacuated ? 'En el punto de salida' : riskLabel(risk()) }}</b>
          @if (person.sos) { <div class="small mt-1">Señal SOS activa</div> }
        </div>
        <div class="row between wrap gap-2 mb-3">
          <span class="small"><b>{{ person.zoneId }}</b> · {{ store.zone(person.zoneId)?.name }}</span>
          <span class="badge badge-outline">{{ person.shift }}</span>
        </div>
        <div class="seg preview-tabs mb-3" aria-label="Información del trabajador">
          @for (item of tabs; track item.id) {
            <button type="button" [class.on]="tab() === item.id" [attr.aria-pressed]="tab() === item.id" (click)="tab.set(item.id)">{{ item.label }}</button>
          }
        </div>
        @if (tab() === 'gases') {
          @if (reading(); as values) {
            @for (key of gases; track key) {
              <div class="info-row">
                <span class="k">{{ store.gasMeta(key).formula }}</span>
                <span class="v">
                  @if (device()?.faults?.[key]) {
                    <span class="badge badge-warn">Fallo de sensor</span>
                  } @else {
                    <b>{{ store.gasValue(key, values[key]) }}</b>
                    <span class="state-dot" [class.dot-critical]="store.gasLevel(key, values[key]) === 2"
                      [class.dot-warn]="store.gasLevel(key, values[key]) === 1" [class.dot-ok]="store.gasLevel(key, values[key]) === 0"></span>
                  }
                </span>
              </div>
            }
          } @else {
            <div class="empty">{{ person.evacuated ? 'Trabajador evacuado; sin lectura personal en la zona.' : 'Sin telemetría personal disponible.' }}</div>
          }
        } @else if (tab() === 'dispositivo') {
          @if (device(); as monitor) {
            <div class="row between wrap gap-2 mb-3"><b>{{ monitor.id }}</b><span class="badge">{{ store.deviceStatus(monitor).label }}</span></div>
            <div class="small muted">{{ monitor.model }}</div>
            <div class="gauge mt-3">
              <div class="gauge-label"><span>Batería</span><b>{{ store.formatNumber(monitor.battery) }} %</b></div>
              <div class="bar-track"><div class="bar-fill" [style.width]="(monitor.battery ?? 0) + '%'" [style.background]="monitor.battery !== null && monitor.battery < store.config().batteryWarning ? 'var(--color-accent)' : 'var(--color-ok)'"></div></div>
            </div>
            <div class="gauge mt-3">
              <div class="gauge-label"><span>Señal</span><b>{{ store.formatNumber(monitor.signal) }} %</b></div>
              <div class="bar-track"><div class="bar-fill" [style.width]="(monitor.signal ?? 0) + '%'" style="background: var(--ms-primary)"></div></div>
            </div>
            <p class="help mt-3">Última comunicación: {{ ago(monitor.lastSeen) }}</p>
          } @else { <div class="empty">Sin dispositivo asignado.</div> }
        } @else {
          @for (alert of alerts(); track alert.id) {
            <a class="notif-item" routerLink="/alertas" [queryParams]="{ alert: alert.id }">
              <span class="notif-dot" [class]="alert.priority === 2 ? 'dot-critical' : alert.priority === 1 ? 'dot-warn' : 'dot-primary'"></span>
              <span class="grow"><b class="small">{{ alert.id }} · {{ alert.status }}</b><span class="notif-when">{{ alert.description }}</span></span>
            </a>
          } @empty { <div class="empty">Sin alertas activas para este trabajador.</div> }
        }
        <div class="row wrap gap-2 mt-4">
          <a class="btn btn-primary grow" routerLink="/trabajadores" [queryParams]="{ worker: person.id }">Ficha completa</a>
          <a class="btn btn-secondary grow" routerLink="/historial" [queryParams]="{ worker: person.id }">Historial</a>
        </div>
      </section>
    }
  `,
  styles: [`
    :host { display: block; }
    .worker-preview { border-top: 3px solid var(--ms-primary); }
    .card-head { align-items: flex-start; flex-wrap: nowrap; }
    h3 { font-size: 15px; }
    .preview-tabs { display: flex; }
    .preview-tabs button { flex: 1; justify-content: center; padding-inline: 6px; }
    .state-dot { margin-left: 7px; }
    a { text-decoration: none; }
    .notif-when { display: block; }
  `],
})
export class WorkerPreview {
  readonly store = inject(MineStore);
  readonly workerId = input.required<string>();
  readonly closed = output<void>();
  readonly tab = signal<'gases' | 'dispositivo' | 'alertas'>('gases');
  readonly tabs = [
    { id: 'gases', label: 'Gases' },
    { id: 'dispositivo', label: 'Dispositivo' },
    { id: 'alertas', label: 'Alertas' },
  ] as const;
  readonly gases = PERSONAL_GASES;
  readonly worker = computed(() => {
    const worker = this.store.worker(this.workerId());
    return worker ? { ...worker } : null;
  });
  readonly device = computed(() => {
    const device = this.store.workerDevice(this.worker());
    return device ? { ...device } : null;
  });
  readonly reading = computed(() => {
    const device = this.device();
    return device && this.store.deviceConnected(device) && !this.worker()?.evacuated ? device.reading : null;
  });
  readonly risk = computed(() => {
    const worker = this.worker();
    return worker ? this.store.workerRisk(worker) : -1;
  });
  readonly initials = computed(() => this.worker()?.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('') ?? '');
  readonly alerts = computed(() => this.store.openAlerts().filter((alert) => alert.workerId === this.workerId()));
  readonly riskLabel = riskLabel;
  readonly ago = timeAgo;

  constructor() {
    effect(() => {
      this.workerId();
      this.tab.set('gases');
    });
  }
}
