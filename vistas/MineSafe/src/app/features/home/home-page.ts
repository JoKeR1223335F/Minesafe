import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MineStore } from '../../core/mine-store';
import { MlService } from '../../core/ml.service';
import { Level, MlPrediction, RiskLevel } from '../../core/models';
import { formatTime, gasValue, riskLabel, timeAgo } from '../../core/format';
import { Icon } from '../../shared/icon';
import { MineMap } from './mine-map';
import { MarconaMap } from './marcona-map';
import { WorkerPreview } from './worker-preview';
import { SituationCard } from '../reports/situation-card';

@Component({
  selector: 'app-home-page',
  imports: [Icon, MineMap, MarconaMap, WorkerPreview, RouterLink, SituationCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div class="page-head-main">
        <h1>Panel de control</h1>
        <div class="page-desc">
          Estado operativo del piloto MineSafe: trabajadores, gases, alertas y disponibilidad de la red de sensores.
        </div>
      </div>
      <div class="page-actions">
        <button class="btn btn-secondary" type="button" (click)="toggleGuide()">
          <app-icon name="eye" [size]="15" /> Guía de 5 pasos
        </button>
        <button class="btn btn-primary" type="button" (click)="openAlerts()">
          <app-icon name="bell" [size]="15" /> Ver alertas
        </button>
      </div>
    </div>

    @if (guideOpen()) {
      <div class="card mb-4">
        <div class="card-head">
          <h3>Cómo probar el sistema en 5 pasos</h3>
          <button class="btn btn-secondary btn-sm" type="button" (click)="toggleGuide()">Ocultar</button>
        </div>
        <div class="grid grid-4">
          @for (step of guide; track step.n) {
            <div class="metric-tile">
              <div class="row gap-2">
                <span class="badge badge-info">{{ step.n }}</span>
                <b class="small">{{ step.title }}</b>
              </div>
              <div class="help mt-2">{{ step.text }}</div>
            </div>
          }
        </div>
      </div>
    }

    <div class="notice home-status mb-4" [class.notice-danger]="status().tone === 'danger'" [class.notice-warn]="status().tone === 'warn'" [class.notice-info]="status().tone === 'info'">
      <div class="row wrap gap-3">
        <div class="grow">
          <b>{{ status().title }}</b>
          <div class="small mt-1">{{ status().text }}</div>
        </div>
        @if (evacuationLevels().length) {
          <button class="btn btn-danger btn-sm" type="button" (click)="endEvacuation()">Finalizar evacuación</button>
        }
        <button class="btn btn-secondary btn-sm" type="button" (click)="openAlerts()">
          Revisar alertas <app-icon name="arrow" [size]="14" />
        </button>
      </div>
    </div>

    @if (store.external()) {
      @let summary = store.backend.snapshot()?.ml;
      @let active = store.backend.status() === 'online';
      <section class="mb-4" aria-label="Situaciones detectadas por IA">
        <div class="notice mb-2 row wrap between gap-2" [class.notice-warn]="active && summary?.activeReportCount"
          [class.notice-info]="!active || !summary?.activeReportCount">
          <div class="grow">
            <b>Situaciones detectadas por IA</b>
            <div class="small" role="status">
              @if (!active) { Sin conexión al servidor de IA. }
              @else if (summary?.activeReportCount) { {{ summary?.activeReportCount }} reportes activos }
              @else if (!summary?.available) { Modelos no disponibles. }
              @else if (!evaluatedSensors()) { Esperando datos válidos de sensores fijos. }
              @else { Sin detecciones activas · {{ evaluatedSensors() }} sensores evaluados. }
            </div>
          </div>
          <a class="btn btn-secondary btn-sm" routerLink="/reportes-ia">Ver reportes de IA</a>
        </div>
        @if (active && summary?.activeReports?.length) {
          <div class="grid grid-3">
            @for (report of summary?.activeReports?.slice(0, 3); track report.id) {
              <app-situation-card [report]="report" [compact]="true" />
            }
          </div>
        }
      </section>
    }

    <div class="grid grid-kpis mb-4">
      <button class="kpi" type="button" (click)="openWorkers()">
        <div class="kpi-label">{{ store.external() ? 'Trabajadores conectados' : 'Trabajadores en mina' }}</div>
        <div class="kpi-value">{{ store.external() ? connectedWorkers() : store.activeWorkers() }}</div>
        <div class="kpi-sub">{{ store.workersOnSite().length }} activos · {{ store.workers().length }} registrados</div>
      </button>
      <button class="kpi" type="button" (click)="openAlerts()">
        <div class="kpi-label">Alertas activas</div>
        <div class="kpi-value" [style.color]="store.openAlerts().length ? 'var(--color-accent)' : 'var(--color-ok)'">
          {{ store.openAlerts().length }}
        </div>
        <div class="kpi-sub">{{ store.criticalAlerts().length }} críticas · {{ newAlerts() }} sin reconocer</div>
      </button>
      <button class="kpi" type="button" (click)="openEnvironment()">
        <div class="kpi-label">Zonas en riesgo</div>
        <div class="kpi-value">{{ store.criticalZoneCount() }}</div>
        <div class="kpi-sub">{{ store.warningZoneCount() }} en precaución · {{ monitoredCount() }} con datos</div>
      </button>
      <button class="kpi" type="button" (click)="openDevices()">
        <div class="kpi-label">Dispositivos en línea</div>
        <div class="kpi-value">{{ store.onlineDevices().length }}</div>
        <div class="kpi-sub">de {{ store.devices().length }} · {{ deviceFaults() }} con novedad</div>
      </button>
    </div>

    <div class="split-panels home-panels">
      <div class="split-main">
        <div class="seg mb-2" aria-label="Vista de ubicación">
          <button type="button" [class.on]="surfaceMap()" [attr.aria-pressed]="surfaceMap()" (click)="surfaceMap.set(true)">Mapa de Marcona</button>
          <button type="button" [class.on]="!surfaceMap()" [attr.aria-pressed]="!surfaceMap()" (click)="surfaceMap.set(false)">Plano didáctico</button>
        </div>
        @if (surfaceMap()) {
          <app-marcona-map [(selectedId)]="mapDeviceId" />
          <section class="card mt-3">
            <div class="field">
              <label for="map-operational-zone">Zona operativa para consultas</label>
              <select class="input" id="map-operational-zone" [value]="selectedZoneId()" (change)="chooseMapZone($event)">
                @for (zone of store.zones(); track zone.id) {
                  <option [value]="zone.id" [selected]="selectedZoneId() === zone.id">{{ zone.id }} · {{ zone.name }}</option>
                }
              </select>
            </div>
            <p class="small muted">La zona se obtiene del registro del dispositivo o de esta selección, no del punto sobre el mapa.</p>
            <div class="row wrap gap-2">
              <button class="btn btn-secondary btn-sm" type="button" (click)="openEnvironment(selectedZoneId())">Ambiente</button>
              <button class="btn btn-secondary btn-sm" type="button" (click)="openHistory(selectedZoneId())">Historial y captura</button>
              <button class="btn btn-secondary btn-sm" type="button" (click)="openZoneReports(selectedZoneId())">Reportes de IA por zona</button>
            </div>
          </section>
        } @else {
          <app-mine-map [(level)]="mapLevel" [selectedZoneId]="selectedZoneId()"
            [selectedWorkerId]="selectedWorkerId()" (zoneSelected)="selectZone($event)" (workerSelected)="selectWorker($event)" />
        }
      </div>

      <aside class="split-side stack gap-4">
        @if (selectedWorkerId(); as workerId) {
          <app-worker-preview [workerId]="workerId" (closed)="selectedWorkerId.set(null)" />
        }
        <section class="card">
          <div class="card-head">
            <div>
              <h3>{{ selectedZone()?.id }} · {{ selectedZone()?.name }}</h3>
              <div class="card-sub">{{ selectedZone()?.readingKind === 'wearable' ? 'Monitor portátil · zona asignada en registro' : 'Lecturas de zona y personal asignado' }}</div>
            </div>
            <span class="badge" [class]="riskBadge(selectedRisk())">{{ riskLabel(selectedRisk()) }}</span>
          </div>
          @if (selectedZone(); as zone) {
            <div class="stack gap-2">
              @for (gas of gases; track gas.key) {
                <div class="gauge">
                  <div class="gauge-label">
                    <span>{{ gas.label }} <span class="muted tiny">({{ gas.unit }})</span></span>
                    <b [style.color]="gasColor(store.gasLevel(gas.key, zone.reading[gas.key]))">{{ store.gasValue(gas.key, zone.reading[gas.key]) }}</b>
                  </div>
                  <div class="bar-track">
                    <div class="bar-fill" [style.width]="gasBar(gas.key, zone.reading[gas.key]) + '%'" [style.background]="gasColor(store.gasLevel(gas.key, zone.reading[gas.key]))"></div>
                  </div>
                </div>
              }
              <div class="row between mt-2 small">
                <span class="muted">{{ zoneWorkers(zone.id).length }} trabajadores en la zona</span>
                <button class="btn btn-ghost btn-sm" type="button" (click)="openEnvironment(zone.id)">
                  Ver detalle <app-icon name="arrow" [size]="13" />
                </button>
              </div>
            </div>
          }
        </section>

        <section class="card">
          <div class="card-head">
            <div>
              <h3>Predicción a 15 min</h3>
              <div class="card-sub">{{ store.external() ? 'Boosting · GPR · K-means · Isolation Forest' : 'Estimación heurística de demostración' }}</div>
            </div>
            <span class="badge" [class.badge-ok]="store.config().mlEnabled && ml.backendStatus() === 'online'" [class.badge-warn]="!store.config().mlEnabled || ml.backendStatus() !== 'online'">
              {{ !store.config().mlEnabled ? 'Desactivada' : store.external() ? (store.backend.snapshot()?.ml?.available ? 'Modelo entrenado' : 'No disponible') : 'Demo local' }}
            </span>
          </div>
          @if (!store.config().mlEnabled) {
            <div class="empty">La predicción está desactivada en Configuración. Las reglas locales y las alertas siguen operativas.</div>
          } @else if (selectedZone(); as zone) {
            @for (prediction of predictions(); track prediction.gas) {
              <div class="mb-3">
                <div class="row between small">
                  <b>{{ gasName(prediction.gas) }}</b>
                  <span [style.color]="prediction.probability >= 0.6 ? 'var(--color-accent)' : 'var(--color-warn-800)'">
                    {{ prediction.currentlySafe === false ? 'Umbral ya cruzado' : (prediction.probability * 100).toFixed(0) + ' % de cruzar el umbral' }}
                  </span>
                </div>
                <div class="bar-track mt-1">
                  <div class="bar-fill" [style.width]="prediction.probability * 100 + '%'" [style.background]="prediction.probability >= 0.6 ? 'var(--color-accent)' : 'var(--color-warn)'"></div>
                </div>
                <div class="tiny muted mt-1">
                  Actual {{ prediction.value }} → pronóstico {{ prediction.forecast }} {{ prediction.gas === 'o2' ? '%' : 'ppm' }}
                  · umbral {{ prediction.threshold }} · {{ prediction.source === 'backend' ? 'API' : 'modelo local' }}
                  @if (prediction.lower95 !== undefined) {
                    <br />GPR {{ prediction.gprForecast }} · intervalo 95 % [{{ prediction.lower95 }}, {{ prediction.upper95 }}]
                    · {{ prediction.confirmed ? 'Aviso confirmado' : 'Sin aviso confirmado' }}
                  }
                </div>
              </div>
            } @empty {
              <div class="empty">{{ mlReason() }}</div>
            }
            <div class="row gap-2 mt-2">
              <button class="btn btn-secondary btn-sm" type="button" (click)="refreshRemote()">Consultar API IA</button>
              <span class="tiny muted">{{ ml.backendMessage() }}</span>
            </div>
            <div class="help mt-2">
              Aviso complementario a las reglas locales. Los modelos se entrenaron con datos sintéticos y
              no sustituyen la validación operativa.
            </div>
            @if (mlProfile(); as profile) {
              <div class="help">Perfil gaseoso {{ profile.cluster }} · {{ profile.outOfProfile ? 'Fuera del perfil de referencia' : 'Dentro del perfil' }}
                · {{ profile.anomaly ? 'Anomalía detectada' : 'Sin anomalía detectada' }}</div>
            }
          }
        </section>
      </aside>
    </div>

    <div class="grid grid-2 mt-4">
      <section class="card">
        <div class="card-head">
          <div>
            <h3>Alertas recientes</h3>
            <div class="card-sub">Prioridad y estado de gestión</div>
          </div>
          <button class="btn btn-ghost btn-sm" type="button" (click)="openAlerts()">Ver todas <app-icon name="arrow" [size]="13" /></button>
        </div>
        @for (alert of recentAlerts(); track alert.id) {
          <button class="notif-item" type="button" (click)="openAlert(alert.id)">
            <span class="notif-dot" [class]="alertDot(alert.priority)"></span>
            <span class="grow">
              <span class="small">{{ alert.description }}</span>
              <span class="notif-when">{{ alert.id }} · {{ alert.zoneId }} · {{ ago(alert.ts) }} · {{ alert.status }}</span>
            </span>
            <span class="badge" [class]="alertBadge(alert.priority)">{{ priorityLabel(alert.priority) }}</span>
          </button>
        } @empty {
          <div class="empty">Sin alertas activas.</div>
        }
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3>Actividad reciente</h3>
            <div class="card-sub">Eventos de telemetría y acciones del supervisor</div>
          </div>
          <button class="btn btn-ghost btn-sm" type="button" (click)="openHistory()">Historial <app-icon name="arrow" [size]="13" /></button>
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
            <div class="empty">Sin eventos registrados.</div>
          }
        </div>
      </section>
    </div>
  `,
})
export class HomePage {
  readonly store = inject(MineStore);
  readonly ml = inject(MlService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly mapLevel = signal<Level['id']>(2);
  readonly surfaceMap = signal(true);
  readonly mapDeviceId = signal(this.route.snapshot.queryParamMap.get('device') ?? '');
  readonly selectedZoneId = signal(this.route.snapshot.queryParamMap.get('zone') || '450-C');
  private readonly mappedZoneId = computed(() => this.store.device(this.mapDeviceId())?.zoneId ?? '');
  readonly selectedWorkerId = signal<string | null>(null);
  readonly guideOpen = signal(false);
  readonly remotePredictions = signal<MlPrediction[] | null>(null);

  readonly gases: Array<{ key: 'o2' | 'co' | 'h2s' | 'lel' | 'co2' | 'no2'; label: string; unit: string }> = [
    { key: 'o2', label: 'O₂', unit: '%' },
    { key: 'co', label: 'CO', unit: 'ppm' },
    { key: 'h2s', label: 'H₂S', unit: 'ppm' },
    { key: 'lel', label: 'LEL', unit: '% LEL' },
    { key: 'co2', label: 'CO₂', unit: 'ppm' },
    { key: 'no2', label: 'NO₂', unit: 'ppm' },
  ];

  readonly guide = [
    { n: 1, title: 'Revisa el plano', text: 'Cambia de nivel y selecciona una zona para ver sus gases y trabajadores.' },
    { n: 2, title: 'Gestiona alertas', text: 'Abre una alerta, reconócela, registra acciones y resuélvela.' },
    { n: 3, title: 'Prueba un escenario', text: 'En el simulador genera una fuga, SOS o sustancia desconocida.' },
    { n: 4, title: 'Consulta la IA', text: 'Revisa la probabilidad de cruzar un umbral en los próximos 15 minutos.' },
    { n: 5, title: 'Exporta evidencia', text: 'Descarga el historial o el reporte de estadísticas en CSV.' },
  ];

  readonly selectedZone = computed(() => {
    const zone = this.store.zone(this.selectedZoneId()) ?? this.store.zones()[0];
    return zone ? { ...zone } : null;
  });
  readonly selectedRisk = computed<RiskLevel>(() => {
    const zone = this.selectedZone();
    return zone ? this.store.zoneRisk(zone) : 0;
  });
  readonly newAlerts = computed(() => this.store.openAlerts().filter((alert) => alert.status === 'Nueva').length);
  readonly deviceFaults = computed(
    () => this.store.devices().filter((device) => this.store.deviceStatus(device).level !== 0).length,
  );
  readonly monitoredCount = computed(() => this.store.zones().filter((zone) => zone.monitored).length);
  readonly zoneMl = computed(() => this.store.backend.snapshot()?.ml.devices.filter((item) => item.zoneId === this.selectedZone()?.id) ?? []);
  readonly mlReason = computed(() => this.store.external()
    ? this.store.backend.status() !== 'online' ? 'Backend desconectado; no hay inferencia actual.'
      : this.zoneMl()[0]?.reason || 'Esperando un sensor fijo con 31 minutos continuos de CO, H₂S y O₂.'
    : 'Se necesitan al menos 5 puntos históricos de la zona.');
  readonly mlProfile = computed(() => this.store.external() ? this.zoneMl().find((item) => item.status === 'ready')?.profile : null);
  readonly evaluatedSensors = computed(() => this.store.backend.snapshot()?.ml.devices.filter(item => item.status === 'ready').length ?? 0);
  readonly connectedWorkers = computed(() => new Set(this.store.onlineDevices().flatMap(device => device.workerId ? [device.workerId] : [])).size);
  readonly recentAlerts = computed(() => this.store.openAlerts().slice(0, 5));
  readonly recentEvents = computed(() => this.store.events().slice(0, 7));
  readonly evacuationLevels = computed(() => Object.keys(this.store.sim().evacuation).map(Number));

  readonly status = computed(() => {
    if (this.store.external() && (this.store.backend.status() !== 'online' || !this.store.onlineDevices().length)) {
      return { tone: 'warn', title: 'Sin telemetría actual', text: this.store.backend.message() + ' · esperando lecturas de dispositivos.' };
    }
    const open = this.store.openAlerts().length;
    const critical = this.store.criticalAlerts().length;
    const evacuation = this.evacuationLevels().length;
    if (evacuation) {
      return {
        tone: 'danger',
        title: 'Evacuación en curso',
        text: 'Se detectó una sustancia no identificada. El personal del nivel afectado se dirige a la salida; no autorice el reingreso hasta confirmar la condición segura.',
      };
    }
    if (critical) {
      return {
        tone: 'danger',
        title: `${critical} alerta(s) crítica(s)`,
        text: 'Hay condiciones que superan el umbral crítico. Priorice la atención y registre las acciones en cada alerta.',
      };
    }
    if (open) {
      return {
        tone: 'warn',
        title: `${open} alerta(s) activa(s)`,
        text: 'El sistema mantiene condiciones en seguimiento. Revise las alertas reconocidas y confirme si el riesgo se normalizó.',
      };
    }
    return {
      tone: 'info',
      title: 'Operación sin alertas activas',
      text: this.store.external() ? 'Lecturas recibidas por MQTT y sincronizadas con el servidor.' : 'Datos generados por el simulador local.',
    };
  });

  readonly predictions = computed<MlPrediction[]>(() => {
    if (!this.store.config().mlEnabled) return [];
    if (this.store.external()) {
      if (this.store.backend.status() !== 'online') return [];
      return this.zoneMl().flatMap((item) => item.predictions).filter((item) => item.horizonMin === 15).slice(0, 3);
    }
    const zone = this.selectedZone();
    if (!zone) return [];
    const history = this.store
      .readings()
      .filter((row) => row.zoneId === zone.id)
      .slice(-40)
      .map((row) => ({
        ts: row.ts,
        o2: row.o2,
        co: row.co,
        h2s: row.h2s,
        lel: row.lel,
        co2: row.co2,
        no2: row.no2,
        temp: row.temp,
        hum: row.hum,
      }));
    const local = this.ml.scoreLocal(
      'FIX-' + zone.id,
      null,
      zone.id,
      history,
      zone.reading,
      this.store.config(),
    );
    return (this.remotePredictions() ?? local).slice().sort((a, b) => b.probability - a.probability).slice(0, 3);
  });

  constructor() {
    effect(() => {
      const zone = this.mappedZoneId();
      if (zone && this.store.zone(zone)) untracked(() => this.selectZone(zone));
    });
  }

  chooseMapZone(event: Event): void {
    this.mapDeviceId.set('');
    this.selectZone((event.target as HTMLSelectElement).value);
  }

  selectZone(id: string): void {
    this.selectedZoneId.set(id);
    this.selectedWorkerId.set(null);
    this.remotePredictions.set(null);
    const zone = this.store.zone(id);
    if (zone) this.mapLevel.set(zone.level);
  }

  selectWorker(id: string): void {
    const worker = this.store.worker(id);
    if (!worker) return;
    this.selectZone(worker.zoneId);
    this.selectedWorkerId.set(id);
  }

  toggleGuide(): void {
    this.guideOpen.update((open) => !open);
  }

  zoneWorkers(zoneId: string) {
    return this.store.zoneWorkers(zoneId);
  }

  riskLabel(level: RiskLevel): string {
    return riskLabel(level);
  }

  riskBadge(level: RiskLevel): string {
    return level === 2 ? 'badge-critical' : level === 1 ? 'badge-warn' : level === -1 ? 'badge-off' : 'badge-ok';
  }

  gasColor(level: RiskLevel): string {
    return level === 2 ? 'var(--color-accent)' : level === 1 ? 'var(--color-warn)' : level === -1 ? 'var(--color-neutral-500)' : 'var(--color-ok)';
  }

  gasBar(key: 'o2' | 'co' | 'h2s' | 'lel' | 'co2' | 'no2', value: number | null): string {
    if (value === null) return '0';
    const meta = this.store.gasMeta(key);
    const max = Math.max(meta.critical * 1.25, 1);
    if (key === 'o2') {
      return String(Math.max(2, Math.min(100, ((22 - value) / (22 - 15)) * 100)));
    }
    return String(Math.max(2, Math.min(100, (value / max) * 100)));
  }

  gasName(gas: string): string {
    return gas === 'co2' ? 'CO₂' : gas === 'h2s' ? 'H₂S' : gas === 'o2' ? 'O₂' : 'CO';
  }

  alertDot(priority: number): string {
    return priority === 2 ? 'dot-critical' : priority === 1 ? 'dot-warn' : 'dot-primary';
  }

  alertBadge(priority: number): string {
    return priority === 2 ? 'badge-critical' : priority === 1 ? 'badge-warn' : 'badge-info';
  }

  priorityLabel(priority: number): string {
    return ['Informativa', 'Advertencia', 'Crítica'][priority] ?? 'Evento';
  }

  eventColor(type: string): string {
    if (type === 'alerta' || type === 'sos') return 'var(--color-accent)';
    if (type === 'supervisor') return 'var(--ms-primary)';
    if (type === 'ubicacion') return 'var(--color-warn)';
    return 'var(--color-ok)';
  }

  formatTime = formatTime;
  ago = timeAgo;

  async refreshRemote(): Promise<void> {
    if (!this.store.config().mlEnabled) {
      this.store.toast('La predicción está desactivada en Configuración.', 1);
      return;
    }
    const zone = this.selectedZone();
    if (!zone) return;
    if (this.store.external()) {
      const device = this.store.devices().find((item) => item.zoneId === zone.id && item.kind === 'fixed')
        ?? this.store.devices().find((item) => item.zoneId === zone.id);
      if (!device) { this.store.toast('No hay dispositivo registrado en esta zona.', 1); return; }
      const result = await this.ml.predictDevice(device.id, zone.id, this.store.config().mlEndpoint);
      this.store.toast(result?.status === 'ready' ? 'Inferencia completada.' : result?.reason ?? 'API no disponible.', result?.status === 'ready' ? 0 : 1);
      return;
    }
    const history = this.store
      .readings()
      .filter((row) => row.zoneId === zone.id)
      .slice(-40)
      .map((row) => ({ ts: row.ts, o2: row.o2, co: row.co, h2s: row.h2s, lel: row.lel, co2: row.co2, no2: row.no2, temp: row.temp, hum: row.hum }));
    const result = await this.ml.predictRemote('FIX-' + zone.id, zone.id, history, this.store.config().mlEndpoint);
    if (this.selectedZoneId() !== zone.id) return;
    if (result) {
      this.remotePredictions.set(result);
      this.store.toast('Predicción recibida desde la API de IA.', 0);
    } else {
      this.remotePredictions.set(null);
      this.store.toast('API de IA no disponible; se mantiene el modelo local de respaldo.', 1);
    }
  }

  endEvacuation(): void {
    for (const level of this.evacuationLevels()) this.store.endEvacuation(level);
  }

  openAlerts(): void {
    void this.router.navigate(['/alertas']);
  }

  openAlert(id: string): void {
    void this.router.navigate(['/alertas'], { queryParams: { alert: id } });
  }

  openWorkers(): void {
    void this.router.navigate(['/trabajadores']);
  }

  openEnvironment(zoneId?: string): void {
    void this.router.navigate(['/ambiente'], zoneId ? { queryParams: { zone: zoneId } } : {});
  }

  openDevices(): void {
    void this.router.navigate(['/dispositivos']);
  }

  openHistory(zone?: string): void {
    void this.router.navigate(['/historial'], zone ? { queryParams: { zone } } : {});
  }

  openZoneReports(zone: string): void {
    void this.router.navigate(['/reportes-ia'], { queryParams: { zone } });
  }

  protected readonly gasValue = gasValue;
}
