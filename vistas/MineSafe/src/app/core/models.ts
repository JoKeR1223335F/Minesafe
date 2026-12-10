export type GasKey = 'o2' | 'co' | 'h2s' | 'lel' | 'co2' | 'no2';

export type RiskLevel = -1 | 0 | 1 | 2;

export type AlertPriority = 0 | 1 | 2;

export type AlertStatus = 'Nueva' | 'Reconocida' | 'En atención' | 'Resuelta';

export type AlertType =
  | 'gas'
  | 'o2'
  | 'sos'
  | 'offline'
  | 'battery'
  | 'sensor'
  | 'immobile'
  | 'restricted'
  | 'unknown'
  | 'expo';

export interface GasMeta {
  key: GasKey;
  code: string;
  name: string;
  formula: string;
  unit: string;
  description: string;
  direction: 'min' | 'max';
  warning: number;
  critical: number;
  color: string;
  fixedOnly?: boolean;
}

export interface GasReading {
  o2: number | null;
  co: number | null;
  h2s: number | null;
  lel: number | null;
  co2: number | null;
  no2: number | null;
  temp: number | null;
  hum: number | null;
}

export type NumericReading = { [K in keyof GasReading]: number };

export interface Level {
  id: 1 | 2 | 3;
  depth: number;
  name: string;
}

export interface MapPoint {
  x: number;
  y: number;
}

export interface EvacuationRoute {
  id: string;
  level: Level['id'];
  name: string;
  points: MapPoint[];
  enabled: boolean;
}

export interface Refuge {
  id: string;
  level: Level['id'];
  name: string;
  point: MapPoint;
  capacity: number;
}

export interface Zone {
  id: string;
  level: 1 | 2 | 3;
  depth: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  restricted: boolean;
  monitored: boolean;
  reading: GasReading;
  unknownSubstance: boolean;
  vent: number | null;
  source?: string | null;
  readingKind?: 'wearable' | 'fixed';
  sensorId?: string;
}

export interface Worker {
  id: string;
  name: string;
  cargo: string;
  code?: string;
  area?: string | null;
  position?: ReportedPosition;
  contractor: string;
  shift: 'Mañana' | 'Tarde' | 'Noche';
  status: 'Activo' | 'Inactivo' | 'Suspendido' | 'Vacaciones';
  zoneId: string;
  level: 1 | 2 | 3;
  x: number;
  y: number;
  deviceId: string | null;
  certs: string[];
  dni: string;
  blood: string;
  allergies: string;
  emergencyName: string;
  emergencyPhone: string;
  entry: string;
  still: number;
  sos: boolean;
  evacuated: boolean;
  evac: boolean;
  restrictedAuth: boolean;
  target?: { x: number; y: number } | null;
  locationSource?: 'configured_zone' | 'unknown';
}

export interface ReportedPosition {
  latitude: number;
  longitude: number;
  ts?: number;
  source?: string;
  deviceId?: string;
}

export interface Device {
  id: string;
  model: string;
  serial: string;
  workerId: string | null;
  battery: number | null;
  signal: number | null;
  reportedStatus?: string | null;
  online: boolean;
  lastSeen: number;
  lastTick: number;
  sensors: GasKey[];
  faults: Partial<Record<GasKey, boolean>>;
  active: boolean;
  reading: GasReading | null;
  maintenance: { ts: number; text: string }[];
  kind?: 'wearable' | 'fixed';
  zoneId?: string | null;
  position?: ReportedPosition;
  source?: string | null;
  timeQuality?: string | null;
  lastAcquired?: number | null;
  deviceAlarm?: string | null;
  measurements?: Record<string, { value: number | null; unit: string; quality: string }>;
}

export interface AlertAction {
  ts: number;
  by: string;
  text: string;
}

export interface Alert {
  id: string;
  ts: number;
  type: AlertType;
  key: string;
  gas: GasKey | null;
  priority: AlertPriority;
  workerId: string | null;
  deviceId: string | null;
  zoneId: string | null;
  description: string;
  status: AlertStatus;
  owner: string;
  actions: AlertAction[];
  ackAt: number | null;
  resolvedAt: number | null;
  riskCleared: boolean;
  reading: GasReading | null;
  position?: ReportedPosition | null;
}

export type EventType =
  | 'lectura'
  | 'ubicacion'
  | 'conexion'
  | 'alerta'
  | 'sos'
  | 'estado'
  | 'supervisor';

export interface MineEvent {
  id: number;
  ts: number;
  type: EventType;
  text: string;
  workerId: string | null;
  deviceId: string | null;
  zoneId: string | null;
  priority: AlertPriority | null;
  alertId: string | null;
  user?: string;
}

export interface StoredReading extends GasReading {
  ts: number;
  zoneId: string;
  deviceId?: string;
  source?: string;
  workerId?: string | null;
  position?: ReportedPosition | null;
  pm25?: number | null;
  noise?: number | null;
}

export interface Notification {
  id: number;
  ts: number;
  text: string;
  level: AlertPriority;
  read: boolean;
  alertId: string | null;
}

