import {
  Alert,
  Device,
  GasKey,
  GasMeta,
  GasReading,
  NumericReading,
  Level,
  MineConfig,
  MineEvent,
  StoredReading,
  Worker,
  Zone,
} from './models';
import { MARCONA } from './marcona';

export const LEVELS: Level[] = [
  { id: 1, depth: 350, name: 'Nivel −350 m' },
  { id: 2, depth: 450, name: 'Nivel −450 m' },
  { id: 3, depth: 550, name: 'Nivel −550 m' },
];

export const GAS_META: Record<GasKey, GasMeta> = {
  o2: {
    key: 'o2',
    code: 'GAS-O2',
    name: 'Oxígeno',
    formula: 'O₂',
    unit: '%',
    description: 'Gas vital. Se vigila el déficit y el exceso de oxígeno en el aire de la labor.',
    direction: 'min',
    warning: 19.5,
    critical: 18,
    color: 'oklch(0.55 0.15 250)',
  },
  co: {
    key: 'co',
    code: 'GAS-CO',
    name: 'Monóxido de carbono',
    formula: 'CO',
    unit: 'ppm',
    description: 'Gas inodoro e incoloro producto de combustión incompleta (explosivos y motores).',
    direction: 'max',
    warning: 25,
    critical: 50,
    color: 'oklch(0.55 0.02 255)',
  },
  h2s: {
    key: 'h2s',
    code: 'GAS-H2S',
    name: 'Sulfuro de hidrógeno',
    formula: 'H₂S',
    unit: 'ppm',
    description: 'Gas tóxico con olor a huevo podrido; puede anular el olfato.',
    direction: 'max',
    warning: 10,
    critical: 20,
    color: 'oklch(0.78 0.15 80)',
  },
  lel: {
    key: 'lel',
    code: 'GAS-LEL',
    name: 'Gas combustible',
    formula: 'LEL',
    unit: '% LEL',
    description: 'Mezcla inflamable medida como porcentaje del límite inferior de explosividad.',
    direction: 'max',
    warning: 10,
    critical: 20,
    color: 'oklch(0.58 0.2 28)',
  },
  co2: {
    key: 'co2',
    code: 'GAS-CO2',
    name: 'Dióxido de carbono',
    formula: 'CO₂',
    unit: 'ppm',
    description: 'Asfixiante simple; se acumula en labores profundas y poco ventiladas. Medición fija.',
    direction: 'max',
    warning: 5000,
    critical: 30000,
    color: 'oklch(0.55 0.15 305)',
    fixedOnly: true,
  },
  no2: {
    key: 'no2',
    code: 'GAS-NO2',
    name: 'Dióxido de nitrógeno',
    formula: 'NO₂',
    unit: 'ppm',
    description: 'Gas irritante generado por voladuras y motores diésel. Medición fija.',
    direction: 'max',
    warning: 3,
    critical: 10,
    color: 'oklch(0.6 0.14 150)',
    fixedOnly: true,
  },
};

export const GAS_ORDER: GasKey[] = ['o2', 'co', 'h2s', 'lel', 'co2', 'no2'];

export const PERSONAL_GASES: GasKey[] = ['o2', 'co', 'h2s', 'lel'];

const ZONE_LAYOUT = [
  { letter: 'A', name: 'Rampa Principal', x: 40, y: 40, w: 220, h: 130, restricted: false },
  { letter: 'B', name: 'Galería Norte', x: 295, y: 40, w: 220, h: 130, restricted: false },
  { letter: 'C', name: 'Galería Este', x: 550, y: 40, w: 220, h: 130, restricted: false },
  { letter: 'D', name: 'Cámara de Chancado', x: 40, y: 250, w: 220, h: 140, restricted: false },
  { letter: 'E', name: 'Cámara de Voladura', x: 295, y: 250, w: 220, h: 140, restricted: true },
  { letter: 'F', name: 'Taller y Punto de Control', x: 550, y: 250, w: 220, h: 140, restricted: false },
];

