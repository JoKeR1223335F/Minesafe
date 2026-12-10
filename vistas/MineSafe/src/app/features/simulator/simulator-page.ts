import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MineStore, ScenarioOptions } from '../../core/mine-store';
import { GasKey, RiskLevel, Worker, Zone } from '../../core/models';
import { formatTime, riskLabel } from '../../core/format';
import { Icon } from '../../shared/icon';

interface ScenarioCard {
  id: number;
  name: string;
  description: string;
  icon: string;
  tone: 'ok' | 'warn' | 'danger';
  needsGas?: boolean;
}

const SCENARIOS: ScenarioCard[] = [
  {
    id: 1,
    name: 'Operación normal',
    description: 'Restablece los efectos del escenario y deja la telemetría evolucionando hacia el fondo operacional.',
    icon: 'check',
    tone: 'ok',
  },
  {
    id: 2,
    name: 'Concentración peligrosa',
    description: 'Incrementa progresivamente el gas seleccionado en la zona hasta superar el umbral crítico. La condición se normaliza tras 90 ciclos.',
    icon: 'gases',
    tone: 'danger',
    needsGas: true,
  },
  {
    id: 3,
    name: 'Emergencia SOS',
    description: 'Activa el botón SOS del trabajador seleccionado. Genera alerta crítica y advertencia al monitor personal.',
    icon: 'shield',
    tone: 'danger',
  },
  {
    id: 4,
    name: 'Pérdida de comunicación',
    description: 'El dispositivo del trabajador deja de transmitir. Se evalúa la regla de datos obsoletos y se abre alerta.',
    icon: 'wifi',
    tone: 'warn',
  },
  {
    id: 5,
    name: 'Batería baja',
    description: 'Fuerza la batería del monitor al 14 %. Dispara la regla de batería baja y el aviso al supervisor.',
    icon: 'battery',
    tone: 'warn',
  },
  {
    id: 6,
    name: 'Fallo de sensor',
    description: 'Marca uno de los sensores personales como inválido. El motor de reglas aísla la lectura y alerta del fallo.',
    icon: 'cpu',
    tone: 'warn',
    needsGas: true,
  },
  {
    id: 7,
    name: 'Desplazamiento',
    description: 'Envía al trabajador a otra zona del mismo nivel. Registra el cambio de ubicación en el historial.',
    icon: 'pin',
    tone: 'ok',
  },
  {
    id: 8,
    name: 'Sustancia desconocida',
    description: 'Activa una condición no identificada y ordena la evacuación del nivel completo hasta confirmar el reingreso.',
    icon: 'warning',
    tone: 'danger',
  },
];

