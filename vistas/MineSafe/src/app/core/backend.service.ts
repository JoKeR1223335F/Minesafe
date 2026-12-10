import { Injectable, OnDestroy, signal } from '@angular/core';
import { BackendSnapshot, MineConfig, MineEvent, MlProfileSample, MlSituationReport, StoredReading } from './models';

export interface SituationReportsPage {
  items: MlSituationReport[];
  nextBefore: number | null;
}

export interface AccountInput {
  username: string;
  password: string;
  role: 'Administrador' | 'Supervisor' | 'Trabajador';
  workerId?: string;
}

interface Session {
  required: boolean;
  user: { id: string; username: string; role: AccountInput['role']; workerId: string | null } | null;
}

export interface HistoryResponse {
  readings: StoredReading[];
  events: MineEvent[];
  totalReadings: number;
  totalEvents: number;
  limit: number;
  offset: number;
}

export interface EnvironmentStats {
  zoneId: string; samples: number; o2: number | null; co: number | null;
  h2s: number | null; coMax: number | null; h2sMax: number | null;
}

@Injectable({ providedIn: 'root' })
export class BackendService implements OnDestroy {
  readonly status = signal<'offline' | 'connecting' | 'online'>('offline');
  readonly message = signal('Backend desconectado');
  readonly snapshot = signal<BackendSnapshot | null>(null);
  readonly session = signal<Session>({ required: false, user: null });
  private source: EventSource | WebSocket | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private generation = 0;
  private lastReceived = 0;
  private base = 'http://127.0.0.1:8000/api';
  private apply: ((value: BackendSnapshot) => void) | null = null;

  connect(config: MineConfig, apply: (value: BackendSnapshot) => void): void {
    this.disconnect();
    const generation = this.generation;
    this.apply = apply;
    this.snapshot.set(null);
    const url = new URL(config.telemetryEndpoint, window.location.origin);
    const ws = config.telemetryMode === 'websocket';
    url.protocol = ws ? (url.protocol === 'https:' || url.protocol === 'wss:' ? 'wss:' : 'ws:') :
      (url.protocol === 'wss:' || url.protocol === 'https:' ? 'https:' : 'http:');
    url.pathname = url.pathname.replace(/\/(stream|ws)\/?$/, ws ? '/ws' : '/stream');
    const api = new URL(url);
    api.protocol = api.protocol === 'wss:' || api.protocol === 'https:' ? 'https:' : 'http:';
    api.pathname = api.pathname.replace(/\/telemetry\/(stream|ws)\/?$/, '');
    this.base = api.href.replace(/\/$/, '');
    this.status.set('connecting');
    this.message.set('Conectando al backend…');
    void this.refreshSession(generation);
    const receive = (data: string) => {
      if (generation !== this.generation) return;
      try {
        const snapshot = JSON.parse(data) as BackendSnapshot;
        if (!Array.isArray(snapshot.devices) || !snapshot.connection || !Array.isArray(snapshot.zones)) {
          throw new Error('Contrato de estado inválido');
        }
        this.lastReceived = Date.now();
        this.status.set('online');
        this.message.set(snapshot.operational === false ? 'Réplica cloud · solo consulta' :
          snapshot.connection.connected ? 'API y MQTT conectados' : 'API conectada · MQTT desconectado');
        this.accept(snapshot);
      } catch {
        this.message.set('El servidor envió un estado inválido');
      }
    };
    const lost = () => {
      if (generation !== this.generation) return;
      this.status.set('offline');
      this.message.set('Sin conexión al backend · reconectando…');
      if (this.session().required) void this.refreshSession(generation);
    };
    if (ws) {
      const socket = new WebSocket(url);
      this.source = socket;
      socket.onmessage = (event) => receive(String(event.data));
      socket.onerror = lost;
      socket.onclose = () => {
        lost();
        if (generation === this.generation) this.retry = setTimeout(() => this.connect(config, apply), 2000);
      };
    } else {
      const source = new EventSource(url, { withCredentials: true });
      this.source = source;
      source.addEventListener('snapshot', (event) => receive((event as MessageEvent).data));
      source.onerror = lost;
    }
    this.lastReceived = Date.now();
    this.watchdog = setInterval(() => {
      if (Date.now() - this.lastReceived > 15000) lost();
    }, 5000);
  }

  private accept(snapshot: BackendSnapshot): void {
    if (snapshot.serverTime < (this.snapshot()?.serverTime ?? 0)) return;
    this.snapshot.set(snapshot);
    this.apply?.(snapshot);
  }

