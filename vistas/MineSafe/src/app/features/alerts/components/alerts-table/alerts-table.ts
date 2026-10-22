import { Component, computed, input, output } from '@angular/core';
import { MineSafeAlert } from '../../models/alert.model';
import { AlertSeverityComponent } from '../alert-severity/alert-severity';

@Component({
  selector: 'app-alerts-table',
  standalone: true,
  imports: [AlertSeverityComponent],
  templateUrl: './alerts-table.html',
})
export class AlertsTableComponent {
  readonly alerts = input<MineSafeAlert[]>([]);
  readonly selectedAlertId = input<string | number | null>(null);
  readonly canManage = input(true);

  readonly selectAlert = output<MineSafeAlert>();
  readonly acknowledge = output<MineSafeAlert>();
  readonly resolve = output<MineSafeAlert>();

  readonly totalAlerts = computed(() => this.alerts().length);

  isSelected(alert: MineSafeAlert): boolean {
    return this.selectedAlertId() === alert.id;
  }

  isOpen(alert: MineSafeAlert): boolean {
    return alert.status !== 'Resuelta';
  }

  typeLabel(type: string): string {
    const labels: Record<string, string> = {
      lectura: 'Lectura',
      ubicacion: 'Ubicación',
      conexion: 'Conexión',
      alerta: 'Alerta',
      sos: 'SOS',
      estado: 'Cambio de estado',
      supervisor: 'Acción supervisor',
    };

    return labels[type] ?? type;
  }

  formatTimestamp(ts: number | null | undefined): string {
    if (ts == null || ts === 0 || !Number.isFinite(ts)) {
      return '—';
    }

    return new Intl.DateTimeFormat('es-PE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(ts));
  }

  onSelect(alert: MineSafeAlert): void {
    this.selectAlert.emit(alert);
  }

  onAcknowledge(event: MouseEvent, alert: MineSafeAlert): void {
    event.stopPropagation();

    if (!this.canManage() || alert.status !== 'Nueva') {
      return;
    }

    this.acknowledge.emit(alert);
  }

  onResolve(event: MouseEvent, alert: MineSafeAlert): void {
    event.stopPropagation();

    if (!this.canManage() || alert.status === 'Resuelta') {
      return;
    }

    this.resolve.emit(alert);
  }
}
