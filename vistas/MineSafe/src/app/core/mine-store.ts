import { Injectable, OnDestroy, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  Alert,
  AlertPriority,
  AlertStatus,
  AlertType,
  Device,
  EvacuationRoute,
  GasKey,
  GasMeta,
  GasReading,
  MineConfig,
  MineEvent,
  MapPoint,
  Level,
  Notification,
  Refuge,
  RiskLevel,
  SimState,
  StoredReading,
  Toast,
  Worker,
  Zone,
  BackendSnapshot,
  NumericReading,
} from './models';
import { BackendService } from './backend.service';
import {
  GAS_META,
  GAS_ORDER,
  PERSONAL_GASES,
  cloneReading,
  normalReading,
  seedAlerts,
  seedConfig,
  seedDevices,
  seedEvents,
  seedProteusFleet,
  seedReadings,
  seedWorkers,
  seedZones,
} from './seed';
import { clamp, riskLabel } from './format';
import { seedRefuges, seedRoutes, validMapPoint } from './map-layout';

const STORAGE_KEY = 'minesafe.cloud.v3';
const STATE_VERSION = 3;

export interface MineState {
  version: number;
  proteusFleetSeeded?: boolean;
  tick: number;
  zones: Zone[];
  workers: Worker[];
  devices: Device[];
  alerts: Alert[];
  events: MineEvent[];
  readings: StoredReading[];
  notifications: Notification[];
  routes: EvacuationRoute[];
  refuges: Refuge[];
  config: MineConfig;
  sim: SimState;
}

export interface NewWorkerInput {
  area?: string;
  code?: string;
  name: string;
  dni: string;
  cargo: string;
  contractor: string;
  shift: Worker['shift'];
  zoneId: string;
  certs: string[];
  emergencyName: string;
  emergencyPhone: string;
  blood: string;
  allergies: string;
}

export interface ScenarioOptions {
  scenario: number;
  zoneId: string;
  gas: GasKey;
  workerId: string;
}

function createInitialState(): MineState {
  const now = Date.now();
  const zones = seedZones(now);
  const workers = seedWorkers(now, zones);
  const devices = seedDevices(now, workers);
  const alerts = seedAlerts(now, workers);
  const events = seedEvents(now, alerts, workers);
  const proteus = seedProteusFleet(now, zones);
  const readings = seedReadings(now, zones);
  const config = seedConfig();
  const sim: SimState = {
    state: 'running',
    interval: 2200,
    speed: 1,
    movement: true,
    loss: 2,
    drain: 1,
    baseO2: 20.9,
    baseCO: 4,
    tick: 0,
    scenario: null,
    scenarioZone: null,
    scenarioGas: 'co',
    scenarioWorker: null,
    scenarioUntil: 0,
    evacuation: {},
  };
  return {
    version: STATE_VERSION,
    proteusFleetSeeded: true,
    tick: 0,
    zones,
    workers: [...workers, ...proteus.workers],
    devices: [...devices, ...proteus.devices],
    alerts,
    events,
    readings,
    notifications: [],
    routes: seedRoutes(),
    refuges: seedRefuges(),
    config,
    sim,
  };
}

