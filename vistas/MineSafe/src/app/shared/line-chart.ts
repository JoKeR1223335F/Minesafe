import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface ChartSeries {
  values: Array<number | null>;
  color: string;
  label?: string;
  fill?: boolean;
}

export interface ChartThreshold {
  value: number;
  color: string;
  label?: string;
}

@Component({
  selector: 'app-line-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hasData()) {
      <svg class="chart" [attr.viewBox]="'0 0 ' + W + ' ' + height()" preserveAspectRatio="none" role="img" [attr.aria-label]="ariaLabel()">
        @if (showAxis()) {
          @for (tick of yTicks(); track tick.value) {
            <line class="chart-grid" x1="34" [attr.x2]="W - 6" [attr.y1]="tick.y" [attr.y2]="tick.y"></line>
            <text [attr.x]="2" [attr.y]="tick.y + 3" font-size="8.5" fill="var(--color-neutral-500)">{{ tick.label }}</text>
          }
        }
        @for (threshold of visibleThresholds(); track threshold.value) {
          <line
            class="chart-threshold"
            x1="34"
            [attr.x2]="W - 6"
            [attr.y1]="threshold.y"
            [attr.y2]="threshold.y"
            [attr.stroke]="threshold.color"
          ></line>
        }
        @for (series of paths(); track $index) {
          @if (series.area) {
            <path [attr.d]="series.area" [attr.fill]="series.color" fill-opacity="0.08"></path>
          }
          <path class="chart-line" [attr.d]="series.d" [attr.stroke]="series.color"></path>
        }
        @if (xStart() || xEnd()) {
          <text x="34" [attr.y]="height() - 2" font-size="8.5" fill="var(--color-neutral-500)">{{ xStart() }}</text>
          <text [attr.x]="W - 6" [attr.y]="height() - 2" text-anchor="end" font-size="8.5" fill="var(--color-neutral-500)">{{ xEnd() }}</text>
        }
      </svg>
    } @else {
      <div class="empty" [style.min-height.px]="height()">Sin datos para el rango seleccionado.</div>
    }
    @if (legend()) {
      <div class="chart-legend mt-2">
        @for (series of series(); track series.label) {
          @if (series.label) {
            <span><i [style.background]="series.color"></i>{{ series.label }}</span>
          }
        }
        @for (threshold of thresholds(); track threshold.label) {
          @if (threshold.label) {
            <span><i [style.background]="threshold.color"></i>{{ threshold.label }}</span>
          }
        }
      </div>
    }
  `,
  styles: [
    `
      :host { display: block; }
      .chart { height: auto; min-height: 80px; }
    `,
  ],
})
export class LineChart {
  readonly W = 600;
  readonly series = input<ChartSeries[]>([]);
  readonly thresholds = input<ChartThreshold[]>([]);
  readonly height = input(160);
  readonly ymin = input<number | null>(null);
  readonly ymax = input<number | null>(null);
  readonly showAxis = input(true);
  readonly legend = input(false);
  readonly ariaLabel = input('Serie temporal');
  readonly xStart = input('');
  readonly xEnd = input('');

  private readonly bounds = computed(() => {
    const values = this.series()
      .flatMap((item) => item.values)
      .filter((value): value is number => value !== null && Number.isFinite(value));
    for (const threshold of this.thresholds()) {
      if (Number.isFinite(threshold.value)) values.push(threshold.value);
    }
    if (!values.length) return null;
    let min = this.ymin() ?? Math.min(...values);
    let max = this.ymax() ?? Math.max(...values);
    if (this.ymin() === null) {
      const pad = (max - min) * 0.15 || Math.abs(max) * 0.1 || 1;
      min -= pad;
    }
    if (this.ymax() === null) {
      const pad = (max - min) * 0.15 || Math.abs(max) * 0.1 || 1;
      max += pad;
    }
    if (max <= min) max = min + 1;
    return { min, max };
  });

  readonly hasData = computed(() => this.bounds() !== null);

  private readonly plot = computed(() => {
    const bounds = this.bounds();
    if (!bounds) return { y: (_: number) => 0, x: (_: number, __: number) => 0 };
    const H = this.height();
    const { min, max } = bounds;
    return {
      y: (value: number) => H - 18 - ((value - min) / (max - min)) * (H - 30),
      x: (index: number, length: number) => 34 + (length <= 1 ? 0 : index / (length - 1)) * (this.W - 42),
    };
  });

  readonly yTicks = computed(() => {
    const bounds = this.bounds();
    if (!bounds) return [];
    const H = this.height();
    return [0, 1, 2, 3].map((index) => {
      const value = bounds.min + ((bounds.max - bounds.min) / 3) * (3 - index);
      return {
        value,
        y: 18 + (index / 3) * (H - 30),
        label: Number(value.toFixed(Math.abs(value) >= 100 ? 0 : 1)),
      };
    });
  });

  readonly paths = computed(() =>
    this.series().map((item) => {
      const length = Math.max(...this.series().map((entry) => entry.values.length), 1);
      let d = '';
      let penDown = false;
      item.values.forEach((value, index) => {
        if (value === null || !Number.isFinite(value)) {
          penDown = false;
          return;
        }
        const x = this.plot().x(index, length).toFixed(1);
        const y = this.plot().y(value).toFixed(1);
        d += `${penDown ? 'L' : 'M'}${x} ${y} `;
        penDown = true;
      });
      let area = '';
      if (item.fill && d) {
        const first = item.values.findIndex((value) => value !== null);
        const lastIndex = item.values.length - 1;
        if (first >= 0) {
          area = `${d}L${this.plot().x(lastIndex, length).toFixed(1)} ${this.height() - 18}L${this.plot().x(first, length).toFixed(1)} ${this.height() - 18}Z`;
        }
      }
      return { d, color: item.color, area };
    }),
  );

  readonly visibleThresholds = computed(() => {
    const bounds = this.bounds();
    if (!bounds) return [];
    return this.thresholds()
      .filter((threshold) => threshold.value >= bounds.min && threshold.value <= bounds.max)
      .map((threshold) => ({ ...threshold, y: this.plot().y(threshold.value) }));
  });
}
