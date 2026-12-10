import { Component, input } from '@angular/core';

@Component({
  selector: 'app-stat-card',
  standalone: true,
  templateUrl: './stat-card.html',
  styleUrl: './stat-card.css',
})
export class StatCardComponent {
  label = input.required<string>();
  value = input<string | number>(0);
  icon = input('chart-no-axes-column');
  helperText = input('');
  accentColor = input('var(--ms-primary)');
}