const NAMES = [
  'Luis Huamán Quispe',
  'María Flores Torres',
  'Pedro Rojas Mamani',
  'Rosa Chávez Ramos',
  'Julio Vargas Castillo',
  'Elena Salazar Medina',
  'Marco Cárdenas Paredes',
  'Carmen Ccori Soto',
  'Hugo Guerra Lizarraga',
  'Patricia Quispe Flores',
  'Víctor Huamán Rojas',
  'Sofía Torres Vargas',
  'Raúl Mamani Ccori',
  'Diana Chávez Paredes',
  'Óscar Flores Soto',
  'Gloria Rojas Guerra',
  'Iván Salazar Ramos',
  'Teresa Medina Castillo',
  'Mario Paredes Huamán',
  'Nelly Cárdenas Quispe',
];

const CARGOS = [
  'Operador de perforación',
  'Técnico de ventilación',
  'Electricista',
  'Mecánico de mina',
  'Topógrafo',
  'Operador de scoop',
  'Prevencionista',
  'Supervisor de turno',
];

const CONTRATISTAS = [
  'Shougang Hierro Perú S.A.A. (propio)',
  'Contratista Minera Andina S.A.C. (ficticio)',
  'Servicios Geotécnicos del Sur S.A.C. (ficticio)',
  'Perforaciones Pacífico S.A.C. (ficticio)',
];

const SHIFTS: Worker['shift'][] = ['Mañana', 'Tarde', 'Noche'];
const BLOOD = ['O+', 'O−', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−'];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function isoDaysAgo(now: number, days: number): string {
  return new Date(now - days * 86_400_000).toISOString().slice(0, 10);
}

export function normalReading(level: 1 | 2 | 3, random: () => number): GasReading {
  return {
    o2: round(20.9 - (level - 1) * 0.2 + (random() - 0.5) * 0.08, 2),
    co: round(3 + random() * 2 + (level - 1) * 0.4, 1),
    h2s: round(0.2 + random() * 0.25, 2),
    lel: round(0.3 + random() * 0.4, 1),
    co2: Math.round(600 + (level - 1) * 900 + random() * 60),
    no2: round(0.06 + random() * 0.08, 2),
    temp: round(22 + (level - 1) * 3 + (random() - 0.5) * 0.8, 1),
    hum: Math.round(70 + (level - 1) * 4 + (random() - 0.5) * 3),
  };
}

export function seedZones(now: number): Zone[] {
  const random = mulberry32(41);
  const zones: Zone[] = [];
  for (const level of LEVELS) {
    for (const layout of ZONE_LAYOUT) {
      zones.push({
        id: `${level.depth}-${layout.letter}`,
        level: level.id,
        depth: level.depth,
        name: layout.name,
        x: layout.x,
        y: layout.y,
        w: layout.w,
        h: layout.h,
        restricted: layout.restricted,
        monitored: true,
        reading: normalReading(level.id, random),
        unknownSubstance: false,
        vent: round(1.2 + random() * 0.8, 2),
      });
    }
  }
  const coZone = zones.find((z) => z.id === '450-C');
  if (coZone) {
    coZone.reading = { ...coZone.reading, co: 31.3, temp: 25.8 };
  }
  const h2sZone = zones.find((z) => z.id === '550-B');
  if (h2sZone) {
    h2sZone.reading = { ...h2sZone.reading, h2s: 11.2 };
  }
  const co2Zone = zones.find((z) => z.id === '350-F');
  if (co2Zone) {
    co2Zone.reading = { ...co2Zone.reading, co2: 5320 };
  }
  return zones;
}

export function seedWorkers(now: number, zones: Zone[]): Worker[] {
  const random = mulberry32(7);
  const workers: Worker[] = [];
  for (let i = 0; i < 20; i++) {
    const zone = zones[i % 18];
    const id = `TR-${String(i + 1).padStart(3, '0')}`;
    const certLevels = zone.level === 3 ? ['N1', 'N2', 'N3'] : [`N${zone.level}`, `N${(zone.level % 3) + 1}`];
    workers.push({
      id,
      name: NAMES[i],
      cargo: CARGOS[i % CARGOS.length],
      contractor: CONTRATISTAS[i % CONTRATISTAS.length],
      shift: SHIFTS[i % 3],
      status: i === 18 ? 'Vacaciones' : 'Activo',
      zoneId: zone.id,
      level: zone.level,
      x: zone.x + 35 + random() * (zone.w - 70),
      y: zone.y + 40 + random() * (zone.h - 75),
      deviceId: `IoT-${String(i + 1).padStart(3, '0')}`,
      certs: zone.restricted ? [...certLevels, 'E'] : certLevels,
      dni: String(10_000_000 + ((i + 1) * 7_919_117) % 80_000_000),
      blood: BLOOD[i % BLOOD.length],
      allergies: i % 7 === 0 ? 'Alergia a la penicilina' : 'Ninguna registrada',
      emergencyName: ['Rosa Quispe', 'Juan Flores', 'Marta Huamán', 'Luis Ramos'][i % 4] + ' (ficticio)',
      emergencyPhone: '9' + String(10_000_000 + ((i + 1) * 1_234_567) % 80_000_000),
      entry: isoDaysAgo(now, 120 + ((i + 1) * 53) % 1200),
      still: 0,
      sos: false,
      evacuated: false,
      evac: false,
      restrictedAuth: zone.restricted,
    });
  }
  return workers;
}

