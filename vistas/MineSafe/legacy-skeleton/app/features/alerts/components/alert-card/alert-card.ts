import { DatePipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { MineSafeAlert } from '../../models/alert.model';
import { AlertSeverityComponent } from '../alert-severity/alert-severity';

@Component({
  selector: 'app-alert-card',
  standalone: true,
  imports: [DatePipe, AlertSeverityComponent],
  templateUrl: './alert-card.html',
  styleUrl: './alert-card.css',
})
export class AlertCardComponent {
  alert = input.required<MineSafeAlert>();
  workerName = input<string | null>(null);
  zoneName = input<string | null>(null);
  canManage = input(true);

  viewDetails = output<MineSafeAlert>();
  acknowledge = output<MineSafeAlert>();
  resolve = output<MineSafeAlert>();

  isOpen = computed(() => this.alert().status !== 'Resuelta');

  statusLabel = computed(() => this.alert().status ?? '—');

  typeLabel = computed(() => {
    const labels: Record<string, string> = {
      lectura: 'Lectura',
      ubicacion: 'Ubicación',
      conexion: 'Conexión',
      alerta: 'Alerta',
      sos: 'SOS',
      estado: 'Cambio de estado',
      supervisor: 'Acción supervisor',
    };

    const type = this.alert().type;
    return labels[type] ?? type ?? 'Alerta';
  });

  timestampLabel = computed(() => {
    const timestamp = this.alert().ts;

    if (!timestamp) return '—';

    return new Intl.DateTimeFormat('es-PE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(timestamp));
  });

  workerLabel = computed(
    () => this.workerName() || this.alert().workerId || 'Sin trabajador asociado',
  );

  zoneLabel = computed(() => this.zoneName() || this.alert().zoneId || 'Sin zona asociada');

  onOpen(): void {
    this.viewDetails.emit(this.alert());
  }

  onAcknowledge(event: MouseEvent): void {
    event.stopPropagation();
    this.acknowledge.emit(this.alert());
  }

  onResolve(event: MouseEvent): void {
    event.stopPropagation();
    this.resolve.emit(this.alert());
  }
}
