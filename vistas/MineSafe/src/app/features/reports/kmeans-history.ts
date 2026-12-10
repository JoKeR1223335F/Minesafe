import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { BackendService } from '../../core/backend.service';
import { MlProfileSample } from '../../core/models';

@Component({
  selector: 'app-kmeans-history',
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="metric-tile mt-3" aria-labelledby="kmeans-history-title">
      <h3 id="kmeans-history-title">K-means · evolución del perfil gaseoso</h3>
      <p class="small muted">Agrupa combinaciones de CO, H₂S y O₂ y sus tendencias. El número del perfil identifica un grupo, no un nivel de peligro.</p>
      @if (error()) {
        <p class="small" role="status">{{ error() }}</p>
      }
      @if (latest(); as current) {
        <div class="row wrap gap-3 between mb-2">
          <div>
            <span class="badge badge-outline">{{ current.at === currentAt() ? 'Perfil actual' : 'Último perfil registrado' }}</span>
            <b> Perfil {{ current.cluster }}</b> · {{ current.at | date:'dd/MM HH:mm' }}
          </div>
          <span class="badge" [class.badge-warn]="current.outOfProfile" [class.badge-ok]="!current.outOfProfile">
            {{ current.outOfProfile ? 'Fuera del perfil' : 'Dentro del perfil' }}
          </span>
        </div>
        @if (recentChange(); as change) {
          @let before = change.previous!;
          <p class="notice notice-info mt-2">
            Último cambio de grupo: <b>Perfil {{ before.cluster }} → Perfil {{ change.sample.cluster }}</b>
            a las {{ change.sample.at | date:'dd/MM HH:mm' }}.
            <br />
            CO {{ before.values.co | number:'1.0-2' }} → {{ change.sample.values.co | number:'1.0-2' }} ppm ·
            H₂S {{ before.values.h2s | number:'1.0-2' }} → {{ change.sample.values.h2s | number:'1.0-2' }} ppm ·
            O₂ {{ before.values.o2 | number:'1.0-2' }} → {{ change.sample.values.o2 | number:'1.0-2' }} %.
          </p>
        } @else {
          <p class="small">No se observó un cambio de grupo entre minutos consecutivos de esta secuencia.</p>
        }
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Minuto cerrado</th><th>Perfil y cambio</th><th>Distancia / límite</th>
              <th>CO ppm</th><th>H₂S ppm</th><th>O₂ %</th></tr></thead>
            <tbody>
              @for (row of timeline(); track row.sample.at) {
                @let sample = row.sample;
                <tr [class.profile-change]="row.changed">
                  <th scope="row">{{ sample.at | date:'dd/MM HH:mm' }}</th>
                  <td>
                    <b>Perfil {{ sample.cluster }}</b>
                    @if (row.changed) { <div class="small">Cambio de grupo: {{ row.previous?.cluster }} → {{ sample.cluster }}</div> }
                    @if (row.distanceTrend; as trend) { <div class="tiny muted">{{ trend }} en el mismo perfil</div> }
                    @if (row.gap) { <div class="tiny muted">Discontinuidad con el dato anterior</div> }
                  </td>
                  <td>
                    {{ sample.distance | number:'1.0-3' }} / {{ sample.distanceLimit | number:'1.0-3' }}
                    <div class="tiny">{{ sample.outOfProfile ? 'Fuera del perfil' : 'Dentro del perfil' }}</div>
                  </td>
                  <td>{{ sample.values.co | number:'1.0-2' }}</td>
                  <td>{{ sample.values.h2s | number:'1.0-2' }}</td>
                  <td>{{ sample.values.o2 | number:'1.0-2' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else if (!error()) {
        <p class="small muted">{{ loading() ? 'Consultando perfiles…' : 'Todavía no hay evaluaciones guardadas para esta zona y versión del modelo.' }}</p>
      }
    </article>
  `,
  styles: `.profile-change { background: var(--ms-primary-soft); }`,
})
export class KMeansHistory {
  private readonly backend = inject(BackendService);
  readonly deviceId = input.required<string>();
  readonly zoneId = input.required<string>();
  readonly modelVersion = input.required<string>();
  readonly currentAt = input<number | null>(null);
  private readonly context = computed(() => JSON.stringify([this.deviceId(), this.zoneId(), this.modelVersion()]));
  private readonly result = signal<{ context: string; samples: MlProfileSample[] } | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  private readonly samples = computed(() => {
    const result = this.result();
    return result?.context === this.context() ? result.samples : [];
  });
  readonly latest = computed(() => this.samples().at(-1));
  readonly timeline = computed(() => this.samples().map((sample, index, all) => {
    const preceding = all[index - 1];
    const previous = preceding && sample.at - preceding.at === 60_000 ? preceding : null;
    const changed = previous !== null && previous.cluster !== sample.cluster;
    const delta = previous && !changed ? sample.distance - previous.distance : 0;
    const distanceTrend = Math.abs(delta) >= 0.001 ? (delta > 0 ? 'Se alejó del centro' : 'Se acercó al centro') : '';
    return { sample, previous, gap: !!preceding && !previous, changed, distanceTrend };
  }).reverse());
  readonly recentChange = computed(() => this.timeline().find(row => row.changed && row.previous !== null));

  constructor() {
    effect(onCleanup => {
      const device = this.deviceId();
      const zone = this.zoneId();
      const version = this.modelVersion();
      const until = this.currentAt();
      const context = this.context();
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      this.error.set('');
      this.loading.set(!!(zone && version));
      if (!zone || !version) return;
      void this.backend.profileHistory(device, zone, version, until, controller.signal)
        .then(samples => {
          if (!controller.signal.aborted) this.result.set({ context, samples });
        }).catch(() => {
          if (!controller.signal.aborted) this.error.set('No se pudo consultar la evolución de K-means.');
        }).finally(() => {
          if (!controller.signal.aborted) this.loading.set(false);
        });
    });
  }
}