export function seedDevices(now: number, workers: Worker[]): Device[] {
  const random = mulberry32(19);
  const devices: Device[] = [];
  for (let i = 0; i < 22; i++) {
    const worker = workers[i] ?? null;
    const id = `IoT-${String(i + 1).padStart(3, '0')}`;
    devices.push({
      id,
      model: i % 2 === 0 ? 'MSC-G4 Multigás' : 'MSC-G4 Pro Multigás',
      serial: `SN-MSC-${2_400_000 + (i + 1) * 131}`,
      workerId: worker ? worker.id : null,
      battery: Math.round(46 + random() * 52),
      signal: Math.round(55 + random() * 44),
      online: i !== 18,
      lastSeen: now - (i === 18 ? 900_000 : random() * 4_000),
      lastTick: 0,
      sensors: [...PERSONAL_GASES],
      faults: i === 16 ? { h2s: true } : {},
      active: true,
      reading: null,
      maintenance: [
        { ts: now - 300 * 86_400_000, text: 'Calibración inicial de fábrica' },
        { ts: now - 24 * 86_400_000, text: 'Mantenimiento y calibración periódica' },
      ],
    });
  }
  return devices;
}

export function seedProteusFleet(now: number, zones: Zone[]) {
  const workers: Worker[] = [];
  const devices: Device[] = [];
  if (!zones.length) return { workers, devices };
  for (const [index, point] of MARCONA.fleet.entries()) {
    const zone = zones[index % zones.length];
    const code = point.id.slice(-3);
    const workerId = `TR-PROT-${code}`;
    workers.push({
      id: workerId, name: `Operador virtual ${code}`, cargo: 'Operador de laboratorio',
      contractor: 'Banco Proteus (simulado)', shift: 'Mañana', status: 'Activo',
      zoneId: zone.id, level: zone.level, x: zone.x + 105, y: zone.y + 82,
      deviceId: point.id, certs: [`N${zone.level}`], dni: '', blood: '', allergies: '',
      emergencyName: '', emergencyPhone: '', entry: '', still: 0, sos: false,
      evacuated: false, evac: false, restrictedAuth: zone.restricted,
    });
    devices.push({
      id: point.id, model: 'Proteus · multigás virtual', serial: point.id,
      kind: 'wearable', zoneId: zone.id, workerId, battery: 55 + index % 40, signal: 76 + index % 23,
      online: true, lastSeen: now, lastTick: 0, sensors: [...GAS_ORDER], faults: {}, active: true,
      reading: { ...zone.reading }, maintenance: [], source: 'SIMULATOR',
      position: { latitude: point.latitude, longitude: point.longitude, source: 'SIMULATOR', deviceId: point.id },
    });
  }
  return { workers, devices };
}

export function backendDefaults() {
  const meta = typeof document === 'undefined' ? null : document.querySelector<HTMLMetaElement>('meta[name="minesafe-api"]');
  const api = meta?.content.replace(/\/$/, '') || 'http://127.0.0.1:8000/api';
  return { telemetryMode: 'sse' as const, telemetryEndpoint: `${api}/telemetry/stream`, mlEndpoint: `${api}/ai` };
}

