import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { MlSituationReport } from '../../core/models';
import { GAS_META } from '../../core/seed';

@Component({
  selector: 'app-situation-card',
  imports: [DatePipe, DecimalPipe, PercentPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let item = report();
    <article class="card">
      <div class="row wrap gap-2 between">
        <span class="badge" [class.badge-critical]="item.kind === 'threshold_exceeded'" [class.badge-warn]="item.kind !== 'threshold_exceeded'">
          {{ titles[item.kind] }}
        </span>
        <span class="small muted">{{ item.closedAt === null ? 'Activo' : closeLabels[item.closeReason ?? 'ended'] }}</span>
      </div>
      <h3 class="mt-2">
        {{ item.zoneId }} · {{ item.prediction ? gasMeta[item.prediction.gas].name : (item.kind === 'anomaly' ? 'Anomalía multivariable' : 'Fuera del perfil gaseoso') }}
      </h3>
      <div class="small muted">{{ item.deviceId }} · {{ item.openedAt | date:'dd/MM HH:mm' }}
        @if (item.source) { · {{ item.source }} }
      </div>
      @if (item.prediction; as prediction) {
        @let unit = gasMeta[prediction.gas].unit;
        @if (item.kind === 'forecast_crossing') {
          <p class="small mt-2"><b>{{ prediction.probability | percent:'1.0-0' }}</b> de cruce en
            <b>{{ prediction.horizonMin }} min</b> · umbral {{ prediction.threshold | number:'1.0-2' }} {{ unit }}</p>
        } @else {
          <p class="small mt-2">Lectura: <b>{{ prediction.value | number:'1.0-2' }} {{ unit }}</b> ·
            umbral del modelo {{ prediction.threshold | number:'1.0-2' }} {{ unit }}</p>
        }
      } @else if (item.profile; as profile) {
        <p class="small mt-2">
          @if (item.kind === 'anomaly') {
            Puntuación <b>{{ profile.anomalyScore | number:'1.0-3' }}</b> · límite {{ profile.anomalyLimit | number:'1.0-3' }}
          } @else {
            Perfil {{ profile.cluster }} · distancia <b>{{ profile.distance | number:'1.0-3' }}</b> · límite {{ profile.distanceLimit | number:'1.0-3' }}
          }
        </p>
      }
      @if (!compact()) {
        <details class="mt-2 small">
          <summary>Evidencia y modelo</summary>
          <div class="mt-2">Algoritmo: <b>{{ algorithmLabels[item.algorithm] ?? item.algorithm }}</b> · versión {{ item.modelVersion }}</div>
          <div>Última muestra: {{ item.sampleAt | date:'dd/MM/yyyy HH:mm' }}</div>
          @if (item.prediction; as prediction) {
            <div>Pronóstico boosting: {{ prediction.forecast | number:'1.0-2' }} {{ gasMeta[prediction.gas].unit }}</div>
            @if (prediction.lower95 !== undefined && prediction.upper95 !== undefined) {
              <div>Pronóstico GPR: {{ prediction.gprForecast | number:'1.0-2' }} · intervalo 95 %:
                {{ prediction.lower95 | number:'1.0-2' }} a {{ prediction.upper95 | number:'1.0-2' }} {{ gasMeta[prediction.gas].unit }}</div>
            }
          }
          @if (item.closedAt !== null) {
            <div>Cierre: {{ item.closedAt | date:'dd/MM/yyyy HH:mm' }}</div>
          }
          @if (item.syntheticTraining) {
            <div class="muted">Modelo entrenado con datos sintéticos</div>
          }
          <button class="btn btn-secondary btn-sm mt-2" type="button" (click)="download()">Descargar reporte JSON</button>
        </details>
      }
    </article>
  `,
})
export class SituationCard {
  readonly report = input.required<MlSituationReport>();
  readonly compact = input(false);
  readonly gasMeta = GAS_META;
  readonly titles = {
    threshold_exceeded: 'Umbral ya cruzado',
    forecast_crossing: 'Cruce pronosticado',
    anomaly: 'Anomalía',
    out_of_profile: 'Perfil atípico',
  };
  readonly closeLabels = {
    ended: 'Ya no se detecta',
    data_unavailable: 'Sin datos para reevaluar',
    context_changed: 'Cambió el contexto del sensor',
  };
  readonly algorithmLabels: Record<string, string> = {
    logistic: 'Regresión logística', random_forest: 'Random Forest', boosting: 'HistGradientBoosting',
  };

  download(): void {
    const report = this.report();
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `minesafe-reporte-${report.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }
}
