import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MineStore } from '../../core/mine-store';
import { SituationReportsPage } from '../../core/backend.service';
import { SituationCard } from './situation-card';
import { AlgorithmResults } from './algorithm-results';

@Component({
  selector: 'app-reports-page',
  imports: [SituationCard, AlgorithmResults],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-head">
      <div>
        <h1>Reportes de IA</h1>
        <div class="page-desc">Resultados por dispositivo y situaciones detectadas por sensor y zona.</div>
      </div>
      @if (connected()) {
        <button class="btn btn-secondary" type="button" (click)="refresh()">Actualizar</button>
      }
    </header>
    @if (!store.external()) {
      <div class="notice notice-info">Los reportes de IA se generan con la telemetría del backend.</div>
    } @else if (!connected()) {
      <div class="notice notice-warn">Sin conexión al servidor de reportes.</div>
    } @else {
      <div class="row wrap gap-2 mb-3">
        <label for="report-zone">Zona operativa</label>
        <select id="report-zone" class="input" style="width: auto" [value]="zoneId()" (change)="selectZone($event)">
          <option value="" [selected]="!zoneId()">Todas las zonas</option>
          @for (zone of store.zones(); track zone.id) {
            <option [value]="zone.id" [selected]="zoneId() === zone.id">{{ zone.id }} · {{ zone.name }}</option>
          }
        </select>
      </div>
      <app-algorithm-results [zoneId]="zoneId()" />
      <h2 class="mb-2">Situaciones registradas</h2>
      <div class="row wrap gap-3 mb-4">
        <div class="seg" aria-label="Estado de detecciones">
          <button type="button" [class.on]="active()" [attr.aria-pressed]="active()" (click)="select(true)">Activos</button>
          <button type="button" [class.on]="!active()" [attr.aria-pressed]="!active()" (click)="select(false)">Todos</button>
        </div>
        <span class="small muted">Evaluación automática a 15 min · sensores fijos</span>
      </div>
      @if (error()) {
        <div class="notice notice-warn" role="status">{{ error() }}</div>
      } @else if (loading()) {
        <div class="small muted mb-2" role="status">Consultando reportes…</div>
      }
      @if (page(); as result) {
        <div class="grid grid-2 mb-4">
          @for (item of result.items; track item.id) {
            <app-situation-card [report]="item" />
          } @empty {
            <div class="notice notice-info">
              {{ readyCount() > 0
                ? 'Sin situaciones registradas en esta vista. La evaluación por dispositivo está arriba.'
                : 'No hay situaciones para esta vista. Consulta arriba la disponibilidad de los sensores fijos de la zona.' }}
            </div>
          }
        </div>
        <div class="row wrap gap-2">
          @if (before() !== null) {
            <button class="btn btn-secondary" (click)="before.set(null)" type="button">Más recientes</button>
          }
          @if (result.nextBefore !== null) {
            <button class="btn btn-secondary" (click)="before.set(result.nextBefore)" type="button" [disabled]="loading()">Más antiguos</button>
          }
        </div>
      }
    }
  `,
})
export class ReportsPage {
  readonly store = inject(MineStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly connected = computed(() => this.store.external() && this.store.backend.status() === 'online');
  readonly zoneId = signal(this.route.snapshot.queryParamMap.get('zone') ?? '');
  readonly readyCount = computed(() => this.store.backend.snapshot()?.ml.devices.filter(item =>
    item.status === 'ready' && (!this.zoneId() || item.zoneId === this.zoneId())).length ?? 0);
  readonly active = signal(false);
  readonly before = signal<number | null>(null);
  readonly page = signal<SituationReportsPage | null>(null);
  readonly error = signal('');
  readonly loading = signal(false);
  private readonly refreshCount = signal(0);
  private readonly activity = computed(() => {
    const ml = this.store.backend.snapshot()?.ml;
    return `${ml?.activeReportCount ?? 0}:${ml?.activeReports?.map(item => `${item.id}-${item.sampleAt}`).join(',') ?? ''}`;
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(params => {
      const zone = params.get('zone') ?? '';
      if (zone === this.zoneId()) return;
      this.zoneId.set(zone);
      this.before.set(null);
      this.page.set(null);
    });
    effect((onCleanup) => {
      if (!this.connected()) return;
      const active = this.active();
      const before = this.before();
      const zone = this.zoneId();
      this.refreshCount();
      if (before === null) this.activity();
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      untracked(() => void this.load(active, before, controller.signal, zone));
    });
  }

  select(active: boolean): void {
    if (active === this.active()) return;
    this.page.set(null);
    this.before.set(null);
    this.active.set(active);
  }

  refresh(): void {
    this.refreshCount.update(count => count + 1);
  }

  selectZone(event: Event): void {
    const zone = (event.target as HTMLSelectElement).value;
    void this.router.navigate([], { relativeTo: this.route, queryParams: { zone: zone || null }, queryParamsHandling: 'merge' });
  }

  private async load(active: boolean, before: number | null, signal: AbortSignal, zone: string): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const page = await this.store.backend.situationReports(active, before, signal, zone);
      if (!signal.aborted) this.page.set(page);
    } catch (error) {
      if (!signal.aborted) this.error.set(error instanceof Error ? error.message : 'No se pudo consultar el servidor.');
    } finally {
      if (!signal.aborted) this.loading.set(false);
    }
  }
}
