import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MineStore } from './mine-store';
import { BackendSnapshot } from './models';
import { seedConfig, seedDevices, seedWorkers, seedZones } from './seed';

class Stream {
  static latest: Stream;
  private listener: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  constructor() { Stream.latest = this; }
  addEventListener(_type: string, callback: (event: MessageEvent) => void): void { this.listener = callback; }
  close(): void { this.closed = true; }
  emit(data: BackendSnapshot): void { this.listener?.({ data: JSON.stringify(data) } as MessageEvent); }
}

function snapshot(serverTime = Date.now()): BackendSnapshot {
  const zones = seedZones(serverTime);
  const workers = seedWorkers(serverTime, zones).slice(0, 1);
  const devices = seedDevices(serverTime, workers).slice(0, 1);
  devices[0] = { ...devices[0], id: 'DEVICE-EXTERNAL', source: 'PROTEUS', battery: null,
    signal: null, kind: 'wearable', reading: { o2: 20.9, co: 4, h2s: .3, lel: 1, co2: 700, no2: .1, temp: 24, hum: null } };
  workers[0].deviceId = devices[0].id;
  return { serverTime, revision: 1, zones, workers, devices, alerts: [], events: [], readings: [], routes: [], refuges: [],
    config: { thresholds: seedConfig().thresholds }, stats: { messages: 1, rejected: 0, last_received_at: serverTime / 1000 },
    connection: { connected: true, host: '127.0.0.1', port: 1883, lastError: null },
    ml: { available: true, metadata: { version: 'test' }, devices: [{ deviceId: devices[0].id, zoneId: workers[0].zoneId,
      status: 'unavailable', reason: 'Sensor portátil', predictions: [], minutes: 0, profile: null }] } };
}

function store(): MineStore {
  TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'browser' }] });
  return TestBed.inject(MineStore);
}

describe('Integración de telemetría externa', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    vi.stubGlobal('EventSource', Stream);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('espera datos externos y conserva null sin generar muestras locales', () => {
    const s = store();
    expect(s.devices()).toEqual([]);
    expect(s.readings()).toEqual([]);
    Stream.latest.emit(snapshot());
    vi.advanceTimersByTime(10000);
    expect(s.devices()).toHaveLength(1);
    expect(s.devices()[0].id).toBe('DEVICE-EXTERNAL');
    expect(s.devices()[0].battery).toBeNull();
    expect(s.devices()[0].reading?.hum).toBeNull();
    expect(s.sim().state).toBe('stopped');
    expect(s.state().tick).toBe(0);
  });

  it('marca datos no disponibles al perder conexión y recupera el estado por snapshot', () => {
    const s = store();
    Stream.latest.emit(snapshot());
    expect(s.deviceConnected(s.devices()[0])).toBe(true);
    Stream.latest.onerror?.();
    expect(s.deviceConnected(s.devices()[0])).toBe(false);
    expect(s.zoneRisk(s.zones()[0])).toBe(-1);
    expect(s.sim().state).toBe('stopped');
    Stream.latest.emit(snapshot(Date.now() + 1));
    expect(s.deviceConnected(s.devices()[0])).toBe(true);
  });

  it('restaura la demostración previa y descarta entregas de conexiones antiguas', () => {
    localStorage.setItem('minesafe.cloud.v3.connection', JSON.stringify({ telemetryMode: 'simulador' }));
    const s = store();
    s.setSimulationState('paused');
    s.updateWorker(s.workers()[0].id, { name: 'Operadora conservada' });
    const original = JSON.stringify(s.workers());
    s.updateConfig({ telemetryMode: 'sse' });
    const old = Stream.latest;
    old.emit(snapshot());
    expect(s.devices()[0].id).toBe('DEVICE-EXTERNAL');
    s.updateConfig({ telemetryMode: 'simulador' });
    old.emit(snapshot(Date.now() + 1000));
    expect(JSON.stringify(s.workers())).toBe(original);
    expect(s.sim().state).toBe('paused');
  });

  it('un rechazo HTTP no se presenta como un cambio guardado', async () => {
    const s = store();
    Stream.latest.emit(snapshot());
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ detail: 'Conflicto de asignación' }) }));
    const before = JSON.stringify(s.devices());
    const result = await s.registerMaintenance('DEVICE-EXTERNAL', 'Prueba');
    expect(result).toBe('Conflicto de asignación');
    expect(JSON.stringify(s.devices())).toBe(before);
  });
});
