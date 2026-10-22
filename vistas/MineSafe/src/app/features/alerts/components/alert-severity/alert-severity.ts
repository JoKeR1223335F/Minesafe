import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-alert-severity',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './alert-severity.html',
})
export class AlertSeverityComponent {
  @Input() priority: number | null = 0;
  @Input() showIcon = true;
  @Input() compact = false;

  get label(): string {
    switch (this.priority) {
      case 2:
        return 'Crítica';
      case 1:
        return 'Advertencia';
      case 0:
        return 'Informativa';
      default:
        return 'Sin prioridad';
    }
  }

  get cssClass(): string {
    switch (this.priority) {
      case 2:
        return 'bg-red-100 text-red-800 ring-red-200';
      case 1:
        return 'bg-amber-100 text-amber-800 ring-amber-200';
      case 0:
        return 'bg-sky-100 text-sky-800 ring-sky-200';
      default:
        return 'bg-slate-100 text-slate-700 ring-slate-200';
    }
  }

  get icon(): string {
    switch (this.priority) {
      case 2:
        return '⛔';
      case 1:
        return '⚠';
      case 0:
        return 'ℹ';
      default:
        return '•';
    }
  }
}
