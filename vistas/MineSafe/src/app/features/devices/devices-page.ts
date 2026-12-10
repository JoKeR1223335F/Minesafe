import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MineStore } from '../../core/mine-store';
import { Device, GasKey, RiskLevel, Worker } from '../../core/models';
import { timeAgo } from '../../core/format';
import { deviceOrigin, isProteusLab, positionOrigin, validPosition } from '../../core/marcona';
import { Icon } from '../../shared/icon';
import { Drawer } from '../../shared/drawer';
import { Modal } from '../../shared/modal';

const MODELS = ['Detector multigás MQTT', 'MSC-G4 Multigás (simulado)', 'MSC-G4 Pro Multigás (simulado)'];
const SENSOR_LABELS: Array<{ key: GasKey; label: string }> = [
  { key: 'o2', label: 'O₂' },
  { key: 'co', label: 'CO' },
  { key: 'h2s', label: 'H₂S' },
  { key: 'lel', label: 'LEL' },
];

@Component({
  selector: 'app-devices-page',
  imports: [Icon, Drawer, Modal, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div class="page-head-main">
        <h1>Dispositivos IoT</h1>
        <div class="page-desc">
          Detectores portátiles y sensores fijos, comunicación MQTT, lecturas y mantenimiento.
        </div>
      </div>
      <div class="page-actions">
        <a class="btn btn-secondary" routerLink="/reportes-ia">Resultados de algoritmos</a>
        <button class="btn btn-secondary" type="button" (click)="exportCsv()">
          <app-icon name="download" [size]="15" /> Exportar
        </button>
        <button class="btn btn-primary" type="button" (click)="openNewDevice()" [disabled]="!store.canWrite()">
          <app-icon name="plus" [size]="15" /> Registrar dispositivo
        </button>
      </div>
    </div>

    <div class="grid grid-4 mb-4">
      <div class="kpi">
        <div class="kpi-label">Dispositivos</div>
        <div class="kpi-value">{{ store.devices().length }}</div>
        <div class="kpi-sub">{{ assignedCount() }} asignados · {{ store.devices().length - assignedCount() }} libres</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">En línea</div>
        <div class="kpi-value">{{ store.onlineDevices().length }}</div>
        <div class="kpi-sub">{{ offlineCount() }} sin comunicación</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Batería baja</div>
        <div class="kpi-value" [style.color]="lowBattery() ? 'var(--color-accent)' : 'var(--color-ok)'">{{ lowBattery() }}</div>
        <div class="kpi-sub">umbral {{ store.config().batteryWarning }} %</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Con novedad</div>
        <div class="kpi-value">{{ faultyCount() }}</div>
        <div class="kpi-sub">fallos de sensor o mantenimiento</div>
      </div>
    </div>

    <section class="card">
      <div class="card-head">
        <h3>Inventario de monitores</h3>
        <div class="topbar-spacer"></div>
        <button class="chip" type="button" [class.on]="proteusOnly()" [attr.aria-pressed]="proteusOnly()"
          (click)="proteusOnly.set(!proteusOnly())">Proteus · {{ proteusCount() }}</button>
        <input class="input" style="max-width: 230px" type="search" placeholder="Buscar ID, serie, modelo…" [value]="search()" (input)="search.set(value($event))" />
        <select class="input" style="width: auto" [value]="statusFilter()" (change)="statusFilter.set(value($event))">
          <option value="" [selected]="statusFilter() === ''">Todos los estados</option>
          <option value="online" [selected]="statusFilter() === 'online'">En línea</option>
          <option value="offline" [selected]="statusFilter() === 'offline'">Sin comunicación</option>
          <option value="low" [selected]="statusFilter() === 'low'">Batería baja</option>
          <option value="fault" [selected]="statusFilter() === 'fault'">Fallo de sensor</option>
          <option value="inactive" [selected]="statusFilter() === 'inactive'">Fuera de servicio</option>
        </select>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Dispositivo</th>
              <th>Modelo</th>
              <th>Trabajador</th>
              <th>Estado</th>
              <th>Batería</th>
              <th>Señal</th>
              <th>Última comunicación</th>
              <th class="text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            @for (device of filtered(); track device.id) {
              <tr class="clickable" (click)="openDevice(device.id)">
                <td>
                  <b class="mono">{{ device.id }}</b>
                  <span class="tiny muted" style="display: block">{{ device.serial }}</span>
                </td>
                <td>
                  {{ device.model }}
                  <span class="tiny muted" style="display: block">{{ device.kind === 'fixed' ? 'Sensor fijo' : 'Portátil' }}</span>
                  @if (device.source || device.id === 'GAS-DETECTOR-001') {
                    <span class="tiny muted" style="display: block">{{ deviceOrigin(device) }}</span>
                  }
                </td>
                <td>
                  @if (store.deviceWorker(device); as worker) {
                    <span>{{ worker.name }}</span>
                    <span class="tiny muted" style="display: block">{{ worker.id }} · {{ device.workerId }}</span>
                  } @else {
                    <span class="dash">Sin asignar</span>
                  }
                </td>
                <td><span class="badge" [class]="statusClass(device)">{{ store.deviceStatus(device).label }}</span></td>
                <td>
                  <div class="row gap-1">
                    <b>{{ store.formatNumber(device.battery) }} %</b>
                    <div class="bar-track" style="width: 58px">
                      <div class="bar-fill" [style.width]="(device.battery ?? 0) + '%'" [style.background]="device.battery !== null && device.battery < 20 ? 'var(--color-accent)' : 'var(--color-ok)'"></div>
                    </div>
                  </div>
                </td>
                <td>{{ store.formatNumber(device.signal) }} %</td>
                <td>{{ ago(device.lastSeen) }}</td>
                <td class="text-right">
                  <div class="table-actions">
                    <button class="btn btn-ghost btn-sm" type="button" (click)="openDevice(device.id); $event.stopPropagation()">Abrir</button>
                  </div>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="8"><div class="empty">No hay dispositivos que coincidan con los filtros.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
      <div class="row between mt-3 small muted">
        <span>{{ filtered().length }} de {{ store.devices().length }} dispositivos</span>
        <span>Los monitores del prototipo no son instrumentación certificada para minería real.</span>
      </div>
    </section>

    <app-drawer [open]="!!selected()" [title]="selected()?.id ?? ''" [subtitle]="selected()?.model ?? ''" (closed)="selectedId.set(null)">
      @if (selected(); as device) {
        <div class="row wrap gap-2 mb-4">
          <span class="badge" [class]="statusClass(device)">{{ store.deviceStatus(device).label }}</span>
          <span class="badge badge-outline">{{ device.serial }}</span>
          <span class="badge badge-outline">{{ deviceOrigin(device) }}</span>
          <span class="badge" [class]="device.active ? 'badge-info' : 'badge-off'">{{ device.active ? 'Activo' : 'Fuera de servicio' }}</span>
        </div>

        <div class="grid grid-2">
          <div class="metric-tile">
            <div class="tiny muted">Batería</div>
            <div class="strong">{{ store.formatNumber(device.battery) }} %</div>
            <div class="bar-track mt-1"><div class="bar-fill" [style.width]="(device.battery ?? 0) + '%'" [style.background]="device.battery !== null && device.battery < 20 ? 'var(--color-accent)' : 'var(--color-ok)'"></div></div>
          </div>
          <div class="metric-tile">
            <div class="tiny muted">Señal</div>
            <div class="strong">{{ store.formatNumber(device.signal) }} %</div>
            <div class="bar-track mt-1"><div class="bar-fill" [style.width]="(device.signal ?? 0) + '%'" style="background: var(--ms-primary)"></div></div>
          </div>
        </div>

        <h4 class="mt-5 mb-2">Asignación</h4>
        @if (store.deviceWorker(device); as worker) {
          <div class="metric-tile">
            <div class="row between wrap gap-2">
              <div>
                <b>{{ worker.name }}</b>
                <div class="tiny muted">{{ worker.id }} · {{ worker.zoneId }} · {{ worker.cargo }}</div>
              </div>
              <button class="btn btn-secondary btn-sm" type="button" (click)="goWorker(worker.id)">Ver ficha</button>
            </div>
          </div>
          <div class="row gap-2 mt-2">
            <button class="btn btn-secondary btn-sm" type="button" (click)="store.unassignWorkerDevice(worker.id)" [disabled]="!store.canWrite()">Desasignar</button>
          </div>
        } @else if (device.kind !== 'fixed') {
          <div class="notice mb-2">Dispositivo disponible. Asígnelo a un trabajador para recibir telemetría personal.</div>
          <button class="btn btn-primary btn-sm" type="button" (click)="openAssign(device)" [disabled]="!store.canWrite()">Asignar a trabajador</button>
        }
        @if (store.external()) {
          <div class="field mt-3">
            <label for="device-zone">Zona asignada en el registro</label>
            <select #zoneSelect id="device-zone" class="input" [value]="device.zoneId ?? ''">
              <option value="">Sin zona</option>
              @for (zone of store.zones(); track zone.id) {
                <option [value]="zone.id" [selected]="zone.id === device.zoneId">{{ zone.id }} · {{ zone.name }}</option>
              }
            </select>
            <button class="btn btn-secondary btn-sm mt-2" type="button" [disabled]="!store.canWrite()"
              (click)="store.installDevice(device.id, device.kind ?? 'wearable', zoneSelect.value)">Guardar zona</button>
            <span class="help">La zona del registro identifica una asignación del plano didáctico.</span>
          </div>
        }
        <h4 class="mt-5 mb-2">Ubicación en Marcona</h4>
        @if (device.position; as position) {
          @if (validPosition(position)) {
            <div class="metric-tile">
              <b>{{ positionOrigin(device) }}</b>
              <div class="small">{{ position.latitude.toFixed(6) }}, {{ position.longitude.toFixed(6) }} · WGS 84</div>
              <button class="btn btn-secondary btn-sm mt-2" type="button" (click)="goMap(device.id)">Ver en el mapa</button>
            </div>
          } @else {
            <p class="help">Las coordenadas recibidas no son válidas.</p>
          }
        } @else {
          <p class="help">
            Sin coordenadas reportadas.
            @if (isProteus(device)) { El banco Proteus no mide GPS. }
          </p>
        }

        <h4 class="mt-5 mb-2">{{ store.deviceConnected(device) ? 'Lectura actual' : 'Última lectura · dispositivo sin conexión' }}</h4>
        @if (device.reading) {
          <div class="grid grid-4">
            @for (sensor of SENSOR_LABELS; track sensor.key) {
              <div class="metric-tile">
                <div class="tiny muted">{{ sensor.label }}</div>
                <div class="strong">{{ store.gasValue(sensor.key, device.reading[sensor.key]) }}</div>
                <div class="tiny muted">Umbral {{ store.gasMeta(sensor.key).warning }}</div>
              </div>
            }
          </div>
        } @else {
          <div class="empty">Sin lectura: dispositivo desconectado o sin trabajador asignado.</div>
        }
        @if (device.measurements) {
          <div class="table-wrap mt-3">
            <table class="table">
              <thead><tr><th>Magnitud recibida</th><th>Valor</th><th>Calidad</th></tr></thead>
              <tbody>
                @for (item of measurementRows(device); track item.key) {
                  <tr><td>{{ item.label }}</td><td>{{ store.formatNumber(item.value, 2) }} {{ item.unit }}</td><td>{{ item.quality }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          <div class="help">Origen: {{ device.source }} · reloj: {{ device.timeQuality }}
            · alarma del firmware: {{ device.deviceAlarm ?? '—' }} · tipo: {{ device.kind === 'fixed' ? 'Fijo' : 'Portátil' }}</div>
        }

        <h4 class="mt-5 mb-2">Ficha técnica</h4>
        <div class="info-list">
          <div class="info-row"><span class="k">Modelo</span><span class="v">{{ device.model }}</span></div>
          <div class="info-row"><span class="k">Serie</span><span class="v">{{ device.serial }}</span></div>
          <div class="info-row"><span class="k">Sensores</span><span class="v">{{ sensorList(device) }}</span></div>
          <div class="info-row"><span class="k">Firmware</span><span class="v">{{ store.external() ? 'No reportado' : 'v2.4.0-sim' }}</span></div>
          <div class="info-row"><span class="k">Última comunicación</span><span class="v">{{ ago(device.lastSeen) }}</span></div>
          <div class="info-row"><span class="k">Estado de administración</span><span class="v">{{ device.active ? 'En servicio' : 'Fuera de servicio' }}</span></div>
        </div>

        <h4 class="mt-5 mb-2">Mantenimiento</h4>
        <div class="timeline">
          @for (item of device.maintenance; track item.ts) {
            <div class="timeline-item">
              <span class="timeline-dot"></span>
              <span class="grow">
                <span>{{ item.text }}</span>
                <span class="tiny muted" style="display: block">{{ dateTime(item.ts) }}</span>
              </span>
            </div>
          }
        </div>

        <div class="row gap-2 mt-4">
          <button class="btn btn-secondary btn-sm" type="button" (click)="openMaintenance(device)" [disabled]="!store.canWrite()">Registrar mantenimiento</button>
          <button class="btn btn-secondary btn-sm" type="button" (click)="store.toggleDevice(device.id)" [disabled]="!store.canWrite()">
            {{ device.active ? 'Desactivar' : 'Activar' }}
          </button>
        </div>
      }
    </app-drawer>

    <app-modal [open]="newOpen()" title="Registrar dispositivo" subtitle="Alta en el inventario" (closed)="newOpen.set(false)">
      <div class="stack gap-3">
        @if (formError()) { <div class="form-error">{{ formError() }}</div> }
        <div class="field">
          <label for="device-model">Modelo</label>
          <select id="device-model" class="input" [value]="newModel()" (change)="newModel.set(value($event))">
            @for (model of models; track model) { <option [value]="model" [selected]="newModel() === model">{{ model }}</option> }
          </select>
        </div>
        <div class="field">
          <label for="device-serial">{{ store.external() ? 'Identificador MQTT / serie (device_id o sensor_id)' : 'Número de serie' }}</label>
          <input id="device-serial" class="input" [value]="newSerial()" (input)="newSerial.set(value($event))" placeholder="SN-MSC-…" />
        </div>
        @if (store.external()) {
          <div class="field">
            <label for="device-kind">Tipo de dispositivo</label>
            <select #kindSelect id="device-kind" class="input" (change)="setKind(kindSelect.value)">
              <option value="wearable">Portátil</option><option value="fixed">Sensor fijo</option>
            </select>
          </div>
          <div class="field">
            <label for="device-new-zone">Zona de instalación</label>
            <select id="device-new-zone" class="input" [value]="newZone()" (change)="newZone.set(value($event))">
              <option value="">Sin asignar</option>
              @for (zone of store.zones(); track zone.id) { <option [value]="zone.id">{{ zone.id }} · {{ zone.name }}</option> }
            </select>
          </div>
        }
        <div class="field">
          <label>Sensores incluidos</label>
          <div class="row wrap gap-3">
            @for (sensor of SENSOR_LABELS; track sensor.key) {
              <label class="check">
                <input type="checkbox" [checked]="newSensors().includes(sensor.key)" (change)="toggleSensor(sensor.key, $event)" />
                {{ sensor.label }}
              </label>
            }
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-secondary" type="button" (click)="newOpen.set(false)">Cancelar</button>
          <button class="btn btn-primary" type="button" (click)="submitDevice()">Registrar</button>
        </div>
      </div>
    </app-modal>

    <app-modal [open]="maintenanceOpen()" title="Registrar mantenimiento" [subtitle]="selected()?.id ?? ''" (closed)="maintenanceOpen.set(false)">
      <div class="stack gap-3">
        @if (maintenanceError()) { <div class="form-error">{{ maintenanceError() }}</div> }
        <div class="field">
          <label for="maintenance-text">Descripción del mantenimiento</label>
          <textarea id="maintenance-text" class="input" [value]="maintenanceText()" (input)="maintenanceText.set(value($event))" placeholder="Calibración, cambio de sensor, limpieza…"></textarea>
        </div>
        <div class="notice">{{ store.external() ? 'El registro se guarda en el servidor con fecha y descripción.' : 'El mantenimiento de demostración repone la batería al 95 %.' }}</div>
        <div class="modal-actions">
          <button class="btn btn-secondary" type="button" (click)="maintenanceOpen.set(false)">Cancelar</button>
          <button class="btn btn-primary" type="button" (click)="submitMaintenance()">Guardar</button>
        </div>
      </div>
    </app-modal>

    <app-modal [open]="assignOpen()" title="Asignar dispositivo" subtitle="Trabajadores activos" (closed)="assignOpen.set(false)">
      <div class="stack gap-3">
        @if (assignError()) { <div class="form-error">{{ assignError() }}</div> }
        <div class="field">
          <label for="assign-worker">Trabajador</label>
          <select id="assign-worker" class="input" [value]="assignWorkerId()" (change)="assignWorkerId.set(value($event))">
            @for (worker of activeWorkers(); track worker.id) {
              <option [value]="worker.id" [selected]="assignWorkerId() === worker.id">{{ worker.id }} · {{ worker.name }}</option>
            }
          </select>
        </div>
        <div class="notice notice-warn">Si el trabajador ya tiene un monitor, el anterior queda sin asignar.</div>
        <div class="modal-actions">
          <button class="btn btn-secondary" type="button" (click)="assignOpen.set(false)">Cancelar</button>
          <button class="btn btn-primary" type="button" (click)="submitAssign()">Asignar</button>
        </div>
      </div>
    </app-modal>
  `,
})
export class DevicesPage {
  readonly store = inject(MineStore);
  private readonly router = inject(Router);

  readonly models = MODELS;
  readonly SENSOR_LABELS = SENSOR_LABELS;
  readonly Math = Math;

  readonly search = signal('');
  readonly statusFilter = signal('');
  readonly proteusOnly = signal(false);
  readonly selectedId = signal<string | null>(null);
  readonly newOpen = signal(false);
  readonly newModel = signal(MODELS[0]);
  readonly newSerial = signal('');
  readonly newSensors = signal<GasKey[]>(['o2', 'co', 'h2s', 'lel']);
  readonly newKind = signal<'wearable' | 'fixed'>('wearable');
  readonly newZone = signal('');
  readonly formError = signal('');
  readonly maintenanceOpen = signal(false);
  readonly maintenanceText = signal('');
  readonly maintenanceError = signal('');
  readonly assignOpen = signal(false);
  readonly assignWorkerId = signal('');
  readonly assignError = signal('');

  readonly selected = computed(() => this.store.device(this.selectedId()));
  readonly assignedCount = computed(() => this.store.devices().filter((device) => !!device.workerId).length);
  readonly offlineCount = computed(() => this.store.devices().filter((device) => !this.store.deviceConnected(device)).length);
  readonly lowBattery = computed(() => this.store.devices().filter((device) => device.battery !== null && device.battery < this.store.config().batteryWarning).length);
  readonly faultyCount = computed(
    () => this.store.devices().filter((device) => Object.values(device.faults).some(Boolean) || !device.active).length,
  );
  readonly activeWorkers = computed(() => this.store.workers().filter((worker) => worker.status === 'Activo'));
  readonly proteusCount = computed(() => this.store.devices().filter((device) => this.isProteus(device)).length);
  readonly deviceOrigin = deviceOrigin;
  readonly positionOrigin = positionOrigin;
  readonly validPosition = validPosition;

  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    const filter = this.statusFilter();
    return this.store.devices().filter((device) => {
      if (this.proteusOnly() && !this.isProteus(device)) return false;
      if (filter === 'online' && !this.store.deviceConnected(device)) return false;
      if (filter === 'offline' && this.store.deviceConnected(device)) return false;
      if (filter === 'low' && (device.battery === null || device.battery >= this.store.config().batteryWarning)) return false;
      if (filter === 'fault' && !Object.values(device.faults).some(Boolean)) return false;
      if (filter === 'inactive' && device.active) return false;
      if (!query) return true;
      const worker = this.store.deviceWorker(device);
      return [device.id, device.serial, device.model, worker?.name ?? '', worker?.id ?? ''].join(' ').toLowerCase().includes(query);
    });
  });

  value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  openDevice(id: string): void {
    this.selectedId.set(id);
  }

  goMap(id: string): void {
    void this.router.navigate(['/inicio'], { queryParams: { device: id } });
  }

  isProteus(device: Device): boolean {
    return device.source === 'PROTEUS' || isProteusLab(device) || device.id === 'GAS-DETECTOR-001';
  }

  openNewDevice(): void {
    if (!this.store.canWrite()) return;
    this.formError.set('');
    this.newSerial.set('SN-MSC-' + (2_400_000 + this.store.devices().length * 131 + 7));
    this.newOpen.set(true);
  }

  toggleSensor(key: GasKey, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.newSensors.update((sensors) => (checked ? [...new Set([...sensors, key])] : sensors.filter((sensor) => sensor !== key)));
  }

  async submitDevice(): Promise<void> {
    const error = await this.store.addDevice(this.newModel(), this.newSerial(), this.newSensors(), this.newKind(), this.newZone() || null);
    if (error) {
      this.formError.set(error);
      return;
    }
    this.newOpen.set(false);
  }

  openMaintenance(device: Device): void {
    this.maintenanceText.set('');
    this.maintenanceError.set('');
    this.maintenanceOpen.set(true);
  }

  async submitMaintenance(): Promise<void> {
    const device = this.selected();
    if (!device) return;
    const error = await this.store.registerMaintenance(device.id, this.maintenanceText());
    if (error) {
      this.maintenanceError.set(error);
      return;
    }
    this.maintenanceOpen.set(false);
  }

  openAssign(device: Device): void {
    this.assignError.set('');
    this.assignWorkerId.set(this.activeWorkers()[0]?.id ?? '');
    this.assignOpen.set(true);
  }

  async submitAssign(): Promise<void> {
    const device = this.selected();
    if (!device) return;
    const error = await this.store.assignDevice(this.assignWorkerId(), device.id);
    if (error) {
      this.assignError.set(error);
      return;
    }
    this.assignOpen.set(false);
  }

  goWorker(workerId: string): void {
    void this.router.navigate(['/trabajadores'], { queryParams: { worker: workerId } });
  }

  sensorList(device: Device): string {
    return device.sensors.map((sensor) => SENSOR_LABELS.find((item) => item.key === sensor)?.label ?? sensor).join(' · ');
  }

  setKind(value: string): void {
    this.newKind.set(value === 'fixed' ? 'fixed' : 'wearable');
  }

  measurementRows(device: Device) {
    const labels: Record<string, string> = { o2: 'O₂', co: 'CO', h2s: 'H₂S', lel: 'LEL', co2: 'CO₂',
      no2: 'NO₂', gas_temperature: 'Temperatura del gas', ambient_temperature: 'Temperatura ambiental',
      heart_rate: 'Frecuencia cardíaca', humidity: 'Humedad', ch4: 'CH₄ (%vol)',
      pm25: 'Material particulado PM₂.₅', noise: 'Ruido', battery: 'Batería' };
    return Object.entries(device.measurements ?? {}).map(([key, value]) => ({ key, label: labels[key] ?? key, ...value }));
  }

  statusClass(device: Device): string {
    const level = this.store.deviceStatus(device).level;
    return level === 0 ? 'badge-ok' : level === 1 ? 'badge-warn' : 'badge-off';
  }

  ago = timeAgo;

  dateTime(ts: number): string {
    return new Date(ts).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
  }

  exportCsv(): void {
    const headers = ['ID', 'Serie', 'Modelo', 'Trabajador', 'Zona', 'Estado', 'Batería %', 'Señal %', 'Última comunicación', 'Sensores'];
    const rows = this.filtered().map((device) => {
      const worker = this.store.deviceWorker(device);
      return [
        device.id,
        device.serial,
        device.model,
        worker?.name ?? '',
        worker?.zoneId ?? '',
        this.store.deviceStatus(device).label,
        this.store.formatNumber(device.battery),
        device.signal,
        this.dateTime(device.lastSeen),
        this.sensorList(device),
      ];
    });
    const csv = [headers, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'minesafe-dispositivos.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }
}
