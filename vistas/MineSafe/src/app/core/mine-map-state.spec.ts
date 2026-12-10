import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MineStore } from './mine-store';
import { MARCONA, inMarconaOutline, isProteusLab, projectMarcona, validPosition } from './marcona';

const STORAGE_KEY = 'minesafe.cloud.v3';

function createStore(): MineStore {
  TestBed.configureTestingModule({
    providers: [{ provide: PLATFORM_ID, useValue: 'browser' }],
  });
  return TestBed.inject(MineStore);
}

describe('Estado persistente del plano', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Aísla la persistencia del almacenamiento experimental de Node 26.
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      get length() { return values.size; },
      clear: () => values.clear(),
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, String(value)); },
      removeItem: (key: string) => { values.delete(key); },
      key: (index: number) => [...values.keys()][index] ?? null,
    } satisfies Storage);
    localStorage.setItem(STORAGE_KEY + '.connection', JSON.stringify({ telemetryMode: 'simulador' }));
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('amplía un estado v3 anterior sin perder trabajadores ni configuración', () => {
    const store = createStore();
    store.setSimulationState('paused');
    const previous = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    delete previous.routes;
    delete previous.refuges;
    previous.workers[0].name = 'Trabajador conservado';
    previous.config.user = 'Supervisora de prueba';
    localStorage.setItem(STORAGE_KEY, JSON.stringify(previous));
    TestBed.resetTestingModule();

    const restored = createStore();
    expect(restored.workers()[0].name).toBe('Trabajador conservado');
    expect(restored.config().user).toBe('Supervisora de prueba');
    expect(restored.routes().map((route) => route.level)).toEqual([1, 2, 3]);
    expect(restored.refuges()).toHaveLength(3);
  });

  it('guarda rutas y refugios por nivel y restaura sus cambios al recargar', () => {
    const store = createStore();
    store.setSimulationState('paused');
    const points = [{ x: 600, y: 210 }, { x: 25, y: 210 }];
    expect(store.addMapRoute(2, 'Ruta de prueba', points)).toBeNull();
    expect(store.addMapRefuge(3, 'Refugio de prueba', { x: 100, y: 300 }, 24)).toBeNull();
    points[0].x = 999; // El editor no debe poder mutar una ruta ya guardada.
    const route = store.routes().find((route) => route.name === 'Ruta de prueba')!;
    store.toggleMapRoute(route.id);
    TestBed.resetTestingModule();

    const restored = createStore();
    expect(restored.routes().find((item) => item.id === route.id)).toMatchObject({
      level: 2, enabled: false, points: [{ x: 600, y: 210 }, { x: 25, y: 210 }],
    });
    expect(restored.refuges().find((refuge) => refuge.name === 'Refugio de prueba'))
      .toMatchObject({ level: 3, capacity: 24, point: { x: 100, y: 300 } });
    expect(restored.events().some((event) => event.text.includes('Ruta de prueba'))).toBe(true);
  });

  it('añade la flota de Proteus a los datos v3 anteriores una sola vez', () => {
    const store = createStore();
    store.setSimulationState('paused');
    const previous = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    delete previous.proteusFleetSeeded;
    previous.devices = previous.devices.filter((device: { id: string }) => !device.id.startsWith('PROTEUS-LAB-'));
    previous.workers = previous.workers.filter((worker: { id: string }) => !worker.id.startsWith('TR-PROT-'));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(previous));
    TestBed.resetTestingModule();

    const restored = createStore();
    const fleet = restored.devices().filter(isProteusLab);
    expect(fleet).toHaveLength(24);
    expect(fleet.every((device) => restored.worker(device.workerId)?.deviceId === device.id)).toBe(true);
    restored.setSimulationState('paused');
    TestBed.resetTestingModule();
    expect(createStore().devices().filter(isProteusLab)).toHaveLength(24);
  });

  it('proyecta la flota en el contorno de Marcona y descarta coordenadas inválidas o fuera de vista', () => {
    for (const position of MARCONA.fleet) {
      expect(projectMarcona(position)).not.toBeNull();
      expect(inMarconaOutline(position)).toBe(true);
    }
    expect(validPosition(undefined)).toBe(false);
    expect(validPosition({ latitude: 91, longitude: -75 })).toBe(false);
    expect(projectMarcona({ latitude: -12.045, longitude: -77.033 })).toBeNull();
  });

  it('no repone elementos que el usuario eliminó al restaurar listas vacías', () => {
    const store = createStore();
    store.setSimulationState('paused');
    for (const route of store.routes()) store.removeMapItem('route', route.id);
    for (const refuge of store.refuges()) store.removeMapItem('refuge', refuge.id);
    TestBed.resetTestingModule();

    const restored = createStore();
    expect(restored.routes()).toEqual([]);
    expect(restored.refuges()).toEqual([]);
  });

  it('rechaza trazados degenerados, coordenadas fuera del plano y capacidades inválidas', () => {
    const store = createStore();
    const routeCount = store.routes().length;
    const refugeCount = store.refuges().length;
    expect(store.addMapRoute(1, 'Ruta', [{ x: 50, y: 50 }])).not.toBeNull();
    expect(store.addMapRoute(1, 'Ruta', [{ x: 50, y: 50 }, { x: 50, y: 50 }])).not.toBeNull();
    expect(store.addMapRoute(1, 'Ruta', [{ x: 50, y: 50 }, { x: 811, y: 50 }])).not.toBeNull();
    expect(store.addMapRefuge(1, 'Refugio', { x: NaN, y: 50 }, 12)).not.toBeNull();
    for (const capacity of [0, 1.5, 1201, NaN]) {
      expect(store.addMapRefuge(1, 'Refugio', { x: 50, y: 50 }, capacity)).not.toBeNull();
    }
    expect(store.routes()).toHaveLength(routeCount);
    expect(store.refuges()).toHaveLength(refugeCount);
  });

  it('mantiene el plano en modo lectura para el rol Observador', () => {
    const store = createStore();
    store.changeLocalRole('Observador');
    const before = JSON.stringify({ routes: store.routes(), refuges: store.refuges() });
    expect(store.addMapRoute(2, 'Ruta', [{ x: 500, y: 211 }, { x: 48, y: 211 }])).not.toBeNull();
    expect(store.addMapRefuge(2, 'Refugio', { x: 100, y: 100 }, 12)).not.toBeNull();
    store.toggleMapRoute(store.routes()[0].id);
    store.removeMapItem('route', store.routes()[0].id);
    store.removeMapItem('refuge', store.refuges()[0].id);
    expect(JSON.stringify({ routes: store.routes(), refuges: store.refuges() })).toBe(before);
  });
});
