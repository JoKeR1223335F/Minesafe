import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MineStore } from '../../core/mine-store';
import { MlService } from '../../core/ml.service';
import { GasKey, GasMeta } from '../../core/models';
import { Icon } from '../../shared/icon';
import { Modal } from '../../shared/modal';

@Component({
  selector: 'app-gases-page',
  imports: [Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div class="page-head-main">
        <h1>Registro de gases</h1>
        <div class="page-desc">
          Catálogo de gases, unidades y umbrales de demostración. Los valores son referenciales y deben validarse con la
          normativa aplicable y la instrumentación adquirida.
        </div>
      </div>
      <div class="page-actions">
        <button class="btn btn-secondary" type="button" (click)="exportCsv()">
          <app-icon name="download" [size]="15" /> Exportar catálogo
        </button>
      </div>
    </div>

    <div class="notice notice-warn mb-4">
      <b>% LEL no equivale a % vol de CH₄.</b> El monitor reporta porcentaje del límite inferior de explosividad. Para
      metano, 100 % LEL ≈ 5 % vol; la conversión exige el LIE del gas y no debe hacerse con una regla fija para mezclas.
      Los sensores fijos de CO₂ y NO₂ no están en el monitor personal del prototipo.
    </div>

    <div class="grid grid-2 mb-4">
      @for (gas of gasCards(); track gas.meta.key) {
        <section class="card">
          <div class="card-head">
            <div class="grow">
              <div class="row gap-2">
                <span class="avatar-sm" [style.background]="gas.meta.color">{{ gas.meta.formula.slice(0, 2) }}</span>
                <div>
                  <h3>{{ gas.meta.name }}</h3>
                  <div class="card-sub">{{ gas.meta.code }} · {{ gas.meta.unit }}</div>
                </div>
              </div>
            </div>
            <span class="badge" [class]="gas.meta.fixedOnly ? 'badge-info' : 'badge-outline'">
              {{ gas.meta.fixedOnly ? 'Sensor fijo' : 'Monitor personal' }}
            </span>
          </div>
          <p class="small muted">{{ gas.meta.description }}</p>
          <div class="grid grid-3 mt-3">
            <div class="metric-tile">
              <div class="tiny muted">Advertencia</div>
              <div class="strong">{{ gas.warning }} {{ gas.meta.unit }}</div>
            </div>
            <div class="metric-tile">
              <div class="tiny muted">Crítico</div>
              <div class="strong" style="color: var(--color-accent)">{{ gas.critical }} {{ gas.meta.unit }}</div>
            </div>
            <div class="metric-tile">
              <div class="tiny muted">Dirección</div>
              <div class="strong">{{ gas.meta.direction === 'min' ? 'Mínimo' : 'Máximo' }}</div>
            </div>
          </div>
          <div class="row between mt-3">
            <span class="tiny muted">Límite operativo del prototipo: {{ gas.critical }} {{ gas.meta.unit }}</span>
            <button class="btn btn-secondary btn-sm" type="button" (click)="openEdit(gas.meta.key)" [disabled]="!store.canWrite()">Editar umbrales</button>
          </div>
        </section>
      }
    </div>

    <section class="card mb-4">
      <div class="card-head">
        <div>
          <h3>Umbrales vigentes</h3>
          <div class="card-sub">Aplicados por el motor de reglas y por el modelo de respaldo</div>
        </div>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr><th>Código</th><th>Gas</th><th>Fórmula</th><th>Unidad</th><th>Advertencia</th><th>Crítico</th><th>Origen de medición</th></tr>
          </thead>
          <tbody>
            @for (gas of gasCards(); track gas.meta.key) {
              <tr>
                <td class="mono">{{ gas.meta.code }}</td>
                <td>{{ gas.meta.name }}</td>
                <td>{{ gas.meta.formula }}</td>
                <td>{{ gas.meta.unit }}</td>
                <td>{{ gas.warning }}</td>
                <td>{{ gas.critical }}</td>
                <td>{{ gas.meta.fixedOnly ? 'Sensor fijo de zona' : 'Monitor personal + zona' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>

    <div class="grid grid-2">
      <section class="card">
        <div class="card-head">
          <div>
            <h3>Modelo de predicción</h3>
            <div class="card-sub">Regresión por procesos gaussianos (GPR) y agrupamiento K-means</div>
          </div>
          <span class="badge" [class.badge-ok]="ml.backendStatus() === 'online'" [class.badge-warn]="ml.backendStatus() !== 'online'">
            {{ ml.backendStatus() === 'online' ? 'API conectada' : store.external() ? 'Sin conexión' : 'Demo local' }}
          </span>
        </div>
        <div class="grid grid-3">
          @for (model of ml.modelSummary(); track model.gas) {
            <div class="metric-tile">
              <div class="tiny muted">{{ model.label }}</div>
              <div class="strong">MAE {{ model.mae.toFixed(2) }} {{ model.unit }}</div>
              <div class="tiny muted">Cobertura 95 %: {{ (model.coverage * 100).toFixed(1) }} %</div>
              <div class="tiny muted">Cobertura segura: {{ (model.safeCoverage * 100).toFixed(1) }} %</div>
            </div>
          }
        </div>
        <div class="notice mt-3">
          El modelo GPR pronostica CO, H₂S y O₂ a 15 minutos. Los resultados provienen de datos sintéticos; la cobertura
          segura de O₂ es 0 % en el experimento, por lo que no debe usarse como única barrera de seguridad.
        </div>
        <div class="mt-3">
          <div class="row between mb-2">
            <b class="small">Perfiles K-means</b>
            <span class="tiny muted">Silueta {{ ml.insights().silhouette.toFixed(3) }}</span>
          </div>
          @for (cluster of ml.insights().clusters; track cluster.id) {
            <div class="row between" style="padding: 6px 0; border-bottom: 1px solid var(--color-neutral-100)">
              <span class="small">{{ cluster.label }}</span>
              <span class="tiny muted mono">CO {{ cluster.co.toFixed(1) }} · H₂S {{ cluster.h2s.toFixed(1) }} · O₂ {{ cluster.o2.toFixed(1) }}
                @if (cluster.fraction !== null) { · {{ (cluster.fraction * 100).toFixed(1) }} % }
              </span>
            </div>
          }
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3>Ampliación propuesta</h3>
            <div class="card-sub">Gases + operación + ubicación + mineralogía</div>
          </div>
          <span class="badge badge-warn">No entrenada</span>
        </div>
        <p class="small muted">
          El experimento actual solo usa series temporales de gases. La ampliación debe incorporar históricos
          operacionales, ubicación y el hierro/mineral asociado para explicar patrones, no solo correlacionarlos.
        </p>
        <div class="grid grid-2 mt-3">
          <div class="metric-tile">
            <b class="small">Variables de gas</b>
            <div class="help mt-1">CO, H₂S, O₂, CH₄ (% LEL), CO₂, NO₂, temperatura y humedad.</div>
          </div>
          <div class="metric-tile">
            <b class="small">Contexto operacional</b>
            <div class="help mt-1">Voladuras, ventilación, turnos, mantenimiento, tráfico diésel y eventos previos.</div>
          </div>
          <div class="metric-tile">
            <b class="small">Ubicación</b>
            <div class="help mt-1">Nivel, zona, distancia a la frente, vecinos espaciales y ruta de evacuación.</div>
          </div>
          <div class="metric-tile">
            <b class="small">Mineralogía</b>
            <div class="help mt-1">Presencia de hierro, sulfuros y litología; requiere muestreo y etiquetas verificadas.</div>
          </div>
        </div>
        <div class="notice notice-warn mt-3">
          Supuesto declarado: la mina piloto y sus datos operacionales son hipotéticos. No hay etiquetas de mineral
          verificadas, por lo que cualquier relación con hierro/minerales queda como hipótesis a validar.
        </div>
      </section>
    </div>

    <app-modal [open]="editOpen()" title="Editar umbrales" [subtitle]="editGasName()" (closed)="editOpen.set(false)">
      @if (editGas(); as key) {
        <div class="stack gap-3">
          @if (editError()) { <div class="form-error">{{ editError() }}</div> }
          <div class="field-row">
            <div class="field">
              <label for="threshold-warning">Advertencia ({{ store.gasMeta(key).unit }})</label>
              <input id="threshold-warning" class="input" type="number" step="0.01" [value]="warningValue()" (input)="warningValue.set(number($event))" />
            </div>
            <div class="field">
              <label for="threshold-critical">Crítico ({{ store.gasMeta(key).unit }})</label>
              <input id="threshold-critical" class="input" type="number" step="0.01" [value]="criticalValue()" (input)="criticalValue.set(number($event))" />
            </div>
          </div>
          <div class="notice">
            Para oxígeno rige la relación crítico &lt; advertencia ≤ 21 %. Para el resto, advertencia &lt; crítico.
            El umbral se aplica a nuevas lecturas. El modelo ML conserva el umbral con el que fue entrenado.
          </div>
          <div class="modal-actions">
            <button class="btn btn-secondary" type="button" (click)="editOpen.set(false)">Cancelar</button>
            <button class="btn btn-primary" type="button" (click)="saveThreshold()">Guardar</button>
          </div>
        </div>
      }
    </app-modal>
  `,
})
export class GasesPage {
  readonly store = inject(MineStore);
  readonly ml = inject(MlService);

  readonly editOpen = signal(false);
  readonly editGas = signal<GasKey | null>(null);
  readonly warningValue = signal(0);
  readonly criticalValue = signal(0);
  readonly editError = signal('');

  readonly gasCards = computed(() =>
    (['o2', 'co', 'h2s', 'lel', 'co2', 'no2'] as GasKey[]).map((key) => {
      const meta: GasMeta = this.store.gasMeta(key);
      return { meta, warning: meta.warning, critical: meta.critical };
    }),
  );

  readonly editGasName = computed(() => {
    const key = this.editGas();
    return key ? this.store.gasMeta(key).name : '';
  });

  openEdit(key: GasKey): void {
    const meta = this.store.gasMeta(key);
    this.editGas.set(key);
    this.warningValue.set(meta.warning);
    this.criticalValue.set(meta.critical);
    this.editError.set('');
    this.editOpen.set(true);
  }

  number(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }

  async saveThreshold(): Promise<void> {
    const key = this.editGas();
    if (!key) return;
    const error = await this.store.updateThreshold(key, this.warningValue(), this.criticalValue());
    if (error) {
      this.editError.set(error);
      return;
    }
    this.editOpen.set(false);
  }

  exportCsv(): void {
    const headers = ['Código', 'Nombre', 'Fórmula', 'Unidad', 'Advertencia', 'Crítico', 'Origen', 'Descripción'];
    const rows = this.gasCards().map((gas) => [
      gas.meta.code,
      gas.meta.name,
      gas.meta.formula,
      gas.meta.unit,
      gas.warning,
      gas.critical,
      gas.meta.fixedOnly ? 'Sensor fijo' : 'Monitor personal',
      gas.meta.description,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'minesafe-gases.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }
}
