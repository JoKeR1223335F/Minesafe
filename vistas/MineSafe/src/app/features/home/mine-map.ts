import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, model, output, signal, viewChild } from '@angular/core';
import { MineStore } from '../../core/mine-store';
import { MAP_HEIGHT, MAP_WIDTH, mapPath } from '../../core/map-layout';
import { Level, MapPoint, Worker, Zone } from '../../core/models';
import { LEVELS } from '../../core/seed';
import { clamp, riskLabel } from '../../core/format';
import { Icon } from '../../shared/icon';

@Component({
  selector: 'app-mine-map',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mine-map.html',
  styleUrl: './mine-map.css',
})
export class MineMap {
  readonly store = inject(MineStore);
  readonly level = model<Level['id']>(2);
  readonly selectedZoneId = input('');
  readonly selectedWorkerId = input<string | null>(null);
  readonly zoneSelected = output<string>();
  readonly workerSelected = output<string>();
  readonly levels = LEVELS;
  readonly optionsOpen = signal(false);
  readonly managerOpen = signal(false);
  readonly showWorkers = signal(true);
  readonly showLabels = signal(false);
  readonly showRoutes = signal(true);
  readonly showRefuges = signal(true);
  readonly onlyRisk = signal(false);
  readonly editMode = signal<'route' | 'refuge' | null>(null);
  readonly draftPoints = signal<MapPoint[]>([]);
  readonly draftName = signal('');
  readonly draftCapacity = signal(12);
  readonly draftError = signal('');
  readonly cursor = signal<MapPoint>({ x: 405, y: 211 });
  readonly canvas = viewChild<ElementRef<SVGSVGElement>>('canvas');

  readonly zones = computed(() => this.store.zones().filter((zone) => zone.level === this.level()));
  readonly workers = computed(() => this.store.workersOnSite().filter((worker) => worker.level === this.level()));
  readonly visibleWorkers = computed(() => this.showWorkers()
    ? this.workers().filter((worker) => worker.locationSource !== 'unknown' && (!this.onlyRisk() || this.store.workerRisk(worker) > 0))
    : []);
  readonly routes = computed(() => this.store.routes().filter((route) => route.level === this.level()));
  readonly refuges = computed(() => this.store.refuges().filter((refuge) => refuge.level === this.level()));
  readonly evacuation = computed(() => this.store.sim().evacuation[this.level()]);
  readonly evacuatedCount = computed(() => this.workers().filter((worker) => worker.evacuated).length);
  readonly path = mapPath;
  readonly riskLabel = riskLabel;

  setLevel(level: Level['id']): void {
    this.cancelEdit();
    this.level.set(level);
    const zone = this.zones()[0];
    if (zone) this.zoneSelected.emit(zone.id);
  }

  locateWorker(event: Event): void {
    const id = (event.target as HTMLSelectElement).value;
    const worker = this.store.worker(id);
    if (!worker) return;
    this.cancelEdit();
    this.level.set(worker.level);
    this.showWorkers.set(true);
    this.onlyRisk.set(false);
    this.workerSelected.emit(id);
  }

  selectZone(zone: Zone, event: Event): void {
    if (this.editMode()) return;
    event.stopPropagation();
    event.preventDefault();
    this.zoneSelected.emit(zone.id);
  }

  selectWorker(worker: Worker, event: Event): void {
    if (this.editMode()) return;
    event.stopPropagation();
    event.preventDefault();
    this.workerSelected.emit(worker.id);
  }

  startEdit(mode: 'route' | 'refuge'): void {
    if (!this.store.canWrite()) return;
    this.cancelEdit();
    this.editMode.set(mode);
    this.draftName.set(mode === 'route' ? 'Nueva ruta' : 'Nuevo refugio');
    this.draftCapacity.set(12);
    this.cursor.set({ x: 405, y: 211 });
    this.showRoutes.set(true);
    this.showRefuges.set(true);
    this.canvas()?.nativeElement.focus();
  }

  cancelEdit(): void {
    this.editMode.set(null);
    this.draftPoints.set([]);
    this.draftError.set('');
  }

  addPoint(point: MapPoint): void {
    if (!this.editMode() || !this.store.canWrite()) return;
    this.cursor.set(point);
    this.draftError.set('');
    if (this.editMode() === 'refuge') {
      this.draftPoints.set([point]);
      return;
    }
    const previous = this.draftPoints().at(-1);
    if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < 5) return;
    this.draftPoints.update((points) => [...points, point]);
  }

  onMapClick(event: MouseEvent): void {
    if (!this.editMode()) return;
    const svg = event.currentTarget as SVGSVGElement;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    // La matriz incluye el escalado y el desplazamiento del SVG en móvil.
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(matrix.inverse());
    this.addPoint({
      x: Math.round(clamp(local.x, 0, MAP_WIDTH)),
      y: Math.round(clamp(local.y, 0, MAP_HEIGHT)),
    });
  }

  onMapKey(event: KeyboardEvent): void {
    if (!this.editMode()) return;
    const step = event.shiftKey ? 1 : 10;
    const moves: Record<string, MapPoint> = {
      ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step },
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      this.cursor.update((point) => ({
        x: clamp(point.x + move.x, 0, MAP_WIDTH),
        y: clamp(point.y + move.y, 0, MAP_HEIGHT),
      }));
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.addPoint({ ...this.cursor() });
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.cancelEdit();
    }
  }

  undoPoint(): void {
    this.draftPoints.update((points) => points.slice(0, -1));
    this.draftError.set('');
  }

  async saveDraft(): Promise<void> {
    const points = this.draftPoints();
    if (!this.editMode()) return;
    const error = this.editMode() === 'route'
      ? await this.store.addMapRoute(this.level(), this.draftName(), points)
      : points[0]
        ? await this.store.addMapRefuge(this.level(), this.draftName(), points[0], this.draftCapacity())
        : 'Seleccione la posición del refugio en el plano.';
    if (error) {
      this.draftError.set(error);
      return;
    }
    this.store.toast(this.editMode() === 'route' ? 'Ruta guardada en el plano.' : 'Refugio guardado en el plano.', 0);
    this.cancelEdit();
    this.managerOpen.set(true);
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  capacityChanged(event: Event): void {
    this.draftCapacity.set(Number(this.value(event)));
  }

  zoneFill(zone: Zone): string {
    const risk = this.store.zoneRisk(zone);
    return risk === 2 ? 'var(--color-accent-100)' : risk === 1 ? 'var(--color-warn-100)' : 'var(--color-neutral-100)';
  }

  zoneStroke(zone: Zone): string {
    if (zone.id === this.selectedZoneId()) return 'var(--ms-primary)';
    const risk = this.store.zoneRisk(zone);
    return risk === 2 ? 'var(--color-accent)' : risk === 1 ? 'var(--color-warn)' : 'var(--color-neutral-300)';
  }

  workerColor(worker: Worker): string {
    const risk = this.store.workerRisk(worker);
    return risk === 2 ? 'var(--color-accent)' : risk === 1 ? 'var(--color-warn)' :
      risk === -1 ? 'var(--color-neutral-500)' : 'var(--color-ok)';
  }

  workerMarker(worker: Worker): string {
    if (worker.id.startsWith('TR-PROT-')) return worker.id.slice(-3);
    return worker.id.startsWith('TR-') ? worker.id.slice(3, 6) :
      worker.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  }
}