  async command(name: string, data: unknown, user: string): Promise<void> {
    const generation = this.generation;
    const snapshot = await this.request('/commands', { name, data, user }) as BackendSnapshot;
    if (generation === this.generation) this.accept(snapshot);
  }

  async warning(deviceId: string, user: string): Promise<void> {
    await this.request(`/devices/${encodeURIComponent(deviceId)}/warning?user=${encodeURIComponent(user)}`, {});
  }

  async history(from: number, to: number, zone: string, worker: string, offset = 0): Promise<HistoryResponse> {
    const params = new URLSearchParams({ since: String(from / 1000), until: String(to / 1000), limit: '5000', offset: String(offset) });
    if (zone) params.set('zone', zone);
    if (worker) params.set('worker', worker);
    const response = await fetch(`${this.base}/history?${params}`, { credentials: 'include', signal: AbortSignal.timeout(7000) });
    if (!response.ok) throw new Error('No se pudo consultar el historial del servidor.');
    return response.json() as Promise<HistoryResponse>;
  }

  async statistics(days: number): Promise<EnvironmentStats[]> {
    const response = await fetch(`${this.base}/stats?days=${days}`, { credentials: 'include', signal: AbortSignal.timeout(7000) });
    if (!response.ok) throw new Error('No se pudieron cargar las estadísticas del servidor.');
    return (await response.json()).environment;
  }

  async situationReports(active: boolean, before: number | null, signal: AbortSignal, zone = ''): Promise<SituationReportsPage> {
    const params = new URLSearchParams({ active: String(active) });
    if (before !== null) params.set('before', String(before));
    if (zone) params.set('zone', zone);
    const response = await fetch(`${this.base}/ai/reports?${params}`, {
      credentials: 'include',
      signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
    });
    if (!response.ok) throw new Error('No se pudieron consultar los reportes de IA.');
    return response.json() as Promise<SituationReportsPage>;
  }

  async profileHistory(device: string, zone: string, version: string, until: number | null, signal: AbortSignal): Promise<MlProfileSample[]> {
    const params = new URLSearchParams({ device, zone, version });
    if (until !== null) params.set('until', String(until));
    const response = await fetch(`${this.base}/ai/profile-history?${params}`, {
      credentials: 'include',
      signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
    });
    if (!response.ok) throw new Error('No se pudo consultar la evolución de K-means.');
    return (await response.json() as { items: MlProfileSample[] }).items;
  }

  async incident(id: string): Promise<unknown | null> {
    const response = await fetch(`${this.base}/incidents/${encodeURIComponent(id)}`,
      { credentials: 'include', signal: AbortSignal.timeout(7000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('No se pudo consultar el informe.');
    return response.json();
  }

  async login(username: string, password: string): Promise<void> {
    await this.post('/session/login', { username, password });
    // Verificar que el navegador conserve la cookie antes de abrir el stream.
    await this.refreshSession(this.generation);
    if (!this.session().user) throw new Error('La sesión requiere que Angular y la API usen el mismo nombre de host.');
  }

  async logout(): Promise<void> {
    this.session.set(await this.post('/session/logout', {}) as Session);
  }

  async saveAccount(data: AccountInput): Promise<void> {
    await this.request('/accounts', data);
  }

  private async refreshSession(generation: number): Promise<void> {
    try {
      const response = await fetch(this.base + '/session', { credentials: 'include', signal: AbortSignal.timeout(4000) });
      if (!response.ok) return;
      const session = await response.json() as Session;
      if (generation !== this.generation || typeof session.required !== 'boolean') return;
      this.session.set(session);
      if (session.required && !session.user) this.message.set('Se requiere sesión en el servidor');
    } catch { /* La reconexión del stream informa una caída del servidor. */ }
  }

  private async request(path: string, body: unknown): Promise<unknown> {
    if (this.status() !== 'online') throw new Error('El backend está desconectado.');
    return this.post(path, body);
  }

  private async post(path: string, body: unknown): Promise<unknown> {
    const response = await fetch(this.base + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), credentials: 'include', signal: AbortSignal.timeout(7000),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(typeof result.detail === 'string' ? result.detail : 'El servidor rechazó los datos de la operación.');
    }
    return result;
  }

  disconnect(): void {
    this.generation++;
    this.source?.close();
    this.source = null;
    if (this.retry) clearTimeout(this.retry);
    if (this.watchdog) clearInterval(this.watchdog);
    this.retry = this.watchdog = null;
    this.status.set('offline');
    this.apply = null;
  }

  ngOnDestroy(): void { this.disconnect(); }
}
