import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { deviceOrigin } from '../../core/marcona';
import { MineStore } from '../../core/mine-store';
import { GAS_META } from '../../core/seed';
import { KMeansHistory } from './kmeans-history';

@Component({
  selector: 'app-algorithm-results',
  imports: [DatePipe, DecimalPipe, PercentPipe, RouterLink, KMeansHistory],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card mb-4" aria-labelledby="algorithm-title">
      <header class="card-head">
        <div>
          <h2 id="algorithm-title">Resultados de los algoritmos</h2>
          <div class="card-sub">Detectar un peligro presente, anticipar un cruce y reconocer un patrón inusual.</div>
        </div>
        <span class="badge badge-outline">{{ readyCount() }} de {{ fixed().length }} sensores fijos evaluados</span>
      </header>

      @if (selected(); as device) {
        <div class="row wrap gap-2 mb-4">
          <label for="algorithm-device">Dispositivo</label>
          <select class="input" id="algorithm-device" style="width: auto" [value]="device.id" (change)="select($event)">
            @for (item of devices(); track item.id) {
              <option [value]="item.id" [selected]="item.id === device.id">
                {{ item.id }} · {{ item.kind === 'fixed' ? 'Fijo' : 'Portátil' }}{{ item.zoneId ? ' · ' + item.zoneId : '' }}
              </option>
            }
          </select>
          <span class="badge badge-outline">{{ origin(device) }}</span>
          @if (device.source === 'PROTEUS' && device.id.startsWith('PROTEUS-FIJO-')) {
            <span class="small muted">Banco VSM: ventana inicial de 32 minutos recreada con datos del circuito.</span>
          }
        </div>

        <article class="metric-tile mb-4">
          <h3>Reglas de umbral · actuación inmediata en Edge</h3>
          <p class="small muted">Detectan lecturas fuera de los límites y generan alertas para que el personal pueda intervenir.</p>
          @if (latestAlert(); as alert) {
            <p class="small">
              <b>{{ alert.priority === 2 ? 'Crítica' : alert.priority === 1 ? 'Advertencia' : 'Informativa' }}</b>
              · {{ alert.description }} · {{ alert.ts | date:'dd/MM HH:mm:ss' }}
            </p>
          } @else {
            <p class="small">Sin alertas activas del Edge para este dispositivo.</p>
          }
          <a class="btn btn-secondary btn-sm" routerLink="/alertas">Ver alertas operativas</a>
        </article>

        @let result = selectedResult();
        @if (result?.status === 'ready') {
          <button class="btn btn-secondary btn-sm mb-3" type="button" (click)="downloadEvaluation()">Descargar evaluación IA</button>
          <h3>Cruce de umbral y concentración prevista</h3>
          <p class="small muted">El clasificador estima la probabilidad de cruzar el umbral para priorizar la revisión.
            La regresión estima la concentración; GPR aporta un intervalo estimado del 95 %.</p>
          <div class="table-wrap mb-4">
            <table class="table">
              <thead>
                <tr><th>Gas y horizonte</th><th>Lectura y umbral</th><th>Probabilidad de cruce</th>
                  <th>Regresión boosting</th><th>GPR e intervalo 95 %</th></tr>
              </thead>
              <tbody>
                @for (prediction of result?.predictions ?? []; track prediction.gas) {
                  @let gas = gases[prediction.gas];
                  <tr>
                    <th scope="row">{{ gas.name }} · {{ prediction.horizonMin }} min</th>
                    <td>{{ prediction.value | number:'1.0-2' }} {{ gas.unit }}
                      <div class="tiny muted">Umbral: {{ prediction.threshold | number:'1.0-2' }} {{ gas.unit }}</div></td>
                    <td>
                      @if (prediction.currentlySafe === false) {
                        <strong>Umbral ya cruzado</strong>
                      } @else {
                        <strong>{{ prediction.probability | percent:'1.0-1' }}</strong>
                        <div class="tiny">{{ prediction.confirmed ? 'Aviso confirmado' : 'Sin aviso confirmado' }}
                          @if (prediction.decisionThreshold !== undefined) { · corte {{ prediction.decisionThreshold | percent:'1.0-1' }} }
                        </div>
                      }
                      <div class="tiny muted">{{ classifiers[prediction.classifier ?? 'boosting'] }}</div>
                    </td>
                    <td>{{ prediction.forecast | number:'1.0-2' }} {{ gas.unit }}</td>
                    <td>
                      @if (prediction.gprForecast !== undefined) {
                        {{ prediction.gprForecast | number:'1.0-2' }} {{ gas.unit }}
                        <div class="tiny muted">[{{ prediction.lower95 | number:'1.0-2' }}, {{ prediction.upper95 | number:'1.0-2' }}]</div>
                      } @else { — }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (result?.predictions?.[0]; as latest) {
            <p class="small muted">Muestra: {{ latest.updatedAt | date:'dd/MM/yyyy HH:mm' }} ·
              ventana: {{ result?.minutes }} minutos · modelo {{ latest.modelVersion }} · entrenamiento sintético.</p>
          }
          @if (result?.profile; as profile) {
            <div class="mt-3">
              <article class="metric-tile">
                <h3>Isolation Forest · anomalía multivariable</h3>
                <p class="small muted">Señala ventanas poco habituales para revisar la ventilación o el funcionamiento del sensor.</p>
                <p class="small"><b>{{ profile.anomaly ? 'Anomalía detectada' : 'Sin anomalía' }}</b>
                  <br />Puntuación {{ profile.anomalyScore | number:'1.0-3' }} / límite {{ profile.anomalyLimit | number:'1.0-3' }}</p>
              </article>
            </div>
          }
        } @else if (device.kind === 'fixed') {
          <div class="notice notice-info" role="status">
            Pronóstico y perfiles: {{ result?.reason || 'Esperando la evaluación del backend.' }}
          </div>
        } @else {
          <div class="notice notice-info">Para este portátil se muestran las reglas del Edge. El pronóstico y los perfiles requieren un sensor fijo.</div>
        }
        @if (device.kind === 'fixed' && device.zoneId; as zone) {
          <app-kmeans-history [deviceId]="device.id" [zoneId]="zone"
            [modelVersion]="modelVersion()" [currentAt]="result?.predictions?.[0]?.updatedAt ?? null" />
        }
      } @else {
        <div class="empty">No hay dispositivos con telemetría registrada.</div>
      }
    </section>
  `,
})
export class AlgorithmResults {
  private readonly store = inject(MineStore);
  private readonly preferred = signal('');
  private readonly results = computed(() => this.store.backend.snapshot()?.ml.devices ?? []);
  readonly modelVersion = computed(() => this.store.backend.snapshot()?.ml.metadata?.version ?? '');
  readonly zoneId = input('');
  readonly origin = deviceOrigin;
  readonly gases = GAS_META;
  readonly classifiers = {
    logistic: 'Regresión logística',
    random_forest: 'Random Forest',
    boosting: 'HistGradientBoosting',
  };
  readonly devices = computed(() => this.store.devices()
    .filter(device => !this.zoneId() || device.zoneId === this.zoneId())
    .sort((a, b) => Number(b.kind === 'fixed') - Number(a.kind === 'fixed') || a.id.localeCompare(b.id)));
  readonly fixed = computed(() => this.devices().filter(device => device.kind === 'fixed'));
  readonly readyCount = computed(() => this.results().filter(result =>
    result.status === 'ready' && (!this.zoneId() || result.zoneId === this.zoneId())).length);
  readonly selected = computed(() => {
    const devices = this.devices();
    const ready = new Set(this.results().filter(result => result.status === 'ready').map(result => result.deviceId));
    return devices.find(device => device.id === this.preferred()) ??
      devices.find(device => ready.has(device.id)) ?? devices[0];
  });
  readonly selectedResult = computed(() => this.results().find(result => result.deviceId === this.selected()?.id));
  readonly latestAlert = computed(() => this.store.alerts()
    .filter(alert => alert.deviceId === this.selected()?.id && alert.status !== 'Resuelta')
    .sort((a, b) => b.priority - a.priority || b.ts - a.ts)[0]);

  select(event: Event): void {
    this.preferred.set((event.target as HTMLSelectElement).value);
  }

  downloadEvaluation(): void {
    const result = this.selectedResult();
    if (result?.status !== 'ready') return;
    const evaluation = { exportedAt: new Date().toISOString(), result, operationalAlert: this.latestAlert() ?? null };
    const url = URL.createObjectURL(new Blob([JSON.stringify(evaluation, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `minesafe-evaluacion-${result.deviceId}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