export interface MineConfig {
  thresholds: Record<GasKey, { warning: number; critical: number }>;
  batteryWarning: number;
  staleTicks: number;
  immobileTicks: number;
  role: 'Administrador' | 'Supervisor' | 'Observador';
  user: string;
  sound: boolean;
  mlEnabled: boolean;
  mlEndpoint: string;
  telemetryMode: 'simulador' | 'sse' | 'websocket';
  telemetryEndpoint: string;
}

export interface SimState {
  state: 'running' | 'paused' | 'stopped';
  interval: number;
  speed: number;
  movement: boolean;
  loss: number;
  drain: number;
  baseO2: number;
  baseCO: number;
  tick: number;
  scenario: number | null;
  scenarioZone: string | null;
  scenarioGas: GasKey;
  scenarioWorker: string | null;
  scenarioUntil: number;
  evacuation: Record<number, { ts: number; zoneId: string }>;
}

export interface MlPrediction {
  deviceId: string;
  workerId: string | null;
  gas: 'co' | 'h2s' | 'o2';
  value: number;
  forecast: number;
  probability: number;
  threshold: number;
  horizonMin: number;
  source: 'backend' | 'local';
  updatedAt: number;
  zoneId?: string;
  gprForecast?: number;
  lower95?: number;
  upper95?: number;
  confirmed?: boolean;
  currentlySafe?: boolean;
  modelVersion?: string;
  decisionThreshold?: number;
  classifier?: 'logistic' | 'random_forest' | 'boosting';
}

export interface MlWindowRow {
  time: string;
  sensor_id: string;
  zone: string;
  co: number | null;
  h2s: number | null;
  o2: number | null;
  temp: number | null;
  hum: number | null;
}

export interface MlProfile {
  cluster: number;
  distance: number;
  distanceLimit: number;
  outOfProfile: boolean;
  anomaly: boolean;
  anomalyScore: number;
  anomalyLimit: number;
}

export interface MlSituationReport {
  id: number;
  kind: 'threshold_exceeded' | 'forecast_crossing' | 'anomaly' | 'out_of_profile';
  deviceId: string;
  zoneId: string;
  source: string | null;
  algorithm: string;
  modelVersion: string;
  syntheticTraining: boolean;
  openedAt: number;
  sampleAt: number;
  closedAt: number | null;
  closeReason?: 'ended' | 'data_unavailable' | 'context_changed';
  prediction: MlPrediction | null;
  profile: MlProfile | null;
}

export interface MlProfileSample {
  at: number;
  cluster: number;
  distance: number;
  distanceLimit: number;
  outOfProfile: boolean;
  values: Partial<Record<'co' | 'h2s' | 'o2', number>>;
}

export interface MlDeviceResult {
  deviceId: string;
  zoneId: string | null;
  predictions: MlPrediction[];
  status: 'ready' | 'unavailable';
  reason: string;
  minutes: number;
  profile: MlProfile | null;
}

export interface BackendSnapshot {
  operational?: boolean;
  revision: number;
  serverTime: number;
  zones: Zone[];
  workers: Worker[];
  devices: Device[];
  alerts: Alert[];
  events: MineEvent[];
  readings: StoredReading[];
  routes: EvacuationRoute[];
  refuges: Refuge[];
  config: Pick<MineConfig, 'thresholds'>;
  stats: { messages: number; rejected: number; last_received_at: number | null };
  connection: { connected: boolean; host: string; port: number; lastError: string | null };
  ml: { available: boolean; devices: MlDeviceResult[]; metadata: { version: string } | null;
    activeReports?: MlSituationReport[]; activeReportCount?: number };
  storage?: 'timescaledb' | 'sqlite';
}

export interface MlApiResponse {
  generated_at: string;
  horizon_min: number;
  source?: string;
  predictions: MlPrediction[];
  warnings: {
    gas: string;
    sensor_id: string;
    zone: string;
    probability: number;
    forecast: number;
    value: number;
    threshold: number;
    message: string;
  }[];
}

export interface TelemetryV1 {
  schema_version: '1.0.0-draft';
  message_id: string;
  source: 'PROTEUS' | 'VELXIO' | 'SIMULATOR' | 'HARDWARE';
  site_id: string;
  device_id: string;
  device_kind: 'wearable' | 'fixed';
  worker_id: string | null;
  zone: string | null;
  device_status: 'active' | 'degraded' | 'offline';
  time: string | null;
  received_at: string;
  time_quality: 'device_synced' | 'gateway_received' | 'unsynced';
  measurements: Partial<Record<GasKey | 'ch4' | 'ambient_temperature' | 'gas_temperature' | 'humidity' | 'heart_rate',
    { value: number | null; unit: string; quality: 'valid' | 'missing' | 'invalid' | 'stale' }>>;
  alarm: { gas_level: 'normal' | 'warning' | 'critical' | 'unknown'; sensor_fault: boolean; triggered: string[]; rule_set_id: string };
}

export interface LegacyTelemetry {
  time?: string;
  worker_id?: string;
  device_id?: string;
  sensor_id?: string;
  zone?: string;
  battery?: number;
  latitude?: number;
  longitude?: number;
  gas_co?: number;
  gas_h2s?: number;
  gas_o2?: number;
  gas_ch4?: number;
  o2_level?: number;
  temperature?: number;
  humidity?: number;
  pm25?: number;
  noise?: number;
}

export interface Toast {
  id: number;
  text: string;
  level: AlertPriority;
}