@Injectable({ providedIn: 'root' })
export class MineStore implements OnDestroy {
  readonly backend = inject(BackendService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly browser = isPlatformBrowser(this.platformId);
  private readonly mine = signal<MineState>(this.restore());
  private timer: ReturnType<typeof setInterval> | null = null;
  private audio: AudioContext | null = null;
  private readonly suppressed = new Map<string, number>();
  private toastSeq = 1;
  private toastTimers = new Set<ReturnType<typeof setTimeout>>();
  private demoBackup: MineState | null = null;
  readonly external = computed(() => this.mine().config.telemetryMode !== 'simulador');

  readonly state = this.mine.asReadonly();
  readonly toasts = signal<Toast[]>([]);

  // Las vistas leen estos signals en cada ciclo. Se devuelve una referencia
  // nueva para que Angular notifique cambios aunque el simulador mute los
  // objetos anidados y solo reemplace el estado superior.
  readonly zones = computed(() => [...this.mine().zones]);
  readonly workers = computed(() => [...this.mine().workers]);
  readonly devices = computed(() => [...this.mine().devices]);
  readonly alerts = computed(() => [...this.mine().alerts].sort((a, b) => b.ts - a.ts));
  readonly events = computed(() => [...this.mine().events].sort((a, b) => b.ts - a.ts));
  readonly readings = computed(() => [...this.mine().readings]);
  readonly notifications = computed(() => [...this.mine().notifications].sort((a, b) => b.ts - a.ts));
  readonly routes = computed(() => [...this.mine().routes]);
  readonly refuges = computed(() => [...this.mine().refuges]);
  readonly config = computed<MineConfig>(() => {
    const config = this.mine().config;
    return {
      ...config,
      thresholds: {
        o2: { ...config.thresholds.o2 },
        co: { ...config.thresholds.co },
        h2s: { ...config.thresholds.h2s },
        lel: { ...config.thresholds.lel },
        co2: { ...config.thresholds.co2 },
        no2: { ...config.thresholds.no2 },
      },
    };
  });
  readonly sim = computed<SimState>(() => {
    const sim = this.mine().sim;
    return { ...sim, evacuation: { ...sim.evacuation } };
  });

  readonly openAlerts = computed(() => this.alerts().filter((alert) => alert.status !== 'Resuelta'));
  readonly criticalAlerts = computed(() => this.openAlerts().filter((alert) => alert.priority === 2));
  readonly unreadNotifications = computed(() => this.notifications().filter((item) => !item.read).length);
  readonly workersOnSite = computed(() => this.workers().filter((worker) => worker.status === 'Activo'));
  readonly onlineDevices = computed(() => this.devices().filter((device) => this.deviceConnected(device)));
  readonly activeWorkers = computed(() => this.workersOnSite().length);
  readonly criticalZoneCount = computed(
    () => this.zones().filter((zone) => this.zoneRisk(zone) === 2).length,
  );
  readonly warningZoneCount = computed(
    () => this.zones().filter((zone) => this.zoneRisk(zone) === 1).length,
  );

  constructor() {
    if (this.browser) {
      try {
        const connection = JSON.parse(localStorage.getItem(STORAGE_KEY + '.connection') ?? 'null');
        if (connection && ['simulador', 'sse', 'websocket'].includes(connection.telemetryMode)) {
          this.mine().config = { ...this.mine().config, ...connection };
        }
      } catch { /* Preferencias por defecto si la copia está incompleta. */ }
      if (this.external()) this.demoBackup = structuredClone(this.mine());
      this.connectTelemetry();
    }
  }

  ngOnDestroy(): void {
    this.backend.disconnect();
    this.stopTimer();
    for (const timer of this.toastTimers) clearTimeout(timer);
    this.toastTimers.clear();
  }

  // ─────────────────────────── consultas ───────────────────────────

  zone(id: string | null | undefined): Zone | undefined {
    if (!id) return undefined;
    return this.mine().zones.find((zone) => zone.id === id);
  }

  worker(id: string | null | undefined): Worker | undefined {
    if (!id) return undefined;
    return this.mine().workers.find((worker) => worker.id === id);
  }

  device(id: string | null | undefined): Device | undefined {
    if (!id) return undefined;
    return this.mine().devices.find((device) => device.id === id);
  }

  alert(id: string | null | undefined): Alert | undefined {
    if (!id) return undefined;
    return this.mine().alerts.find((alert) => alert.id === id);
  }

  workerDevice(worker: Worker | undefined | null): Device | undefined {
    if (!worker?.deviceId) return undefined;
    return this.device(worker.deviceId);
  }

  gasMeta(key: GasKey): GasMeta {
    const base = GAS_META[key];
    const threshold = this.mine().config.thresholds[key];
    return { ...base, warning: threshold.warning, critical: threshold.critical };
  }

  gasValue(key: GasKey, value: number | null | undefined): string {
    const meta = GAS_META[key];
    if (value === null || value === undefined || Number.isNaN(value)) return '—';
    const digits = key === 'co2' ? 0 : key === 'o2' ? 2 : key === 'h2s' || key === 'no2' ? 2 : 1;
    return Number(value).toFixed(digits) + ' ' + meta.unit;
  }

  gasLevel(key: GasKey, value: number | null | undefined): RiskLevel {
    if (value === null || value === undefined || Number.isNaN(value)) return -1;
    const threshold = this.mine().config.thresholds[key];
    if (key === 'o2') {
      if (value < threshold.critical || value > 25) return 2;
      if (value < threshold.warning || value > 23.5) return 1;
      return 0;
    }
    if (value >= threshold.critical) return 2;
    if (value >= threshold.warning) return 1;
    return 0;
  }

  zoneRisk(zone: Zone): RiskLevel {
    if (this.external() && this.backend.status() !== 'online') return -1;
    if (!zone.monitored) return -1;
    let level: RiskLevel = zone.unknownSubstance ? 2 : -1;
    for (const key of GAS_ORDER) {
      const risk = this.gasLevel(key, zone.reading[key]);
      if (risk === 2) return 2;
      if (risk === 1) level = 1;
      if (risk === 0 && level === -1) level = 0;
    }
    if (zone.reading.o2 !== null && zone.reading.o2 > 23.5) level = Math.max(level, 1) as RiskLevel;
    return level;
  }

  workerRisk(worker: Worker): RiskLevel {
    if (worker.status !== 'Activo') return 0;
    if (worker.evacuated) return 0;
    if (worker.sos) return 2;
    const zone = this.zone(worker.zoneId);
    if (zone && this.zoneRisk(zone) === 2) return 2;
    const device = this.workerDevice(worker);
    if (!device || !this.deviceConnected(device) || !device.reading) return -1;
    let level: RiskLevel = -1;
    for (const key of device.sensors) {
      const risk = this.gasLevel(key, device.reading[key]);
      if (risk === 2) return 2;
      if (risk === 1) level = 1;
      if (risk === 0 && level === -1) level = 0;
    }
    return level;
  }

  riskLabel = riskLabel;

  deviceConnected(device: Device): boolean {
    if (!device.active) return false;
    if (!device.online) return false;
    if (this.external()) return this.backend.status() === 'online';
    const sim = this.mine().sim;
    if (sim.state === 'stopped') return false;
    return sim.tick - device.lastTick <= this.mine().config.staleTicks;
  }

  deviceStatus(device: Device): { label: string; level: RiskLevel } {
    if (!device.active) return { label: 'Fuera de servicio', level: -1 };
    if (!this.deviceConnected(device)) return { label: 'Sin conexión', level: -1 };
    if (Object.values(device.faults).some(Boolean)) return { label: 'Fallo de sensor', level: 1 };
    if (device.reportedStatus === 'degraded' || device.reportedStatus === 'SENSOR_FAULT') {
      return { label: 'Diagnóstico degradado', level: 1 };
    }
    if (device.battery !== null && device.battery < this.mine().config.batteryWarning) return { label: 'Batería baja', level: 1 };
    return { label: 'Operativo', level: 0 };
  }

  isOnSite(worker: Worker | null | undefined): boolean {
    return !!worker && worker.status === 'Activo';
  }

  canWrite(): boolean {
    if (this.external() && this.backend.snapshot()?.operational === false) return false;
    if (this.external() && this.backend.session().required) {
      const role = this.backend.session().user?.role;
      return role === 'Administrador' || role === 'Supervisor';
    }
    return this.mine().config.role !== 'Observador';
  }

  async startSession(username: string, password: string): Promise<void> {
    await this.backend.login(username, password);
    this.connectTelemetry();
  }

  async endSession(): Promise<void> {
    await this.backend.logout();
    this.connectTelemetry();
  }

  async requestSos(workerId: string): Promise<void> {
    await this.backend.command('emergency.sos', { workerId }, this.config().user);
    this.toast('Señal SOS registrada en el servidor.', 2);
  }

  zoneWorkers(zoneId: string): Worker[] {
    return this.mine().workers.filter((worker) => worker.zoneId === zoneId && worker.status === 'Activo');
  }

  deviceWorker(device: Device): Worker | undefined {
    return this.worker(device.workerId);
  }

  gasSeries(zoneId: string, gas: GasKey, limit = 24): Array<{ ts: number; value: number }> {
    return this.mine()
      .readings.filter((row) => row.zoneId === zoneId)
      .slice(-limit)
      .flatMap((row) => row[gas] === null ? [] : [{ ts: row.ts, value: row[gas]! }]);
  }

  alertsInRange(from: number, to: number): Alert[] {
    return this.alerts().filter((alert) => alert.ts >= from && alert.ts <= to);
  }

  readingsInRange(from: number, to: number): StoredReading[] {
    return this.mine().readings.filter((row) => row.ts >= from && row.ts <= to);
  }

  eventLabel(event: MineEvent): string {
    const labels: Record<MineEvent['type'], string> = {
      lectura: 'Lectura',
      ubicacion: 'Ubicación',
      conexion: 'Conexión',
      alerta: 'Alerta',
      sos: 'SOS',
      estado: 'Cambio de estado',
      supervisor: 'Acción supervisor',
    };
    return labels[event.type];
  }

  // ─────────────────────────── simulación ───────────────────────────

  private restore(): MineState {
    if (!this.browser) return createInitialState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const stored = JSON.parse(raw) as Partial<MineState>;
      if (!stored || stored.version !== STATE_VERSION) return createInitialState();
      const base = createInitialState();
      if (!Array.isArray(stored.zones) || !Array.isArray(stored.workers) || !Array.isArray(stored.devices)) {
        return base;
      }
      const config: MineConfig = {
        ...base.config,
        ...(stored.config ?? {}),
        thresholds: { ...base.config.thresholds, ...(stored.config?.thresholds ?? {}) },
      };
      const sim: SimState = {
        ...base.sim,
        ...(stored.sim ?? {}),
        scenarioZone: stored.sim?.scenarioZone ?? null,
        scenarioGas: stored.sim?.scenarioGas ?? 'co',
        scenarioWorker: stored.sim?.scenarioWorker ?? null,
        evacuation: stored.sim?.evacuation ?? {},
        state: stored.sim?.state === 'running' ? 'running' : 'paused',
      };
      const workers = stored.workers;
      const devices = stored.devices.map((device) => ({ ...device, lastTick: device.lastTick ?? 0 }));
      if (!stored.proteusFleetSeeded) {
        const fleet = seedProteusFleet(Date.now(), stored.zones);
        for (const [index, device] of fleet.devices.entries()) {
          const worker = fleet.workers[index];
          if (devices.some((item) => item.id === device.id) || workers.some((item) => item.id === worker.id)) continue;
          devices.push(device);
          workers.push(worker);
        }
      }
      return {
        ...base,
        ...stored,
        version: STATE_VERSION,
        proteusFleetSeeded: true,
        zones: stored.zones,
        workers,
        devices,
        alerts: Array.isArray(stored.alerts) ? stored.alerts : base.alerts,
        events: Array.isArray(stored.events) ? stored.events : base.events,
        readings: Array.isArray(stored.readings) ? stored.readings : base.readings,
        notifications: Array.isArray(stored.notifications) ? stored.notifications : [],
        // Extensión compatible del estado v3: conserva también las listas vacías.
        routes: Array.isArray(stored.routes) ? stored.routes : base.routes,
        refuges: Array.isArray(stored.refuges) ? stored.refuges : base.refuges,
        config,
        sim,
      };
    } catch {
      return createInitialState();
    }
  }

  private persist(): void {
    if (!this.browser) return;
    try {
      const state = this.mine();
      // El último estado externo tiene su propia caché; conserva la demo local.
      localStorage.setItem(this.external() ? STORAGE_KEY + '.backend' : STORAGE_KEY, JSON.stringify(state));
      localStorage.setItem(STORAGE_KEY + '.connection', JSON.stringify({
        telemetryMode: state.config.telemetryMode, telemetryEndpoint: state.config.telemetryEndpoint,
        mlEndpoint: state.config.mlEndpoint,
      }));
    } catch {
      // El tablero sigue operando en memoria si el almacenamiento está lleno.
    }
  }

  private commit(): void {
    this.mine.set({ ...this.mine() });
  }

