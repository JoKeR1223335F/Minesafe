import { Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  GasReading,
  MlPrediction,
  MlWindowRow,
  MineConfig,
  MlDeviceResult,
} from './models';
import { MineStore } from './mine-store';
import { GAS_META } from './seed';
import { clamp } from './format';

export interface HistoryPoint extends GasReading {
  ts: number;
}

interface ModelInsight {
  gas: 'co' | 'h2s' | 'o2';
  mae: number;
  coverage: number;
  safeCoverage: number;
  unit: string;
}

interface ClusterProfile {
  id: number;
  fraction: number | null;
  co: number;
  h2s: number;
  o2: number;
  label: string;
}

export interface MlInsights {
  experiment: string;
  executedAt: string;
  synthetic: boolean;
  horizonMin: number;
  models: ModelInsight[];
  clusters: ClusterProfile[];
  silhouette: number;
  limitations: string[];
}

const FALLBACK_INSIGHTS: MlInsights = {
  experiment: 'minesafe_gpr_kmeans_pilot_v1',
  executedAt: '2026-12-08T14:45:36Z',
  synthetic: true,
  horizonMin: 15,
  models: [
    { gas: 'co', mae: 0.738, coverage: 0.991, safeCoverage: 0.578, unit: 'ppm' },
    { gas: 'h2s', mae: 0.42, coverage: 0.966, safeCoverage: 1, unit: 'ppm' },
    { gas: 'o2', mae: 0.0535, coverage: 0.988, safeCoverage: 0, unit: '%' },
  ],
  clusters: [
    { id: 0, fraction: 0.9824, co: 4.1, h2s: 0.56, o2: 20.84, label: 'Fondo operacional' },
    { id: 1, fraction: 0.0103, co: 35.73, h2s: 0.53, o2: 19.9, label: 'CO elevado' },
    { id: 2, fraction: 0.0073, co: 4.87, h2s: 15.68, o2: 20.83, label: 'H₂S elevado' },
  ],
  silhouette: 0.866,
  limitations: [
    'Datos sintéticos; no sustituyen una validación con operación real.',
    'GPR se evaluó con un sensor fijo y estadísticas zonales, no distancias espaciales.',
    'K-means describe perfiles de gas; no identifica minerales.',
  ],
};

function sigmoid(value: number): number {
  return 1 / (1 + Math.exp(-clamp(value, -30, 30)));
}