export function seedConfig(): MineConfig {
  return {
    thresholds: {
      o2: { warning: 19.5, critical: 18 },
      co: { warning: 25, critical: 50 },
      h2s: { warning: 10, critical: 20 },
      lel: { warning: 10, critical: 20 },
      co2: { warning: 5000, critical: 30000 },
      no2: { warning: 3, critical: 10 },
    },
    batteryWarning: 20,
    staleTicks: 3,
    immobileTicks: 25,
    role: 'Supervisor',
    user: 'Carlos Mendoza',
    sound: true,
    mlEnabled: true,
    ...backendDefaults(),
  };
}

export function seedAlerts(now: number, workers: Worker[]): Alert[] {
  const random = mulberry32(91);
  const owners = ['Carlos Mendoza', 'Lucía Paredes', 'Jorge Rivas', 'Ana Quispe'];
  const alerts: Alert[] = [];
  const activeSeeds: Array<Partial<Alert> & { type: Alert['type']; description: string; zoneId: string; priority: 1 | 2; gas?: GasKey }> = [
    {
      type: 'gas',
      gas: 'co',
      priority: 1,
      zoneId: '450-C',
      workerId: 'TR-004',
      deviceId: 'IoT-004',
      description: 'CO en 31.3 ppm supera el umbral de advertencia (25 ppm).',
      reading: { o2: 20.7, co: 31.3, h2s: 0.3, lel: 0.5, co2: 1500, no2: 0.1, temp: 25.8, hum: 74 },
    },
    {
      type: 'gas',
      gas: 'h2s',
      priority: 1,
      zoneId: '550-B',
      workerId: 'TR-010',
      deviceId: 'IoT-010',
      description: 'H₂S en 11.2 ppm supera el umbral de advertencia (10 ppm).',
      reading: { o2: 20.5, co: 5.2, h2s: 11.2, lel: 0.6, co2: 2400, no2: 0.1, temp: 28.2, hum: 78 },
    },
    {
      type: 'gas',
      gas: 'co2',
      priority: 1,
      zoneId: '350-F',
      workerId: null,
      deviceId: null,
      description: 'CO₂ en 5320 ppm supera el umbral de advertencia (5000 ppm).',
      reading: { o2: 20.9, co: 4.1, h2s: 0.2, lel: 0.3, co2: 5320, no2: 0.08, temp: 22.4, hum: 70 },
    },
  ];

  activeSeeds.forEach((seed, index) => {
    const ts = now - (18 + index * 26) * 60_000;
    const matchedWorker =
      workers.find((worker) => worker.zoneId === seed.zoneId && worker.status === 'Activo') ??
      workers.find((worker) => worker.id === seed.workerId) ??
      null;
    alerts.push({
      id: `AL-${String(index + 1).padStart(4, '0')}`,
      ts,
      type: seed.type,
      key: `${seed.type}:${seed.gas ?? ''}:${matchedWorker?.deviceId ?? seed.zoneId}`,
      gas: seed.gas ?? null,
      priority: seed.priority,
      workerId: matchedWorker?.id ?? null,
      deviceId: matchedWorker?.deviceId ?? null,
      zoneId: seed.zoneId,
      description: seed.description,
      status: 'Nueva',
      owner: '',
      actions: [],
      ackAt: null,
      resolvedAt: null,
      riskCleared: false,
      reading: seed.reading ?? null,
    });
  });

  const historicalTypes: Array<{ type: Alert['type']; gas?: GasKey; priority: 0 | 1 | 2; text: string }> = [
    { type: 'gas', gas: 'co', priority: 2, text: 'CO superó el umbral crítico durante una voladura.' },
    { type: 'battery', priority: 0, text: 'Batería del monitor por debajo del 20 %.' },
    { type: 'offline', priority: 1, text: 'Dispositivo sin comunicación durante 4 ciclos.' },
    { type: 'sos', priority: 2, text: 'El trabajador activó el botón SOS.' },
    { type: 'gas', gas: 'h2s', priority: 1, text: 'H₂S por encima del umbral de advertencia.' },
    { type: 'sensor', priority: 1, text: 'Sensor de CO sin lectura válida.' },
    { type: 'immobile', priority: 1, text: 'Sin movimiento detectado durante el periodo configurado.' },
    { type: 'restricted', priority: 1, text: 'Ingreso sin autorización a zona restringida.' },
    { type: 'o2', priority: 2, text: 'Oxígeno por debajo del rango permitido.' },
    { type: 'gas', gas: 'lel', priority: 1, text: 'Gas combustible por encima del 10 % LEL.' },
  ];

  historicalTypes.forEach((item, index) => {
    const ts = now - (2 + index * 0.55 + random()) * 86_400_000;
    const worker = workers[(index + 3) % workers.length];
    const owner = owners[index % owners.length];
    const ack = ts + (2 + random() * 9) * 60_000;
    const resolved = ack + (8 + random() * 35) * 60_000;
    alerts.push({
      id: `AL-${String(index + activeSeeds.length + 1).padStart(4, '0')}`,
      ts,
      type: item.type,
      key: `${item.type}:${item.gas ?? ''}:${worker.id}:${index}`,
      gas: item.gas ?? null,
      priority: item.priority,
      workerId: worker.id,
      deviceId: worker.deviceId,
      zoneId: worker.zoneId,
      description: item.text,
      status: 'Resuelta',
      owner,
      actions: [
        { ts: ack, by: owner, text: 'Alerta reconocida' },
        { ts: resolved, by: owner, text: 'Evento atendido y cerrado (dato semilla)' },
      ],
      ackAt: ack,
      resolvedAt: resolved,
      riskCleared: true,
      reading: null,
    });
  });

  return alerts.sort((a, b) => a.ts - b.ts);
}

