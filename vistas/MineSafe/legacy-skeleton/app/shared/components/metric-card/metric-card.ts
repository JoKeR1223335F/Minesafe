import { Component, input } from '@angular/core';

@Component({
  selector: 'app-metric-card',
  standalone: true,
  templateUrl: './metric-card.html',
  styleUrl: './metric-card.css',
})
export class MetricCardComponent {
  label = input.required<string>();
  value = input<string | number>(0);
  description = input('');
  icon = input('activity');
  trend = input<'up' | 'down' | 'neutral'>('neutral');
  trendLabel = input('');
}