function mean(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function std(values: number[]): number {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

@Injectable({ providedIn: 'root' })
export class MlService {
  private readonly store = inject(MineStore);
  private reportVersion = '';
  readonly backendStatus = signal<'unknown' | 'online' | 'offline'>('unknown');
  readonly backendMessage = signal('Modelo local de respaldo');
  readonly insights = signal<MlInsights>(FALLBACK_INSIGHTS);
  readonly insightsLoaded = signal(false);

  readonly modelSummary = computed(() =>
    this.insights().models.map((model) => ({
      ...model,
      label: GAS_META[model.gas].name,
    })),
  );

  constructor() {
    void this.loadInsights();
    effect(() => {
      if (!this.store.external()) return;
      const snapshot = this.store.backend.snapshot();
      this.backendStatus.set(this.store.backend.status() === 'online' ? 'online' : 'offline');
      this.backendMessage.set(snapshot?.ml.available ? 'Modelos entrenados disponibles' : 'Modelos no disponibles');
      const version = snapshot?.ml.metadata?.version;
      if (version && version !== this.reportVersion) {
        this.reportVersion = version;
        void this.loadBackendInsights(this.store.config().mlEndpoint);
      }
    });
  }

  async loadBackendInsights(endpoint: string): Promise<void> {
    try {
      const response = await fetch(`${endpoint.replace(/\/$/, '')}/report`, { credentials: 'include', signal: AbortSignal.timeout(5000) });
      if (!response.ok) return;
      const report = await response.json();
      this.insights.set({
        experiment: 'causal-core-gases-v1 · ' + report.metadata.version,
        executedAt: report.metadata.version, synthetic: true, horizonMin: 15,
        models: (['co', 'h2s', 'o2'] as const).map((gas) => {
          const score = report.forecast[gas + ':15'].forecast;
          return { gas, mae: score.all.gpr_mae, coverage: score.all.coverage95,
            safeCoverage: score.before_crossing.coverage95 ?? 0, unit: GAS_META[gas].unit };
        }),
        clusters: report.profiles.centers.map((center: { co: number; h2s: number; o2: number }, id: number) =>
          ({ ...center, id, fraction: null, label: 'Perfil gaseoso ' + id })),
        silhouette: report.profiles.test_silhouette,
        limitations: ['Entrenamiento sintético con separación temporal purgada.', 'Solo sensores fijos con continuidad temporal.', 'K-means no identifica minerales.'],
      });
      this.insightsLoaded.set(true);
    } catch { /* El reporte no reemplaza las lecturas ni las reglas. */ }
  }

  async loadInsights(): Promise<void> {
    try {
      const response = await fetch('/ml/resultado_gpr_kmeans.json', { cache: 'no-store' });
      if (!response.ok) return;
      const raw = (await response.json()) as any;
      if (this.reportVersion) return;
      const models: ModelInsight[] = (['co', 'h2s', 'o2'] as const).map((gas) => {
        const result = raw?.gpr?.results?.[gas];
        return {
          gas,
          mae: Number(result?.models?.gpr?.all?.mae ?? 0),
          coverage: Number(result?.models?.gpr?.all?.coverage_95 ?? 0),
          safeCoverage: Number(result?.models?.gpr?.safe_now_crosses_within_15min?.coverage_95 ?? 0),
          unit: String(result?.unit ?? GAS_META[gas].unit),
        };
      });
      const profiles = Array.isArray(raw?.kmeans?.profiles) ? raw.kmeans.profiles : [];
      const clusters: ClusterProfile[] = profiles.map((profile: any) => {
        const id = Number(profile?.cluster_id ?? 0);
        const centroid = profile?.train_centroid_original_units ?? {};
        return {
          id,
          fraction: Number(profile?.test_fraction ?? 0),
          co: Number(centroid?.co ?? 0),
          h2s: Number(centroid?.h2s ?? 0),
          o2: Number(centroid?.o2 ?? 0),
          label: id === 0 ? 'Fondo operacional' : Number(centroid?.co ?? 0) > 20 ? 'CO elevado' : 'H₂S elevado',
        };
      });
      this.insights.set({
        experiment: String(raw?.experiment ?? FALLBACK_INSIGHTS.experiment),
        executedAt: String(raw?.executed_at_utc ?? FALLBACK_INSIGHTS.executedAt),
        synthetic: Boolean(raw?.data?.synthetic ?? true),
        horizonMin: Number(raw?.horizon_min ?? 15),
        models: models.some((model) => model.mae > 0) ? models : FALLBACK_INSIGHTS.models,
        clusters: clusters.length ? clusters : FALLBACK_INSIGHTS.clusters,
        silhouette: Number(raw?.kmeans?.test_silhouette_sample_2000 ?? FALLBACK_INSIGHTS.silhouette),
        limitations: Array.isArray(raw?.limitations) ? raw.limitations.slice(0, 4) : FALLBACK_INSIGHTS.limitations,
      });
      this.insightsLoaded.set(true);
    } catch {
      // El tablero funciona con la copia de referencia si el activo no está disponible.
    }
  }

  /**
   * Inferencia local de respaldo. Usa las mismas familias de variables que
   * `servicios/minesafe-ai/features.py` (nivel, tendencia, aceleración, dispersión
   * y vecinos), pero no reemplaza al modelo entrenado. Se etiqueta como local.
   */
  scoreLocal(
    deviceId: string,
    workerId: string | null,
    zone: string,
    history: HistoryPoint[],
    neighbors: GasReading,
    config: MineConfig,
    now = Date.now(),
  ): MlPrediction[] {
    const points = history.slice(-30);
    if (this.store.external() || points.some((point) => point.co === null || point.h2s === null || point.o2 === null)) return [];
    if (points.length < 5) return [];
    const predictions: MlPrediction[] = [];

    const build = (gas: 'co' | 'h2s' | 'o2'): MlPrediction => {
      const values = points.map((point) => point[gas]!);
      const current = values[values.length - 1];
      const d5 = current - values[Math.max(0, values.length - 6)];
      const d15 = current - values[Math.max(0, values.length - 16)];
      const avg = mean(values.slice(-15));
      const deviation = std(values.slice(-15));
      const acceleration = d5 - (values[Math.max(0, values.length - 6)] - values[Math.max(0, values.length - 11)]);
      const threshold = config.thresholds[gas].warning;
      let probability: number;
      let forecast: number;

      if (gas === 'o2') {
        const drop = Math.max(0, threshold - current);
        const forecastDrop = Math.max(0, threshold - (current + (d15 / Math.max(1, points.length - 1)) * 15));
        probability = sigmoid(-6.2 + 2.4 * drop + 2.8 * forecastDrop + 0.1 * acceleration);
        forecast = clamp(current + (d15 / Math.max(1, points.length - 1)) * 15, 14, 21.5);
      } else {
        const ratio = current / threshold;
        const averageRatio = avg / threshold;
        const trendRatio = d15 / threshold;
        const neighborRatio = (neighbors[gas] ?? 0) / threshold;
        probability = sigmoid(
          -6.4 + 3.2 * averageRatio + 2.5 * ratio + 11 * trendRatio + 0.9 * (deviation / threshold) + 0.6 * neighborRatio,
        );
        forecast = Math.max(0, current + (d15 / Math.max(1, points.length - 1)) * 15);
      }

      return {
        deviceId,
        workerId,
        gas,
        value: Number(current.toFixed(2)),
        forecast: Number(forecast.toFixed(2)),
        probability: Number(clamp(probability, 0.001, 0.999).toFixed(3)),
        threshold,
        horizonMin: 15,
        source: 'local',
        updatedAt: now,
      };
    };

    (['co', 'h2s', 'o2'] as const).forEach((gas) => {
      const point = build(gas);
      if (point.probability >= 0.35 || gas === 'o2') predictions.push({ ...point, workerId });
    });
    return predictions;
  }

  toWindow(deviceId: string, zone: string, history: HistoryPoint[]): MlWindowRow[] {
    return history.slice(-60).map((point) => ({
      time: new Date(point.ts).toISOString(),
      sensor_id: deviceId,
      zone,
      co: point.co,
      h2s: point.h2s,
      o2: point.o2,
      temp: point.temp,
      hum: point.hum,
    }));
  }

  async predictRemote(deviceId: string, zone: string, history: HistoryPoint[], endpoint: string): Promise<MlPrediction[] | null> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const response = await fetch(`${endpoint.replace(/\/$/, '')}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sensor_id: deviceId, zone, window: this.toWindow(deviceId, zone, history) }),
        credentials: 'include', signal: controller.signal,
      });
      clearTimeout(timer);
      if (!response.ok) throw new Error(String(response.status));
      const payload = (await response.json()) as { predictions?: MlPrediction[] };
      this.backendStatus.set('online');
      this.backendMessage.set('API de IA conectada');
      return Array.isArray(payload.predictions)
        ? payload.predictions.map((prediction) => ({ ...prediction, source: 'backend' as const }))
        : [];
    } catch {
      this.backendStatus.set('offline');
      this.backendMessage.set('API no disponible: se usa el modelo local de respaldo');
      return null;
    }
  }

  async testConnection(endpoint: string): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const response = await fetch(`${endpoint.replace(/\/$/, '')}/health`, { credentials: 'include', signal: controller.signal });
      clearTimeout(timer);
      const contentType = response.headers.get('content-type') ?? '';
      // Un fallback de SPA puede responder 200 con HTML. Eso no es una API.
      if (!response.ok || contentType.includes('text/html')) {
        throw new Error(response.ok ? 'Respuesta HTML: no es una API' : String(response.status));
      }
      const payload = await response.json();
      this.backendStatus.set('online');
      this.backendMessage.set(payload.available ? 'API de IA y modelos disponibles' : 'API disponible · modelos no cargados');
      return true;
    } catch {
      this.backendStatus.set('offline');
      this.backendMessage.set('No se pudo conectar con la API de IA');
      return false;
    }
  }

  async predictDevice(deviceId: string, zone: string, endpoint: string): Promise<MlDeviceResult | null> {
    try {
      const response = await fetch(`${endpoint.replace(/\/$/, '')}/predict`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sensor_id: deviceId, zone }), credentials: 'include', signal: AbortSignal.timeout(7000),
      });
      if (!response.ok) throw new Error(String(response.status));
      const result = await response.json() as MlDeviceResult;
      this.backendStatus.set('online');
      this.backendMessage.set(result.reason || 'Inferencia completada');
      return result;
    } catch {
      this.backendStatus.set('offline');
      this.backendMessage.set('No se pudo consultar el servicio ML');
      return null;
    }
  }
}