@Component({
  selector: 'app-simulator-page',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div class="page-head-main">
        <h1>Simulador</h1>
        <div class="page-desc">
          Generador de telemetría sintética para probar reglas, alertas y la interfaz sin instrumentación física. No es un
          gemelo digital ni un modelo validado de la mina.
        </div>
      </div>
      <div class="page-actions">
        <button class="btn btn-secondary" type="button" (click)="store.toggleSimulation()">
          <app-icon [name]="store.sim().state === 'running' ? 'pause' : 'play'" [size]="15" />
          {{ store.sim().state === 'running' ? 'Pausar' : 'Reanudar' }}
        </button>
        <button class="btn btn-secondary" type="button" (click)="store.setSimulationState('stopped')">
          <app-icon name="stop" [size]="15" /> Detener
        </button>
        <button class="btn btn-primary" type="button" (click)="askReset()" [disabled]="!store.canWrite()">
          <app-icon name="refresh" [size]="15" /> Restablecer datos
        </button>
      </div>
    </div>

    <div class="grid grid-4 mb-4">
      <div class="kpi">
        <div class="kpi-label">Estado</div>
        <div class="kpi-value" style="font-size: 19px">{{ stateLabel() }}</div>
        <div class="kpi-sub">{{ store.sim().tick }} ciclos ejecutados</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Cadencia</div>
        <div class="kpi-value">{{ (store.sim().interval / 1000).toFixed(1) }} s</div>
        <div class="kpi-sub">velocidad ×{{ store.sim().speed }}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Alertas abiertas</div>
        <div class="kpi-value">{{ store.openAlerts().length }}</div>
        <div class="kpi-sub">{{ store.criticalAlerts().length }} críticas</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Escenario activo</div>
        <div class="kpi-value" style="font-size: 15px">{{ activeScenario()?.name ?? 'Ninguno' }}</div>
        <div class="kpi-sub">{{ activeScenario() ? store.sim().scenarioZone : 'Telemetría de fondo' }}</div>
      </div>
    </div>

    @if (store.sim().scenario) {
      <div class="notice notice-warn mb-4">
        <div class="row wrap gap-3">
          <div class="grow">
            <b>{{ activeScenario()?.name }}</b>
            @if (store.sim().scenarioZone) { · zona {{ store.sim().scenarioZone }} }
            @if (store.sim().scenarioWorker) { · trabajador {{ store.sim().scenarioWorker }} }
            <div class="small mt-1">{{ activeScenario()?.description }}</div>
          </div>
          <button class="btn btn-secondary btn-sm" type="button" (click)="store.clearScenario()" [disabled]="!store.canWrite()">
            Finalizar escenario
          </button>
        </div>
      </div>
    }

    @if (evacuationLevels().length) {
      <div class="notice notice-danger mb-4">
        <div class="row wrap gap-3">
          <div class="grow">
            <b>Evacuación en curso en {{ evacuationLevels().join(', ') }}.</b>
            El personal del nivel afectado se desplaza a la salida. El reingreso requiere finalizar la evacuación y
            resolver la alerta de sustancia desconocida.
          </div>
          <button class="btn btn-danger btn-sm" type="button" (click)="endAllEvacuations()" [disabled]="!store.canWrite()">
            Finalizar evacuación
          </button>
        </div>
      </div>
    }

    <div class="split-panels mb-4">
      <section class="card split-main">
        <div class="card-head">
          <div>
            <h3>Panel de escenarios</h3>
            <div class="card-sub">Seleccione el contexto y ejecute una perturbación controlada</div>
          </div>
          <div class="topbar-spacer"></div>
          <button class="btn btn-ghost btn-sm" type="button" (click)="openGuide()">
            <app-icon name="eye" [size]="14" /> Cómo funciona
          </button>
        </div>

        @if (guideOpen()) {
          <div class="notice notice-info mb-3">
            <b>Lectura del simulador.</b> Cada ciclo actualiza gases, batería, señal y posiciones. Las reglas locales
            evalúan umbrales y generan alertas cuando la condición persiste. Los escenarios fuerzan una condición para
            demostrar el flujo; no representan un accidente real. Use «Restablecer datos» para volver a la semilla.
          </div>
        }

        <div class="grid grid-2">
          @for (scenario of scenarios; track scenario.id) {
            <button
              type="button"
              class="metric-tile scenario-card"
              [class.selected]="selectedScenario() === scenario.id"
              (click)="selectScenario(scenario.id)"
            >
              <div class="row gap-2">
                <span class="scenario-icon" [class]="'tone-' + scenario.tone">
                  <app-icon [name]="scenario.icon" [size]="16" />
                </span>
                <span class="grow">
                  <b class="small">{{ scenario.id }}. {{ scenario.name }}</b>
                  <span class="tiny muted" style="display: block">{{ scenario.description }}</span>
                </span>
              </div>
            </button>
          }
        </div>

        <div class="scenario-config mt-4">
          <div class="field-row">
            <div class="field">
              <label for="scenario-zone">Zona objetivo</label>
              <select id="scenario-zone" class="input" [value]="zoneId()" (change)="setZone($event)">
                @for (zone of zonesBySelection(); track zone.id) {
                  <option [value]="zone.id" [selected]="zoneId() === zone.id">{{ zone.id }} · {{ zone.name }} · −{{ zone.depth }} m</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="scenario-worker">Trabajador (SOS / movimiento / dispositivo)</label>
              <select id="scenario-worker" class="input" [value]="workerId()" (change)="workerId.set(value($event))">
                @for (worker of workersByZone(); track worker.id) {
                  <option [value]="worker.id" [selected]="workerId() === worker.id">{{ worker.id }} · {{ worker.name }}</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="scenario-gas">Gas del escenario (cuando aplica)</label>
              <select id="scenario-gas" class="input" [value]="gas()" (change)="setGas($event)">
                @for (gasItem of gases; track gasItem.key) {
                  <option [value]="gasItem.key" [selected]="gas() === gasItem.key">{{ gasItem.label }}</option>
                }
              </select>
            </div>
          </div>

          <div class="row wrap between gap-3 mt-3">
            <div class="tiny muted">
              @if (selectedCard()?.needsGas) {
                El gas seleccionado se eleva hasta 1.45 × el umbral crítico.
              } @else {
                Este escenario no fuerza una concentración de gas.
              }
            </div>
            <button class="btn btn-primary" type="button" (click)="run()" [disabled]="!store.canWrite()">
              <app-icon name="play" [size]="15" /> Ejecutar escenario {{ selectedScenario() }}
            </button>
          </div>
        </div>
      </section>

      <aside class="split-side stack gap-4">
        <section class="card">
          <div class="card-head">
            <div>
              <h3>Estado del nivel</h3>
              <div class="card-sub">Gases y personal de la zona objetivo</div>
            </div>
            <span class="badge" [class]="riskBadge(targetRisk())">{{ riskLabel(targetRisk()) }}</span>
          </div>
          @if (targetZone(); as zone) {
            <div class="mini-map">
              <svg viewBox="0 0 810 430" class="map-svg" role="img" [attr.aria-label]="'Nivel ' + zone.depth + ' metros'">
                <rect x="0" y="0" width="810" height="430" fill="#fbfcff"></rect>
                <rect x="20" y="200" width="770" height="22" rx="8" fill="var(--color-neutral-200)"></rect>
                <rect x="0" y="194" width="46" height="34" rx="6" fill="var(--ms-primary)"></rect>
                <text x="23" y="215" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">SALIDA</text>
                @for (item of levelZones(); track item.id) {
                  <g class="map-zone" (click)="focusZone(item)">
                    <rect
                      [attr.x]="item.x"
                      [attr.y]="item.y"
                      [attr.width]="item.w"
                      [attr.height]="item.h"
                      rx="12"
                      [attr.fill]="zoneFill(item)"
                      [attr.stroke]="zoneStroke(item)"
                      [attr.stroke-width]="item.id === zone.id ? 3 : 1.2"
                    ></rect>
                    <text [attr.x]="item.x + 12" [attr.y]="item.y + 22" font-size="12" font-weight="700" fill="var(--color-text)">{{ item.id }}</text>
                    <text [attr.x]="item.x + 12" [attr.y]="item.y + 37" font-size="9.5" fill="var(--color-neutral-600)">{{ item.name }}</text>
                  </g>
                }
                @for (worker of levelWorkers(); track worker.id) {
                  <circle [attr.cx]="worker.x" [attr.cy]="worker.y" r="6.5" [attr.fill]="workerColor(worker)" stroke="#fff" stroke-width="2">
                    <title>{{ worker.id }} · {{ worker.name }}</title>
                  </circle>
                }
              </svg>
            </div>
            @if (zone) {
              <div class="grid grid-3 mt-3">
                @for (gasItem of gases; track gasItem.key) {
                  <div>
                    <div class="tiny muted">{{ gasItem.label }}</div>
                    <div class="row between">
                      <b class="mono">{{ store.gasValue(gasItem.key, zone.reading[gasItem.key]) }}</b>
                      <span class="state-dot" [class]="dot(store.gasLevel(gasItem.key, zone.reading[gasItem.key]))"></span>
                    </div>
                  </div>
                }
              </div>
            }
          }
        </section>

        <section class="card">
          <div class="card-head">
            <div>
              <h3>Parámetros del motor</h3>
              <div class="card-sub">Afectan la simulación en curso</div>
            </div>
          </div>
          <div class="stack gap-3">
            <div class="field">
              <label for="sim-speed">Velocidad ×{{ store.sim().speed }}</label>
              <input
                id="sim-speed"
                type="range"
                min="0.5"
                max="8"
                step="0.5"
                [value]="store.sim().speed"
                (input)="store.setSimulationSpeed(number($event))"
                [disabled]="!store.canWrite()"
              />
            </div>
            <div class="field">
              <label for="sim-interval">Intervalo base: {{ (store.sim().interval / 1000).toFixed(1) }} s</label>
              <input
                id="sim-interval"
                type="range"
                min="500"
                max="10000"
                step="100"
                [value]="store.sim().interval"
                (input)="store.setSimulationInterval(number($event))"
                [disabled]="!store.canWrite()"
              />
            </div>
            <div class="field-row">
              <div class="field">
                <label for="sim-o2">O₂ de fondo ({{ store.sim().baseO2.toFixed(1) }} %)</label>
                <input id="sim-o2" type="range" min="18" max="21.5" step="0.1" [value]="store.sim().baseO2" (input)="store.setBaseO2(number($event))" [disabled]="!store.canWrite()" />
              </div>
              <div class="field">
                <label for="sim-co">CO de fondo ({{ store.sim().baseCO.toFixed(1) }} ppm)</label>
                <input id="sim-co" type="range" min="0" max="20" step="0.5" [value]="store.sim().baseCO" (input)="store.setBaseCO(number($event))" [disabled]="!store.canWrite()" />
              </div>
            </div>
            <div class="field-row">
              <div class="field">
                <label for="sim-loss">Pérdida de paquetes: {{ store.sim().loss }} %</label>
                <input id="sim-loss" type="range" min="0" max="40" step="1" [value]="store.sim().loss" (input)="store.setSimulationOption('loss', number($event))" [disabled]="!store.canWrite()" />
              </div>
              <div class="field">
                <label for="sim-drain">Consumo de batería ×{{ store.sim().drain }}</label>
                <input id="sim-drain" type="range" min="0.25" max="10" step="0.25" [value]="store.sim().drain" (input)="store.setSimulationOption('drain', number($event))" [disabled]="!store.canWrite()" />
              </div>
            </div>
            <label class="check">
              <input type="checkbox" [checked]="store.sim().movement" (change)="store.setSimulationOption('movement', checked($event))" [disabled]="!store.canWrite()" />
              Movimiento aleatorio del personal
            </label>
            <div class="tiny muted">
              La pérdida de paquetes y el consumo se muestran como parámetros de demostración; el simulador actual no
              descarta lecturas por cada paquete perdido.
            </div>
          </div>
        </section>
      </aside>
    </div>

    <div class="grid grid-2">
      <section class="card">
        <div class="card-head">
          <div>
            <h3>Telemetría reciente</h3>
            <div class="card-sub">Últimas lecturas registradas por el simulador</div>
          </div>
          <span class="badge badge-outline">{{ recentRows().length }} muestras</span>
        </div>
        <div class="table-wrap scroll-area">
          <table class="table">
            <thead><tr><th>Hora</th><th>Zona</th><th>O₂</th><th>CO</th><th>H₂S</th><th>LEL</th></tr></thead>
            <tbody>
              @for (row of recentRows(); track row.ts) {
                <tr>
                  <td class="nowrap">{{ time(row.ts) }}</td>
                  <td>{{ row.zoneId }}</td>
                  <td>{{ store.formatNumber(row.o2, 2) }}</td>
                  <td>{{ store.formatNumber(row.co, 1) }}</td>
                  <td>{{ store.formatNumber(row.h2s, 2) }}</td>
                  <td>{{ store.formatNumber(row.lel, 1) }}</td>
                </tr>
              } @empty {
                <tr><td colspan="6"><div class="empty">Sin muestras. Inicie la simulación.</div></td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3>Bitácora del simulador</h3>
            <div class="card-sub">Eventos generados por la simulación y los escenarios</div>
          </div>
          <button class="btn btn-ghost btn-sm" type="button" (click)="goHistory()">Historial <app-icon name="arrow" [size]="13" /></button>
        </div>
        <div class="timeline">
          @for (event of recentEvents(); track event.id) {
            <div class="timeline-item">
              <span class="timeline-dot" [style.background]="eventColor(event.type)"></span>
              <span class="grow">
                <span>{{ event.text }}</span>
                <span class="tiny muted" style="display: block">{{ formatTime(event.ts) }} · {{ store.eventLabel(event) }}</span>
              </span>
            </div>
          } @empty {
            <div class="empty">Sin eventos.</div>
          }
        </div>
      </section>
    </div>

    <div class="notice mt-4">
      <b>Supuestos.</b> La mina, los trabajadores, los dispositivos y los planos son ficticios. La simulación no predice
      accidentes ni sustituye la ventilación, la instrumentación certificada o los procedimientos de la operación. El
      modelo ML solo se pronuncia sobre CO, H₂S y O₂ con datos sintéticos.
    </div>
  `,
  styles: [
    `
      .scenario-card { text-align: left; border: 1.5px solid var(--color-neutral-200); cursor: pointer; transition: border-color 0.15s ease, background 0.15s ease; }
      .scenario-card:hover { border-color: var(--ms-primary); }
      .scenario-card.selected { border-color: var(--ms-primary); background: var(--ms-primary-50, #eef2ff); }
      .scenario-icon { width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; flex: none; }
      .scenario-icon.tone-ok { background: var(--color-ok-bg, #e8f5ee); color: var(--color-ok); }
      .scenario-icon.tone-warn { background: var(--color-warn-bg, #fdf3e3); color: var(--color-warn-800); }
      .scenario-icon.tone-danger { background: var(--color-accent-50, #fdeceb); color: var(--color-accent); }
      .scenario-config { border-top: 1px solid var(--color-divider); padding-top: 16px; }
      .mini-map { border: 1px solid var(--color-neutral-200); border-radius: 12px; overflow: hidden; background: #fbfcff; }
      .mini-map .map-svg { width: 100%; height: auto; }
    `,
  ],
})
export class SimulatorPage {
  readonly store = inject(MineStore);
  private readonly router = inject(Router);

  readonly scenarios = SCENARIOS;
  readonly gases: Array<{ key: GasKey; label: string }> = [
    { key: 'o2', label: 'Oxígeno (O₂)' },
    { key: 'co', label: 'Monóxido de carbono (CO)' },
    { key: 'h2s', label: 'Sulfuro de hidrógeno (H₂S)' },
    { key: 'lel', label: 'Gas combustible (LEL)' },
    { key: 'co2', label: 'Dióxido de carbono (CO₂)' },
    { key: 'no2', label: 'Dióxido de nitrógeno (NO₂)' },
  ];

  readonly selectedScenario = signal(1);
  readonly zoneId = signal('450-C');
  readonly workerId = signal('TR-004');
  readonly gas = signal<GasKey>('co');
  readonly guideOpen = signal(false);

  readonly selectedCard = computed(() => this.scenarios.find((scenario) => scenario.id === this.selectedScenario()));
  readonly activeScenario = computed(() => {
    const id = this.store.sim().scenario;
    return id ? this.scenarios.find((scenario) => scenario.id === id) : null;
  });

  readonly targetZone = computed(() => this.store.zone(this.zoneId()) ?? this.store.zones()[0]);
  readonly zonesBySelection = computed(() =>
    this.store.zones().filter((zone) => zone.level === (this.targetZone()?.level ?? 2)),
  );
  readonly workersByZone = computed(() => {
    const workers = this.store.zoneWorkers(this.zoneId());
    return workers.length ? workers : this.store.workers().filter((worker) => worker.status === 'Activo').slice(0, 1);
  });
  readonly levelZones = computed(() => this.store.zones().filter((zone) => zone.level === (this.targetZone()?.level ?? 2)));
  readonly levelWorkers = computed(() =>
    this.store.workers().filter((worker) => worker.level === (this.targetZone()?.level ?? 2) && worker.status === 'Activo' && !worker.evacuated),
  );
  readonly targetRisk = computed<RiskLevel>(() => {
    const zone = this.targetZone();
    return zone ? this.store.zoneRisk(zone) : 0;
  });
  readonly evacuationLevels = computed(() => Object.keys(this.store.sim().evacuation).map(Number));
  readonly recentRows = computed(() =>
    this.store
      .readings()
      .filter((row) => row.zoneId === this.zoneId())
      .slice(-12)
      .reverse(),
  );
  readonly recentEvents = computed(() => this.store.events().slice(0, 10));
  readonly stateLabel = computed(() => {
    const state = this.store.sim().state;
    return state === 'running' ? 'En ejecución' : state === 'paused' ? 'En pausa' : 'Detenido';
  });

  constructor() {
    queueMicrotask(() => {
      const zone = this.store.zone(this.zoneId());
      if (!zone) this.zoneId.set(this.store.zones()[0]?.id ?? '');
      const worker = this.workersByZone()[0];
      if (worker) this.workerId.set(worker.id);
    });
  }

  selectScenario(id: number): void {
    this.selectedScenario.set(id);
    if (id === 8) this.gas.set('co');
  }

  focusZone(zone: Zone): void {
    this.zoneId.set(zone.id);
    const worker = this.workersByZone()[0];
    if (worker) this.workerId.set(worker.id);
  }

  run(): void {
    if (!this.store.canWrite()) {
      this.store.toast('El rol Observador es de solo lectura.', 1);
      return;
    }
    const zone = this.targetZone();
    if (!zone) return;
    if (this.selectedScenario() === 1) {
      this.store.clearScenario();
      return;
    }
    const options: ScenarioOptions = {
      scenario: this.selectedScenario(),
      zoneId: zone.id,
      gas: this.gas(),
      workerId: this.workerId(),
    };
    this.store.runScenario(options);
  }

  openGuide(): void {
    this.guideOpen.update((open) => !open);
  }

  askReset(): void {
    const confirmed = window.confirm(
      'Se descartarán las alertas, lecturas, eventos y cambios de configuración guardados en este navegador. ¿Continuar?',
    );
    if (confirmed) this.store.resetSimulation();
  }

  endAllEvacuations(): void {
    for (const level of this.evacuationLevels()) this.store.endEvacuation(level);
  }

  value(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  setGas(event: Event): void {
    this.gas.set((event.target as HTMLSelectElement).value as GasKey);
  }

  setZone(event: Event): void {
    this.zoneId.set((event.target as HTMLSelectElement).value);
    const worker = this.workersByZone()[0];
    if (worker) this.workerId.set(worker.id);
  }

  number(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }

  checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  time(ts: number): string {
    return formatTime(ts);
  }

  goHistory(): void {
    void this.router.navigate(['/historial']);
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

  zoneFill(zone: Zone): string {
    const risk = this.store.zoneRisk(zone);
    if (!zone.monitored) return 'oklch(0.94 0.005 255)';
    if (risk === 2) return 'oklch(0.95 0.045 28)';
    if (risk === 1) return 'oklch(0.97 0.045 90)';
    if (risk === -1) return 'var(--color-neutral-100)';
    return 'oklch(0.98 0.008 255)';
  }

  zoneStroke(zone: Zone): string {
    const risk = this.store.zoneRisk(zone);
    if (risk === 2) return 'var(--color-accent)';
    if (risk === 1) return 'oklch(0.76 0.14 82)';
    if (risk === -1) return 'var(--color-neutral-400)';
    return 'oklch(0.86 0.025 255)';
  }

  workerColor(worker: Worker): string {
    const risk = this.store.workerRisk(worker);
    if (risk === -1) return 'var(--color-neutral-500)';
    if (risk === 2) return 'var(--color-accent)';
    if (risk === 1) return 'var(--color-warn)';
    return 'var(--color-ok)';
  }

  eventColor(type: string): string {
    if (type === 'alerta' || type === 'sos') return 'var(--color-accent)';
    if (type === 'supervisor') return 'var(--ms-primary)';
    if (type === 'ubicacion') return 'var(--color-warn)';
    return 'var(--color-ok)';
  }

  protected readonly formatTime = formatTime;
}