export function seedReadings(now: number, zones: Zone[]): StoredReading[] {
  const random = mulberry32(123);
  const rows: StoredReading[] = [];
  for (const zone of zones) {
    const base = zone.reading as NumericReading;
    for (let h = 47; h >= 0; h--) {
      const ts = now - h * 3_600_000;
      const wave = Math.sin((h + zone.level * 2) / 4);
      const current = h === 0;
      const reading = current
        ? zone.reading
        : {
            o2: round(base.o2 + wave * 0.08 + (random() - 0.5) * 0.1, 2),
            co: round(Math.max(0, base.co * 0.55 + wave * 1.2 + random() * 1.4), 1),
            h2s: round(Math.max(0, base.h2s * 0.5 + random() * 0.3), 2),
            lel: round(Math.max(0, base.lel * 0.7 + random() * 0.5), 1),
            co2: Math.round(base.co2 * 0.72 + wave * 60 + random() * 90),
            no2: round(base.no2 * 0.8 + random() * 0.05, 2),
            temp: round(base.temp + wave * 0.6 + (random() - 0.5) * 0.5, 1),
            hum: Math.round(base.hum + wave * 2 + (random() - 0.5) * 2),
          };
      rows.push({ ts, zoneId: zone.id, ...reading });
    }
  }
  return rows.sort((a, b) => a.ts - b.ts);
}

export function seedEvents(now: number, alerts: Alert[], workers: Worker[]): MineEvent[] {
  const events: MineEvent[] = [];
  let id = 1;
  for (const alert of alerts) {
    events.push({
      id: id++,
      ts: alert.ts,
      type: alert.type === 'sos' ? 'sos' : 'alerta',
      text: `${alert.id} · ${alert.description}`,
      workerId: alert.workerId,
      deviceId: alert.deviceId,
      zoneId: alert.zoneId,
      priority: alert.priority,
      alertId: alert.id,
    });
    if (alert.ackAt) {
      events.push({
        id: id++,
        ts: alert.ackAt,
        type: 'supervisor',
        text: `${alert.id} reconocida por ${alert.owner}`,
        workerId: alert.workerId,
        deviceId: alert.deviceId,
        zoneId: alert.zoneId,
        priority: null,
        alertId: alert.id,
      });
    }
  }
  workers.slice(0, 12).forEach((worker, index) => {
    events.push({
      id: id++,
      ts: now - (3 + index * 0.22) * 3_600_000,
      type: index % 2 === 0 ? 'conexion' : 'ubicacion',
      text:
        index % 2 === 0
          ? `${worker.deviceId} conectado a la red del nivel ${worker.level}`
          : `${worker.id} cambió de zona: ${worker.zoneId}`,
      workerId: worker.id,
      deviceId: worker.deviceId,
      zoneId: worker.zoneId,
      priority: null,
      alertId: null,
    });
  });
  return events.sort((a, b) => a.ts - b.ts);
}

export function cloneReading(reading: GasReading): GasReading {
  return { ...reading };
}