  private restartTimer(): void {
    this.stopTimer();
    if (!this.browser || this.external()) return;
    const sim = this.mine().sim;
    if (sim.state !== 'running') return;
    const delay = Math.max(250, sim.interval / Math.max(0.25, sim.speed));
    this.timer = setInterval(() => this.tick(), delay);
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private tick(): void {
    if (this.external()) return;
    const state = this.mine();
    if (state.sim.state !== 'running') return;
    state.tick++;
    this.suppressed.forEach((until, key) => {
      if (state.tick >= until) this.suppressed.delete(key);
    });
    this.advanceScenario(state);
    this.evolveZones(state);
    this.evolveWorkers(state);
    this.evolveDevices(state);
    if (state.tick % 5 === 0) this.appendReadings(state);
    this.evaluateRules(state);
    if (state.tick % 10 === 0) this.persist();
    this.mine.set({ ...state });
  }

  setSimulationState(next: SimState['state']): void {
    if (this.external()) return;
    const state = this.mine();
    state.sim.state = next;
    this.addEvent(state, 'estado', `Simulación ${next === 'running' ? 'iniciada o reanudada' : next === 'paused' ? 'pausada' : 'detenida'}`, {});
    this.logAudit(`Simulación ${next === 'running' ? 'iniciada' : next === 'paused' ? 'pausada' : 'detenida'}`);
    this.commit();
    this.restartTimer();
    this.persist();
  }

  toggleSimulation(): void {
    this.setSimulationState(this.mine().sim.state === 'running' ? 'paused' : 'running');
  }

  setSimulationSpeed(speed: number): void {
    this.mine().sim.speed = clamp(speed, 0.5, 8);
    this.restartTimer();
    this.commit();
    this.persist();
  }

  setSimulationInterval(interval: number): void {
    this.mine().sim.interval = clamp(interval, 500, 10_000);
    this.restartTimer();
    this.commit();
    this.persist();
  }

  setSimulationOption(key: 'movement' | 'drain' | 'loss', value: boolean | number): void {
    const sim = this.mine().sim;
    if (key === 'movement') sim.movement = Boolean(value);
    if (key === 'drain') sim.drain = clamp(Number(value), 0.25, 10);
    if (key === 'loss') sim.loss = clamp(Number(value), 0, 40);
    this.commit();
    this.persist();
  }

  setBaseO2(value: number): void {
    this.mine().sim.baseO2 = clamp(value, 18, 21.5);
    this.commit();
    this.persist();
  }

  setBaseCO(value: number): void {
    this.mine().sim.baseCO = clamp(value, 0, 20);
    this.commit();
    this.persist();
  }

  runScenario(options: ScenarioOptions): void {
    if (this.external()) { this.toast('Active el simulador local en Configuración para ejecutar escenarios.', 1); return; }
    if (!this.canWrite()) {
      this.toast('El rol Observador es de solo lectura.', 1);
      return;
    }
    const state = this.mine();
    const sim = state.sim;
    const zone = this.zone(options.zoneId) ?? state.zones[0];
    const worker = this.worker(options.workerId) ?? state.workers[0];
    const device = this.workerDevice(worker);
    this.clearScenarioEffects(state);
    sim.scenario = options.scenario;
    sim.scenarioZone = zone.id;
    sim.scenarioGas = options.gas;
    sim.scenarioWorker = worker.id;
    sim.scenarioUntil = state.tick + 90;
    sim.state = 'running';
    const names = [
      '',
      'Operación normal',
      'Concentración peligrosa de gases',
      'Emergencia SOS',
      'Pérdida de comunicación',
      'Batería baja',
      'Fallo de sensor',
      'Desplazamiento de trabajador',
      'Sustancia desconocida (evacuación)',
    ];
    if (options.scenario === 3) {
      worker.sos = true;
      this.addEvent(state, 'sos', `SOS activado por ${worker.id} en ${worker.zoneId}`, {
        workerId: worker.id,
        deviceId: worker.deviceId,
        zoneId: worker.zoneId,
        priority: 2,
      });
    }
    if (options.scenario === 4 && device) {
      device.online = false;
      device.lastTick = state.tick - state.config.staleTicks - 1;
    }
    if (options.scenario === 5 && device) {
      device.battery = 14;
      device.sensors = [...device.sensors];
    }
    if (options.scenario === 6 && device) {
      const key: GasKey = PERSONAL_GASES.includes(options.gas) ? options.gas : 'co';
      device.faults = { [key]: true };
      device.sensors = [...device.sensors];
    }
    if (options.scenario === 7) {
      const targetZone = state.zones.find(
        (candidate) => candidate.level === zone.level && candidate.id !== zone.id && !candidate.restricted,
      );
      if (targetZone) {
        worker.target = {
          x: targetZone.x + targetZone.w / 2,
          y: targetZone.y + targetZone.h / 2,
        };
      }
    }
    if (options.scenario === 8) {
      zone.unknownSubstance = true;
      sim.scenarioUntil = 0;
      this.startEvacuation(state, zone);
    }
    this.addEvent(state, 'estado', `Escenario ejecutado: ${names[options.scenario] ?? options.scenario}`, {
      zoneId: zone.id,
      workerId: worker.id,
      deviceId: worker.deviceId,
    });
    this.logAudit('Ejecutar escenario', `${options.scenario} · ${zone.id}`);
    this.toast(`Escenario activo: ${names[options.scenario] ?? options.scenario}`, options.scenario >= 3 ? 2 : 1);
    this.commit();
    this.restartTimer();
    this.persist();
  }

  clearScenario(): void {
    if (this.external()) return;
    const state = this.mine();
    this.clearScenarioEffects(state);
    state.sim.scenario = null;
    state.sim.scenarioUntil = 0;
    state.sim.evacuation = {};
    state.workers.forEach((worker) => {
      worker.sos = false;
      worker.evac = false;
      worker.evacuated = false;
      worker.still = 0;
    });
    this.addEvent(state, 'estado', 'Escenario de simulación finalizado', {});
    this.logAudit('Finalizar escenario');
    this.toast('Escenario finalizado. Las alertas permanecen abiertas para su gestión.', 0);
    this.commit();
    this.persist();
  }

  private clearScenarioEffects(state: MineState): void {
    state.zones.forEach((zone) => {
      zone.unknownSubstance = false;
    });
    state.workers.forEach((worker) => {
      worker.sos = false;
      worker.target = null;
    });
    state.devices.forEach((device) => {
      device.online = true;
      device.faults = {};
      if (device.battery !== null && device.battery < 20) device.battery = 82;
    });
  }

  private advanceScenario(state: MineState): void {
    const sim = state.sim;
    if (sim.scenario === null) return;
    if (sim.scenario === 2 && sim.scenarioUntil > 0 && state.tick >= sim.scenarioUntil) {
      sim.scenario = null;
      sim.scenarioUntil = 0;
      this.addEvent(state, 'estado', 'La concentración del escenario regresa a valores normales; la alerta permanece abierta.', {});
    }
    if (sim.scenario === 7) {
      const worker = this.worker(sim.scenarioWorker);
      if (worker && !worker.target) {
        const zone = this.zone(worker.zoneId);
        if (zone) {
          worker.target = {
            x: zone.x + 30 + Math.random() * (zone.w - 60),
            y: zone.y + 45 + Math.random() * (zone.h - 85),
          };
        }
      }
    }
  }

  private evolveZones(state: MineState): void {
    const sim = state.sim;
    const scenarioZone = sim.scenarioZone ? this.zone(sim.scenarioZone) : undefined;
    for (const zone of state.zones) {
      const depth = zone.level - 1;
      const base = {
        o2: sim.baseO2 - depth * 0.2,
        co: sim.baseCO + depth * 0.4 + (zone.id.endsWith('-D') ? 2 : 0),
        h2s: 0.3,
        lel: 0.5,
        co2: 600 + depth * 900,
        no2: 0.08,
        temp: 22 + depth * 3,
        hum: 70 + depth * 4,
      };
      const wave = Math.sin((state.tick + zone.level * 7 + zone.id.charCodeAt(4)) / 18) * 0.03;
      const reading = zone.reading as NumericReading;
      reading.o2 = clamp(reading.o2 + (base.o2 - reading.o2) * 0.12 + wave + (Math.random() - 0.5) * 0.03, 15, 22.5);
      reading.co = Math.max(
        0,
        reading.co + (base.co - reading.co) * 0.11 + (Math.random() - 0.5) * 0.5,
      );
      reading.h2s = Math.max(0, reading.h2s + (base.h2s - reading.h2s) * 0.1 + (Math.random() - 0.5) * 0.04);
      reading.lel = Math.max(0, reading.lel + (base.lel - reading.lel) * 0.1 + (Math.random() - 0.5) * 0.08);
      reading.co2 = Math.max(
        350,
        reading.co2 + (base.co2 - reading.co2) * 0.08 + (Math.random() - 0.5) * 18,
      );
      reading.no2 = Math.max(
        0,
        reading.no2 + (base.no2 - reading.no2) * 0.08 + (Math.random() - 0.5) * 0.012,
      );
      reading.temp = Number(
        (reading.temp + (base.temp + wave * 8 - reading.temp) * 0.08 + (Math.random() - 0.5) * 0.12).toFixed(1),
      );
      reading.hum = Math.round(reading.hum + (base.hum - reading.hum) * 0.08 + (Math.random() - 0.5) * 1.2);

      const forceGas = sim.scenario === 2 && scenarioZone?.id === zone.id;
      if (forceGas) {
        if (sim.scenarioGas === 'o2') {
          reading.o2 = Math.max(15, reading.o2 - 0.06);
        } else {
          const meta = this.gasMeta(sim.scenarioGas);
          const target = meta.critical * 1.45;
          const step = Math.max(0.05, (target - reading[sim.scenarioGas]) * 0.16);
          reading[sim.scenarioGas] = Number((reading[sim.scenarioGas] + step).toFixed(3));
        }
      }
      if (forceGas && sim.scenarioGas === 'co2') {
        reading.co2 = Math.round(reading.co2 + (this.gasMeta('co2').critical * 1.2 - reading.co2) * 0.12);
      }
    }
  }

  private evolveWorkers(state: MineState): void {
    const sim = state.sim;
    for (const worker of state.workers) {
      if (worker.status !== 'Activo') {
        worker.still = 0;
        continue;
      }
      if (worker.evacuated) continue;
      const evacuation = sim.evacuation[worker.level];
      if (evacuation) {
        worker.evac = true;
        const dx = 24 - worker.x;
        const dy = 210 - worker.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 8) {
          worker.evacuated = true;
          worker.x = 24;
          worker.y = 210;
        } else {
          worker.x += (dx / distance) * 9;
          worker.y += (dy / distance) * 9;
          worker.still = 0;
        }
        continue;
      }
      if (worker.target) {
        const dx = worker.target.x - worker.x;
        const dy = worker.target.y - worker.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 5) {
          worker.target = null;
        } else {
          worker.x += (dx / distance) * 4;
          worker.y += (dy / distance) * 4;
          worker.still = 0;
          const nextZone = state.zones.find(
            (zone) =>
              zone.level === worker.level &&
              worker.x >= zone.x &&
              worker.x <= zone.x + zone.w &&
              worker.y >= zone.y &&
              worker.y <= zone.y + zone.h,
          );
          if (nextZone && nextZone.id !== worker.zoneId) {
            worker.zoneId = nextZone.id;
            this.addEvent(state, 'ubicacion', `${worker.id} cambió de zona: ${worker.zoneId}`, {
              workerId: worker.id,
              deviceId: worker.deviceId,
              zoneId: worker.zoneId,
            });
          }
        }
        continue;
      }
      if (!sim.movement) {
        worker.still++;
        continue;
      }
      if (Math.random() < 0.28) {
        const zone = this.zone(worker.zoneId);
        if (zone) {
          worker.x = clamp(worker.x + (Math.random() - 0.5) * 16, zone.x + 16, zone.x + zone.w - 16);
          worker.y = clamp(worker.y + (Math.random() - 0.5) * 14, zone.y + 18, zone.y + zone.h - 18);
        }
        worker.still = 0;
      } else {
        worker.still++;
      }
    }
  }

  private evolveDevices(state: MineState): void {
    const sim = state.sim;
    for (const device of state.devices) {
      if (!device.active) {
        device.reading = null;
        continue;
      }
      const worker = this.worker(device.workerId);
      const zone = worker ? this.zone(worker.zoneId) : undefined;
      if (!device.online || !worker || !zone) {
        device.reading = null;
        continue;
      }
      device.lastTick = state.tick;
      device.lastSeen = Date.now();
      device.battery = clamp((device.battery ?? 100) - 0.006 * sim.drain, 0, 100);
      device.signal = Math.round(clamp((device.signal ?? 92) + (Math.random() - 0.5) * 3, 35, 99));
      const source = zone.reading as NumericReading;
      device.reading = {
        o2: Number(clamp(source.o2 + (Math.random() - 0.5) * 0.06, 15, 22).toFixed(2)),
        co: Number(Math.max(0, source.co + (Math.random() - 0.5) * 0.8).toFixed(1)),
        h2s: Number(Math.max(0, source.h2s + (Math.random() - 0.5) * 0.06).toFixed(2)),
        lel: Number(Math.max(0, source.lel + (Math.random() - 0.5) * 0.1).toFixed(1)),
        co2: Math.round(source.co2),
        no2: Number(source.no2.toFixed(2)),
        temp: source.temp,
        hum: source.hum,
      };
      if (worker.evacuated) device.reading = null;
    }
  }

  private appendReadings(state: MineState): void {
    const now = Date.now();
    for (const zone of state.zones) {
      state.readings.push({ ts: now, zoneId: zone.id, ...cloneReading(zone.reading) });
    }
    if (state.readings.length > 6000) state.readings.splice(0, state.readings.length - 6000);
  }

  private evaluateRules(state: MineState): void {
    const live = new Set<string>();
    const config = state.config;

    for (const worker of state.workers) {
      if (worker.status !== 'Activo' || worker.evacuated) continue;
      const device = this.workerDevice(worker);
      const zone = this.zone(worker.zoneId);
      if (worker.sos) {
        const key = `sos:${worker.id}`;
        live.add(key);
        this.ensureAlert(state, live, key, 'sos', 2, {
          worker,
          device: device ?? null,
          zoneId: worker.zoneId,
          value: null,
          gas: null,
        });
      }
      if (worker.still >= config.immobileTicks) {
        const key = `immobile:${worker.id}`;
        live.add(key);
        this.ensureAlert(state, live, key, 'immobile', 1, {
          worker,
          device: device ?? null,
          zoneId: worker.zoneId,
          value: worker.still,
          gas: null,
        });
      }
      if (zone?.restricted && !worker.restrictedAuth) {
        const key = `restricted:${worker.id}`;
        live.add(key);
        this.ensureAlert(state, live, key, 'restricted', 1, {
          worker,
          device: device ?? null,
          zoneId: worker.zoneId,
          value: null,
          gas: null,
        });
      }
      if (!device) continue;
      if (!this.deviceConnected(device)) {
        const key = `offline:${device.id}`;
        live.add(key);
        this.ensureAlert(state, live, key, 'offline', 1, {
          worker,
          device,
          zoneId: worker.zoneId,
          value: null,
          gas: null,
        });
        continue;
      }
      if (device.battery !== null && device.battery < config.batteryWarning) {
        const key = `battery:${device.id}`;
        live.add(key);
        this.ensureAlert(state, live, key, 'battery', device.battery < 10 ? 1 : 0, {
          worker,
          device,
          zoneId: worker.zoneId,
          value: device.battery,
          gas: null,
        });
      }
      for (const gas of PERSONAL_GASES) {
        if (device.faults[gas]) {
          const key = `sensor:${device.id}:${gas}`;
          live.add(key);
          this.ensureAlert(state, live, key, 'sensor', 1, {
            worker,
            device,
            zoneId: worker.zoneId,
            value: null,
            gas,
          });
          continue;
        }
        if (!device.reading) continue;
        const level = this.gasLevel(gas, device.reading[gas]);
        if (level > 0) {
          const type: AlertType = gas === 'o2' ? 'o2' : 'gas';
          const key = `${type}:${gas}:${device.id}`;
          live.add(key);
          this.ensureAlert(state, live, key, type, level === 2 ? 2 : 1, {
            worker,
            device,
            zoneId: worker.zoneId,
            value: device.reading[gas],
            gas,
          });
        }
      }
    }

    for (const zone of state.zones) {
      if (!zone.monitored) continue;
      if (zone.unknownSubstance) {
        const key = `unknown:${zone.id}`;
        live.add(key);
        this.ensureAlert(state, live, key, 'unknown', 2, {
          worker: null,
          device: null,
          zoneId: zone.id,
          value: null,
          gas: null,
        });
        if (!state.sim.evacuation[zone.level]) this.startEvacuation(state, zone, false);
      }
      for (const gas of ['co2', 'no2'] as const) {
        const level = this.gasLevel(gas, zone.reading[gas]);
        if (level > 0) {
          const key = `gas:${gas}:${zone.id}`;
          live.add(key);
          this.ensureAlert(state, live, key, 'gas', level === 2 ? 2 : 1, {
            worker: null,
            device: null,
            zoneId: zone.id,
            value: zone.reading[gas],
            gas,
          });
        }
      }
    }

    for (const alert of state.alerts) {
      if (alert.status === 'Resuelta') continue;
      const cleared = !live.has(alert.key);
      if (alert.riskCleared !== cleared) {
        alert.riskCleared = cleared;
        if (cleared) {
          this.addEvent(state, 'estado', `${alert.id}: condición de riesgo normalizada; alerta pendiente de gestión.`, {
            workerId: alert.workerId,
            deviceId: alert.deviceId,
            zoneId: alert.zoneId,
            alertId: alert.id,
          });
        }
      }
    }
  }

  private ensureAlert(
    state: MineState,
    live: Set<string>,
    key: string,
    type: AlertType,
    priority: AlertPriority,
    context: {
      worker: Worker | null;
      device: Device | null;
      zoneId: string;
      value: number | null;
      gas: GasKey | null;
    },
  ): void {
    const existing = state.alerts.find((alert) => alert.key === key && alert.status !== 'Resuelta');
    if (existing) {
      if (priority > existing.priority) {
        existing.priority = priority;
        existing.description = this.alertDescription(state, type, priority, context);
        existing.actions.push({
          ts: Date.now(),
          by: 'Sistema',
          text: `Escalada automática a prioridad ${['informativa', 'advertencia', 'crítica'][priority]}`,
        });
        this.addEvent(state, 'alerta', `${existing.id} escalada a prioridad ${priority}`, {
          workerId: existing.workerId,
          deviceId: existing.deviceId,
          zoneId: existing.zoneId,
          priority,
          alertId: existing.id,
        });
        this.notify(state, existing, `Escalada: ${existing.description}`);
      }
      return;
    }
    const suppressUntil = this.suppressed.get(key);
    if (suppressUntil && state.tick < suppressUntil) return;
    const id = `AL-${String(this.nextAlertId(state)).padStart(4, '0')}`;
    const reading = context.device?.reading
      ? cloneReading(context.device.reading)
      : this.zone(context.zoneId)?.reading
        ? cloneReading(this.zone(context.zoneId)!.reading)
        : null;
    const alert: Alert = {
      id,
      ts: Date.now(),
      type,
      key,
      gas: context.gas,
      priority,
      workerId: context.worker?.id ?? null,
      deviceId: context.device?.id ?? null,
      zoneId: context.zoneId,
      description: this.alertDescription(state, type, priority, context),
      status: 'Nueva',
      owner: '',
      actions: [],
      ackAt: null,
      resolvedAt: null,
      riskCleared: false,
      reading,
    };
    state.alerts.push(alert);
    this.addEvent(state, type === 'sos' ? 'sos' : 'alerta', `${id} · ${alert.description}`, {
      workerId: alert.workerId,
      deviceId: alert.deviceId,
      zoneId: alert.zoneId,
      priority: alert.priority,
      alertId: alert.id,
    });
    this.notify(state, alert);
    if (context.device && priority >= 1) this.sendDeviceWarning(state, alert, context.device);
  }

  private alertDescription(
    state: MineState,
    type: AlertType,
    priority: AlertPriority,
    context: {
      worker: Worker | null;
      device: Device | null;
      zoneId: string;
      value: number | null;
      gas: GasKey | null;
    },
  ): string {
    const severity = priority === 2 ? 'crítico' : 'advertencia';
    if (type === 'gas' || type === 'o2') {
      const gas = context.gas ?? 'co';
      const meta = this.gasMeta(gas);
      const threshold = state.config.thresholds[gas];
      const direction = gas === 'o2' ? 'mínimo' : 'umbral';
      return `${meta.name}: ${this.gasValue(gas, context.value)} · ${severity} (${threshold[priority === 2 ? 'critical' : 'warning']} ${meta.unit} ${direction})`;
    }
    if (type === 'battery') return `Batería del monitor en ${Math.round(context.value ?? 0)} % (umbral ${state.config.batteryWarning} %).`;
    if (type === 'sos') return 'El trabajador activó el botón SOS.';
    if (type === 'offline') return 'Dispositivo sin comunicación; el último dato conocido está desactualizado.';
    if (type === 'sensor') {
      const gas = context.gas ? this.gasMeta(context.gas).name : 'gas';
      return `Sensor de ${gas} sin lectura válida.`;
    }
    if (type === 'immobile') return `Sin movimiento durante ${Math.round(context.value ?? 0)} ciclos.`;
    if (type === 'restricted') return `Ingreso sin autorización a zona restringida (${context.zoneId}).`;
    if (type === 'unknown') {
      return `Sustancia no identificada en ${context.zoneId}. Evacuar el nivel de inmediato; no reingresar hasta identificarla.`;
    }
    return 'Evento de seguridad pendiente de revisión.';
  }

  private nextAlertId(state: MineState): number {
    return (
      state.alerts.reduce((max, alert) => Math.max(max, Number(alert.id.slice(3)) || 0), 0) + 1
    );
  }

  private nextEventId(state: MineState): number {
    return state.events.reduce((max, event) => Math.max(max, event.id), 0) + 1;
  }

  private addEvent(
    state: MineState,
    type: MineEvent['type'],
    text: string,
    context: {
      workerId?: string | null;
      deviceId?: string | null;
      zoneId?: string | null;
      priority?: AlertPriority | null;
      alertId?: string | null;
    },
  ): void {
    state.events.push({
      id: this.nextEventId(state),
      ts: Date.now(),
      type,
      text,
      workerId: context.workerId ?? null,
      deviceId: context.deviceId ?? null,
      zoneId: context.zoneId ?? null,
      priority: context.priority ?? null,
      alertId: context.alertId ?? null,
    });
    if (state.events.length > 2500) state.events.shift();
  }

  private notify(state: MineState, alert: Alert, text?: string): void {
    const message =
      text ??
      `${['Informativa', 'Advertencia', 'Crítica'][alert.priority]}: ${alert.description}`;
    const notification: Notification = {
      id: state.notifications.reduce((max, item) => Math.max(max, item.id), 0) + 1,
      ts: Date.now(),
      text: message,
      level: alert.priority,
      read: false,
      alertId: alert.id,
    };
    state.notifications.unshift(notification);
    if (state.notifications.length > 40) state.notifications.pop();
    this.toast(message, alert.priority);
    if (alert.priority === 2 && state.config.sound) this.beep();
  }

  private sendDeviceWarning(state: MineState, alert: Alert, device: Device): void {
    const messages: Partial<Record<AlertType, string>> = {
      sos: 'Confirmación de SOS recibida: mantenga la calma, se envía ayuda.',
      gas: 'Gas por encima del límite: abandone la zona contaminada de inmediato.',
      o2: 'Oxígeno insuficiente: abandone la zona contaminada de inmediato.',
    };
    const text = messages[alert.type];
    if (!text) return;
    device.maintenance = [...device.maintenance];
    alert.actions.push({
      ts: Date.now(),
      by: 'Sistema',
      text: `Advertencia enviada al dispositivo ${device.id}: «${text}»`,
    });
    this.addEvent(state, 'alerta', `Advertencia enviada a ${device.id}: ${text}`, {
      workerId: alert.workerId,
      deviceId: device.id,
      zoneId: alert.zoneId,
      priority: alert.priority,
      alertId: alert.id,
    });
  }

  private startEvacuation(state: MineState, zone: Zone, notify = true): void {
    const sim = state.sim;
    if (sim.evacuation[zone.level]) return;
    const alert = state.alerts.find((item) => item.key === `unknown:${zone.id}` && item.status !== 'Resuelta');
    sim.evacuation[zone.level] = { ts: Date.now(), zoneId: zone.id };
    state.workers.forEach((worker) => {
      if (worker.level === zone.level && !worker.evacuated) {
        worker.evac = true;
        worker.target = { x: 24, y: 210 };
      }
    });
    this.addEvent(state, 'alerta', `EVACUACIÓN ORDENADA: Nivel −${zone.depth} m por sustancia no identificada en ${zone.id}`, {
      zoneId: zone.id,
      priority: 2,
      alertId: alert?.id ?? null,
    });
    if (notify) this.toast(`EVACUACIÓN EN CURSO: nivel −${zone.depth} m`, 2);
  }

  endEvacuation(level?: number): void {
    if (this.external()) return;
    const state = this.mine();
    const levels = level ? [level] : Object.keys(state.sim.evacuation).map(Number);
    for (const current of levels) {
      delete state.sim.evacuation[current];
      state.zones.forEach((zone) => {
        if (zone.level === current) zone.unknownSubstance = false;
      });
      state.workers.forEach((worker) => {
        if (worker.level === current) {
          worker.evac = false;
          worker.target = null;
        }
      });
    }
    this.addEvent(state, 'estado', level ? `Reingreso autorizado al nivel ${level}` : 'Evacuación finalizada y reingreso autorizado', {});
    this.logAudit('Finalizar evacuación', level ? String(level) : 'todos los niveles');
    this.commit();
    this.persist();
    this.toast('Evacuación finalizada y reingreso autorizado.', 0);
  }

  resetSimulation(): void {
    this.backend.disconnect();
    this.stopTimer();
    const fresh = createInitialState();
    fresh.config.telemetryMode = 'simulador';
    this.suppressed.clear();
    this.mine.set(fresh);
    this.persist();
    this.restartTimer();
    this.toast('Datos de demostración restablecidos.', 0);
  }

  // ─────────────────────────── alertas ───────────────────────────

  acknowledgeAlert(id: string, owner?: string): void {
    if (this.external()) { void this.remoteCommand('alert.action', { id, action: 'ack', owner: owner ?? '' }); return; }
    this.mutateAlert(id, (alert, state) => {
      if (alert.status === 'Nueva') alert.status = 'Reconocida';
      if (!alert.ackAt) alert.ackAt = Date.now();
      alert.owner = owner?.trim() || alert.owner || state.config.user;
      alert.actions.push({ ts: Date.now(), by: state.config.user, text: 'Alerta reconocida' });
      this.addEvent(state, 'supervisor', `${alert.id} reconocida por ${state.config.user}`, {
        workerId: alert.workerId,
        deviceId: alert.deviceId,
        zoneId: alert.zoneId,
        alertId: alert.id,
      });
      this.logAudit('Reconocer alerta', alert.id);
    });
  }

  attendAlert(id: string): void {
    if (this.external()) { void this.remoteCommand('alert.action', { id, action: 'attend' }); return; }
    this.mutateAlert(id, (alert, state) => {
      alert.status = 'En atención';
      if (!alert.ackAt) alert.ackAt = Date.now();
      alert.owner = alert.owner || state.config.user;
      alert.actions.push({ ts: Date.now(), by: state.config.user, text: 'Cambio de estado a En atención' });
      this.addEvent(state, 'supervisor', `${alert.id} en atención (${alert.owner})`, {
        workerId: alert.workerId,
        deviceId: alert.deviceId,
        zoneId: alert.zoneId,
        alertId: alert.id,
      });
      this.logAudit('Alerta en atención', alert.id);
    });
  }

  resolveAlert(id: string, note: string): string | null | Promise<string | null> {
    if (this.external()) return this.remoteCommand('alert.action', { id, action: 'resolve', note });
    const alert = this.alert(id);
    if (!alert) return 'La alerta no existe.';
    if (alert.status === 'Resuelta') return 'La alerta ya está resuelta.';
    if (!note.trim() && alert.actions.filter((action) => action.by !== 'Sistema').length < 2) {
      return 'Registre las acciones realizadas antes de resolver.';
    }
    this.mutateAlert(id, (current, state) => {
      current.status = 'Resuelta';
      current.resolvedAt = Date.now();
      if (!current.ackAt) current.ackAt = current.resolvedAt;
      current.actions.push({
        ts: Date.now(),
        by: state.config.user,
        text: 'Resuelta y cerrada' + (note.trim() ? `: ${note.trim()}` : ''),
      });
      this.addEvent(state, 'supervisor', `${current.id} resuelta y cerrada por ${state.config.user}`, {
        workerId: current.workerId,
        deviceId: current.deviceId,
        zoneId: current.zoneId,
        alertId: current.id,
      });
      if (current.type === 'sos') {
        const worker = this.worker(current.workerId);
        if (worker) {
          worker.sos = false;
          worker.target = null;
        }
      }
      if (current.type === 'unknown') {
        const zone = this.zone(current.zoneId);
        if (zone) {
          zone.unknownSubstance = false;
          delete state.sim.evacuation[zone.level];
          state.workers.forEach((worker) => {
            if (worker.level === zone.level) {
              worker.evac = false;
              worker.target = null;
            }
          });
        }
      }
      if (!current.riskCleared) {
        this.suppressed.set(current.key, state.tick + 60);
      }
      this.logAudit('Resolver alerta', current.id);
    });
    return null;
  }

  addAlertNote(id: string, note: string): string | null | Promise<string | null> {
    if (this.external()) return this.remoteCommand('alert.action', { id, action: 'note', note });
    if (!note.trim()) return 'Escriba una observación para registrarla.';
    this.mutateAlert(id, (alert, state) => {
      alert.actions.push({ ts: Date.now(), by: state.config.user, text: note.trim() });
      alert.owner = alert.owner || state.config.user;
      this.addEvent(state, 'supervisor', `${alert.id}: observación registrada por ${state.config.user}`, {
        workerId: alert.workerId,
        deviceId: alert.deviceId,
        zoneId: alert.zoneId,
        alertId: alert.id,
      });
      this.logAudit('Observación en alerta', alert.id);
    });
    return null;
  }

  setAlertOwner(id: string, owner: string): void {
    if (this.external()) { void this.remoteCommand('alert.action', { id, action: 'owner', owner }); return; }
    this.mutateAlert(id, (alert) => {
      alert.owner = owner.trim();
      alert.actions.push({ ts: Date.now(), by: this.mine().config.user, text: `Responsable asignado: ${owner.trim() || 'sin asignar'}` });
    });
  }

  private mutateAlert(id: string, mutation: (alert: Alert, state: MineState) => void): void {
    const state = this.mine();
    const alert = state.alerts.find((item) => item.id === id);
    if (!alert) return;
    mutation(alert, state);
    this.commit();
    this.persist();
  }

  markNotificationsRead(): void {
    const state = this.mine();
    state.notifications.forEach((item) => {
      item.read = true;
    });
    this.commit();
    this.persist();
  }

  // ─────────────────────────── trabajadores ───────────────────────────

  addWorker(input: NewWorkerInput): string | null | Promise<string | null> {
    if (this.external()) return this.remoteCommand('worker.create', { ...input, code: input.code?.trim().toUpperCase() || undefined });
    if (!this.canWrite()) return 'El rol Observador es de solo lectura.';
    const name = input.name.trim();
    const dni = input.dni.trim();
    if (!name) return 'Ingrese nombres y apellidos.';
    if (!/^\d{8}$/.test(dni)) return 'El DNI debe tener 8 dígitos.';
    const state = this.mine();
    if (state.workers.some((worker) => worker.dni === dni)) return 'Ya existe un trabajador con ese DNI.';
    const zone = this.zone(input.zoneId);
    if (!zone) return 'Seleccione una zona válida.';
    if (!input.certs.includes('N' + zone.level)) return `El trabajador necesita la certificación N${zone.level} para la zona ${zone.id}.`;
    if (zone.restricted && !input.certs.includes('E')) return 'La zona es restringida: falta la autorización E.';
    const id = `TR-${String(
      state.workers.reduce((max, worker) => Math.max(max, Number(worker.id.slice(3)) || 0), 0) + 1,
    ).padStart(3, '0')}`;
    const now = Date.now();
    state.workers.push({
      id,
      name,
      cargo: input.cargo,
      area: input.area,
      code: input.code?.trim().toUpperCase() || id,
      contractor: input.contractor,
      shift: input.shift,
      status: 'Activo',
      zoneId: zone.id,
      level: zone.level,
      x: zone.x + 30 + Math.random() * (zone.w - 60),
      y: zone.y + 40 + Math.random() * (zone.h - 80),
      deviceId: null,
      certs: input.certs,
      dni,
      blood: input.blood,
      allergies: input.allergies || 'Ninguna registrada',
      emergencyName: input.emergencyName,
      emergencyPhone: input.emergencyPhone,
      entry: new Date(now).toISOString().slice(0, 10),
      still: 0,
      sos: false,
      evacuated: false,
      evac: false,
      restrictedAuth: input.certs.includes('E'),
    });
    this.addEvent(state, 'estado', `Trabajador ${id} registrado: ${name} (DNI ${dni})`, {
      workerId: id,
      zoneId: zone.id,
    });
    this.logAudit('Registrar trabajador', id);
    this.commit();
    this.persist();
    this.toast(`Trabajador ${id} registrado.`, 0);
    return null;
  }

  updateWorker(id: string, patch: Partial<Worker>): void {
    if (this.external()) { void this.remoteCommand('worker.update', { id, patch }); return; }
    if (!this.canWrite()) return;
    const state = this.mine();
    const worker = state.workers.find((item) => item.id === id);
    if (!worker) return;
    Object.assign(worker, patch);
    this.addEvent(state, 'estado', `Datos de ${id} actualizados`, { workerId: id, deviceId: worker.deviceId });
    this.logAudit('Editar trabajador', id);
    this.commit();
    this.persist();
  }

  unassignWorkerDevice(workerId: string): void {
    if (this.external()) { void this.remoteCommand('device.unassign', { workerId }); return; }
    if (!this.canWrite()) return;
    const state = this.mine();
    const worker = state.workers.find((item) => item.id === workerId);
    if (!worker) return;
    const device = this.device(worker.deviceId);
    if (device) {
      device.workerId = null;
      device.reading = null;
      worker.deviceId = null;
      this.addEvent(state, 'estado', `${device.id} desasignado de ${worker.id}`, {
        workerId: worker.id,
        deviceId: device.id,
        zoneId: worker.zoneId,
      });
    }
    this.logAudit('Desasignar dispositivo', `${device?.id ?? ''} de ${workerId}`);
    this.commit();
    this.persist();
  }

  makePrimaryDevice(workerId: string, deviceId: string): void {
    if (this.external()) { void this.remoteCommand('device.assign', { workerId, deviceId }); return; }
    const state = this.mine();
    const worker = state.workers.find((item) => item.id === workerId);
    const device = this.device(deviceId);
    if (!worker || !device) return;
    worker.deviceId = device.id;
    device.workerId = worker.id;
    this.addEvent(state, 'estado', `${device.id} definido como dispositivo principal de ${worker.id}`, {
      workerId: worker.id,
      deviceId: device.id,
    });
    this.commit();
    this.persist();
  }

  sendWorkerWarning(workerId: string): void {
    if (this.external()) {
      const device = this.workerDevice(this.worker(workerId));
      if (!device || !this.canWrite()) return;
      void this.backend.warning(device.id, this.config().user)
        .then(() => this.toast('Advertencia publicada en MQTT.', 0))
        .catch((error: Error) => this.toast(error.message, 1));
      return;
    }
    const state = this.mine();
    const worker = this.worker(workerId);
    const device = this.workerDevice(worker);
    if (!worker || !device) return;
    this.addEvent(state, 'supervisor', `Advertencia enviada a ${worker.id} (${device.id}): evacuar la zona y reportar estado.`, {
      workerId: worker.id,
      deviceId: device.id,
      zoneId: worker.zoneId,
      priority: 1,
    });
    this.logAudit('Advertencia a trabajador', worker.id);
    this.toast(`Advertencia enviada a ${worker.name}.`, 1);
    this.commit();
    this.persist();
  }

  // ─────────────────────────── dispositivos ───────────────────────────

  addDevice(model: string, serial: string, sensors: GasKey[], kind: 'wearable' | 'fixed' = 'wearable', zoneId: string | null = null): string | null | Promise<string | null> {
    if (this.external()) return this.remoteCommand('device.create', { id: serial.trim(), model, serial, sensors, kind, zoneId });
    if (!this.canWrite()) return 'El rol Observador es de solo lectura.';
    const state = this.mine();
    const cleanSerial = serial.trim();
    if (!cleanSerial) return 'Ingrese el número de serie.';
    if (state.devices.some((device) => device.serial === cleanSerial)) return 'Ya existe un dispositivo con ese número de serie.';
    const id = `IoT-${String(
      state.devices.reduce((max, device) => Math.max(max, Number(device.id.slice(4)) || 0), 0) + 1,
    ).padStart(3, '0')}`;
    state.devices.push({
      id,
      model: model.trim() || 'MSC-G4 Multigás (simulado)',
      serial: cleanSerial,
      workerId: null,
      battery: 100,
      signal: 92,
      online: true,
      lastSeen: Date.now(),
      lastTick: state.tick,
      sensors: sensors.length ? sensors : [...PERSONAL_GASES],
      faults: {},
      active: true,
      reading: null,
      maintenance: [{ ts: Date.now(), text: 'Alta de dispositivo en el inventario (simulado)' }],
    });
    this.addEvent(state, 'estado', `Dispositivo ${id} registrado (serie ${cleanSerial})`, { deviceId: id });
    this.logAudit('Registrar dispositivo', id);
    this.commit();
    this.persist();
    this.toast(`Dispositivo ${id} registrado.`, 0);
    return null;
  }

  assignDevice(workerId: string, deviceId: string): string | null | Promise<string | null> {
    if (this.external()) return this.remoteCommand('device.assign', { workerId, deviceId });
    if (!this.canWrite()) return 'El rol Observador es de solo lectura.';
    const state = this.mine();
    const worker = this.worker(workerId);
    const device = this.device(deviceId);
    if (!worker || !device) return 'Seleccione trabajador y dispositivo.';
    if (!device.active) return 'El dispositivo está fuera de servicio.';
    if (device.workerId === worker.id) return 'El dispositivo ya está asignado a este trabajador.';
    if (device.workerId) return 'El dispositivo ya está asignado a otro trabajador.';
    if (worker.deviceId && worker.deviceId !== device.id) {
      const previous = this.device(worker.deviceId);
      if (previous) {
        previous.workerId = null;
        previous.reading = null;
      }
    }
    device.workerId = worker.id;
    device.lastTick = state.tick;
    worker.deviceId = device.id;
    this.addEvent(state, 'estado', `${device.id} asignado a ${worker.id}`, {
      workerId: worker.id,
      deviceId: device.id,
      zoneId: worker.zoneId,
    });
    this.logAudit('Asignar dispositivo', `${device.id} → ${worker.id}`);
    this.commit();
    this.persist();
    this.toast(`${device.id} asignado a ${worker.id}.`, 0);
    return null;
  }

  toggleDevice(id: string): void {
    if (this.external()) { void this.remoteCommand('device.toggle', { id }); return; }
    if (!this.canWrite()) return;
    const state = this.mine();
    const device = this.device(id);
    if (!device) return;
    device.active = !device.active;
    if (device.active) {
      device.online = true;
      device.lastTick = state.tick;
      device.lastSeen = Date.now();
    }
    this.addEvent(state, 'estado', `${id} ${device.active ? 'activado' : 'desactivado (fuera de servicio)'}`, {
      deviceId: id,
      workerId: device.workerId,
    });
    this.logAudit(device.active ? 'Activar dispositivo' : 'Desactivar dispositivo', id);
    this.commit();
    this.persist();
  }

  installDevice(id: string, kind: 'wearable' | 'fixed', zoneId: string): Promise<string | null> {
    return this.remoteCommand('device.install', { id, kind, zoneId: zoneId || null });
  }

  registerMaintenance(id: string, text: string): string | null | Promise<string | null> {
    if (this.external()) return this.remoteCommand('device.maintenance', { id, text });
    if (!this.canWrite()) return 'El rol Observador es de solo lectura.';
    if (!text.trim()) return 'Describa el mantenimiento realizado.';
    const state = this.mine();
    const device = this.device(id);
    if (!device) return 'El dispositivo no existe.';
    device.maintenance.push({ ts: Date.now(), text: text.trim() });
    device.battery = Math.max(device.battery ?? 0, 95);
    this.addEvent(state, 'estado', `Mantenimiento registrado en ${id}: ${text.trim()}`, {
      deviceId: id,
      workerId: device.workerId,
    });
    this.logAudit('Registrar mantenimiento', id);
    this.commit();
    this.persist();
    this.toast('Mantenimiento registrado.', 0);
    return null;
  }

  // ─────────────────────────── plano ───────────────────────────

  addMapRoute(level: Level['id'], name: string, points: MapPoint[]): string | null | Promise<string | null> {
    if (this.external()) return this.remoteCommand('map.create', { kind: 'route', item: { level, name, points, enabled: true } });
    if (!this.canWrite()) return 'El rol Observador es de solo lectura.';
    if (![1, 2, 3].includes(level)) return 'Seleccione un nivel válido.';
    if (!name.trim()) return 'Ingrese un nombre para la ruta.';
    if (points.length < 2 || !points.every(validMapPoint)) return 'Marque al menos dos puntos dentro del plano.';
    if (!points.some((point) => Math.hypot(point.x - points[0].x, point.y - points[0].y) >= 5)) {
      return 'La ruta debe conectar puntos distintos.';
    }
    const state = this.mine();
    state.routes.push({
      id: this.nextMapId('RT', state.routes),
      level,
      name: name.trim(),
      points: points.map((point) => ({ x: point.x, y: point.y })),
      enabled: true,
    });
    this.recordMapChange('Registrar ruta', name.trim(), level);
    return null;
  }

  addMapRefuge(level: Level['id'], name: string, point: MapPoint, capacity: number): string | null | Promise<string | null> {
    if (this.external()) return this.remoteCommand('map.create', { kind: 'refuge', item: { level, name, point, capacity } });
    if (!this.canWrite()) return 'El rol Observador es de solo lectura.';
    if (![1, 2, 3].includes(level)) return 'Seleccione un nivel válido.';
    if (!name.trim()) return 'Ingrese un nombre para el refugio.';
    if (!validMapPoint(point)) return 'Seleccione una posición dentro del plano.';
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 1200) {
      return 'La capacidad debe ser un número entero entre 1 y 1200.';
    }
    const state = this.mine();
    state.refuges.push({
      id: this.nextMapId('RF', state.refuges),
      level,
      name: name.trim(),
      point: { ...point },
      capacity,
    });
    this.recordMapChange('Registrar refugio', name.trim(), level);
    return null;
  }

  toggleMapRoute(id: string): void {
    if (this.external()) { void this.remoteCommand('map.toggle', { kind: 'route', id }); return; }
    if (!this.canWrite()) return;
    const route = this.mine().routes.find((item) => item.id === id);
    if (!route) return;
    route.enabled = !route.enabled;
    this.recordMapChange(route.enabled ? 'Habilitar ruta' : 'Deshabilitar ruta', route.name, route.level);
  }

  removeMapItem(kind: 'route' | 'refuge', id: string): void {
    if (this.external()) { void this.remoteCommand('map.delete', { kind, id }); return; }
    if (!this.canWrite()) return;
    const state = this.mine();
    const item = (kind === 'route' ? state.routes : state.refuges).find((item) => item.id === id);
    if (!item) return;
    if (kind === 'route') state.routes = state.routes.filter((route) => route.id !== id);
    else state.refuges = state.refuges.filter((refuge) => refuge.id !== id);
    this.recordMapChange(kind === 'route' ? 'Eliminar ruta' : 'Eliminar refugio', item.name, item.level);
  }

  private nextMapId(prefix: string, items: Array<{ id: string }>): string {
    let sequence = 1;
    while (items.some((item) => item.id === `${prefix}-${sequence}`)) sequence++;
    return `${prefix}-${sequence}`;
  }

  private recordMapChange(action: string, name: string, level: number): void {
    this.addEvent(this.mine(), 'supervisor', `${action}: ${name} · nivel ${level}`, {});
    this.logAudit(action, `${name} · nivel ${level}`);
    this.commit();
    this.persist();
  }

  // ─────────────────────────── configuración ───────────────────────────

  updateConfig(patch: Partial<MineConfig>): void {
    if (!this.canWrite()) return;
    const wasExternal = this.external();
    const state = this.mine();
    if (!wasExternal && patch.telemetryMode && patch.telemetryMode !== 'simulador') {
      this.demoBackup = structuredClone(state);
    }
    state.config = { ...state.config, ...patch };
    if (wasExternal && patch.telemetryMode === 'simulador') {
      const demo = this.demoBackup ?? createInitialState();
      demo.config = { ...state.config, thresholds: demo.config.thresholds };
      this.mine.set(demo);
    }
    this.logAudit('Actualizar configuración', Object.keys(patch).join(', '));
    this.commit();
    this.persist();
    if (patch.telemetryMode || patch.telemetryEndpoint) this.connectTelemetry();
  }

  /**
   * Cambio de rol local. El rol es una ayuda de interfaz, no un control de
   * seguridad: el almacenamiento del navegador es editable por el usuario.
   * Se permite volver desde Observador para no dejar la interfaz bloqueada.
   */
  changeLocalRole(role: MineConfig['role']): void {
    const state = this.mine();
    if (state.config.role === role) return;
    const previous = state.config.role;
    state.config.role = role;
    this.logAudit('Cambiar rol local', `${previous} → ${role}`);
    this.commit();
    this.persist();
    this.toast(`Rol local cambiado a ${role}.`, 0);
  }

  updateThreshold(key: GasKey, warning: number, critical: number): string | null | Promise<string | null> {
    if (this.external()) return this.remoteCommand('config.threshold', { gas: key, warning, critical });
    if (!this.canWrite()) return 'El rol Observador es de solo lectura.';
    if (!Number.isFinite(warning) || !Number.isFinite(critical)) return 'Ingrese valores numéricos.';
    if (key === 'o2') {
      if (!(critical < warning && warning <= 21)) return 'Para oxígeno: crítico < advertencia ≤ 21 %.';
    } else if (!(warning < critical)) {
      return 'La advertencia debe ser menor que el valor crítico.';
    }
    const state = this.mine();
    state.config.thresholds[key] = { warning, critical };
    this.logAudit('Actualizar umbral', `${key}: ${warning}/${critical}`);
    this.commit();
    this.persist();
    this.toast(`Umbral de ${GAS_META[key].name} actualizado.`, 0);
    return null;
  }

  private logAudit(action: string, detail = ''): void {
    const state = this.mine();
    const log = (state as MineState & { audit?: Array<{ ts: number; user: string; role: string; action: string; detail: string }> }).audit ?? [];
    log.push({ ts: Date.now(), user: state.config.user, role: state.config.role, action, detail });
    if (log.length > 500) log.shift();
    (state as MineState & { audit?: typeof log }).audit = log;
  }

  auditLog(): Array<{ ts: number; user: string; role: string; action: string; detail: string }> {
    if (this.external()) return this.events().filter((event) => event.type === 'supervisor').slice(0, 40).map((event) => ({
      ts: event.ts, user: event.user ?? 'Sistema', role: 'Servidor', action: event.text, detail: event.deviceId ?? '',
    }));
    return (
      (this.mine() as MineState & { audit?: Array<{ ts: number; user: string; role: string; action: string; detail: string }> }).audit ?? []
    ).slice(-40).reverse();
  }

  // ─────────────────────────── notificaciones ───────────────────────────

  private connectTelemetry(): void {
    this.stopTimer();
    this.backend.disconnect();
    if (!this.external()) { this.restartTimer(); return; }
    // Un estado externo nunca hereda lecturas o alertas de la demo.
    const state = this.mine();
    state.zones = state.zones.map((zone) => ({ ...zone, monitored: false,
      reading: { o2: null, co: null, h2s: null, lel: null, co2: null, no2: null, temp: null, hum: null } }));
    state.workers = []; state.devices = []; state.alerts = []; state.events = []; state.readings = [];
    state.notifications = [];
    state.sim = { ...state.sim, state: 'stopped', scenario: null, evacuation: {} };
    this.commit();
    try {
      this.backend.connect(this.config(), (snapshot) => this.applyBackend(snapshot));
    } catch (error) {
      this.toast(error instanceof Error ? error.message : 'Endpoint inválido.', 1);
    }
  }

  private applyBackend(snapshot: BackendSnapshot): void {
    if (!this.external()) return;
    const old = this.mine();
    const next: MineState = {
      ...old, zones: snapshot.zones, devices: snapshot.devices, workers: snapshot.workers,
      alerts: snapshot.alerts, events: snapshot.events, readings: snapshot.readings,
      routes: snapshot.routes, refuges: snapshot.refuges,
      config: { ...old.config, thresholds: snapshot.config.thresholds },
    };
    if (old.devices.length) {
      for (const alert of next.alerts) {
        const previous = old.alerts.find((item) => item.id === alert.id);
        if (alert.status !== 'Resuelta' && (!previous || previous.priority < alert.priority)) this.notify(next, alert);
      }
    }
    this.mine.set(next);
  }

  private async remoteCommand(name: string, data: unknown): Promise<string | null> {
    if (!this.canWrite()) return 'El rol Observador es de solo lectura.';
    try {
      await this.backend.command(name, data, this.config().user);
      this.toast('Cambio guardado en el servidor.', 0);
      return null;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo guardar el cambio.';
      this.toast(message, 1);
      return message;
    }
  }

  formatNumber(value: number | null | undefined, digits = 0): string {
    return value == null || !Number.isFinite(value) ? '—' : value.toFixed(digits);
  }

  toast(text: string, level: AlertPriority = 1): void {
    if (!this.browser) return;
    const id = this.toastSeq++;
    this.toasts.update((items) => [...items.slice(-3), { id, text, level }]);
    const timer = setTimeout(() => {
      this.toasts.update((items) => items.filter((item) => item.id !== id));
      this.toastTimers.delete(timer);
    }, 6500);
    this.toastTimers.add(timer);
  }

  dismissToast(id: number): void {
    this.toasts.update((items) => items.filter((item) => item.id !== id));
  }

  private beep(): void {
    if (!this.browser) return;
    try {
      const Ctor =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.audio ??= new Ctor();
      const oscillator = this.audio.createOscillator();
      const gain = this.audio.createGain();
      oscillator.type = 'square';
      oscillator.frequency.value = 880;
      gain.gain.value = 0.05;
      oscillator.connect(gain);
      gain.connect(this.audio.destination);
      oscillator.start();
      oscillator.stop(this.audio.currentTime + 0.22);
    } catch {
      // El navegador puede bloquear el audio sin interacción del usuario.
    }
  }
}
