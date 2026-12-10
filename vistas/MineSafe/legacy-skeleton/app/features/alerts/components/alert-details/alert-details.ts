import { Component, computed, input, output } from '@angular/core';
import { MineSafeAlert } from '../../models/alert.model';
import { AlertSeverityComponent } from '../alert-severity/alert-severity';

interface AlertStep {
  label: string;
  timestamp: number | null;
  complete: boolean;
  current: boolean;
}

@Component({
  selector: 'app-alert-details',
  standalone: true,
  imports: [AlertSeverityComponent],
  templateUrl: './alert-details.html',
  styleUrl: './alert-details.css',
})
export class AlertDetailsComponent {
  readonly alert = input<MineSafeAlert | null>(null);
  readonly workerName = input<string | null>(null);
  readonly zoneName = input<string | null>(null);
  readonly deviceLabel = input<string | null>(null);
  readonly canManage = input(true);
  readonly saving = input(false);

  readonly close = output<void>();
  readonly acknowledge = output<MineSafeAlert>();
  readonly startAttention = output<MineSafeAlert>();
  readonly resolve = output<MineSafeAlert>();

  readonly isOpen = computed(() => {
    const alert = this.alert();
    return !!alert && alert.status !== 'Resuelta';
  });

  readonly description = computed(() => this.alert()?.desc || 'Sin descripción disponible.');

  readonly workerLabel = computed(() => this.workerName() || this.alert()?.workerId || '—');

  readonly zoneLabel = computed(() => this.zoneName() || this.alert()?.zoneId || '—');

  readonly deviceName = computed(() => this.deviceLabel() || this.alert()?.deviceId || '—');

  readonly createdAtLabel = computed(() => this.formatDateTime(this.alert()?.ts));

  readonly acknowledgedAtLabel = computed(() => this.formatDateTime(this.alert()?.ackAt));

  readonly resolvedAtLabel = computed(() => this.formatDateTime(this.alert()?.resolvedAt));

  readonly gasLabel = computed(() => this.alert()?.gas || this.readingGas() || '—');

  readonly readingLabel = computed(() => {
    const reading = this.alert()?.reading;

    if (reading == null) {
      return '—';
    }

    if (typeof reading === 'number') {
      return String(reading);
    }

    const value = reading.value;
    const unit = reading.unit ? ` ${reading.unit}` : '';

    return value == null ? '—' : `${value}${unit}`;
  });

  readonly exposureLabel = computed(() => {
    const seconds = this.alert()?.expoSec;

    if (seconds == null) {
      return '—';
    }

    if (seconds < 60) {
      return `${seconds} s`;
    }

    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return remainingSeconds ? `${minutes} min ${remainingSeconds} s` : `${minutes} min`;
  });

  readonly steps = computed<AlertStep[]>(() => {
    const alert = this.alert();
    const statuses = ['Nueva', 'Reconocida', 'En atención', 'Resuelta'];

    const currentIndex = Math.max(0, statuses.indexOf(alert?.status ?? 'Nueva'));

    const timestamps: Array<number | null> = [
      alert?.ts ?? null,
      alert?.ackAt ?? null,
      alert?.status === 'En atención' || alert?.status === 'Resuelta'
        ? (alert?.ackAt ?? null)
        : null,
      alert?.resolvedAt ?? null,
    ];

    return statuses.map((label, index) => ({
      label,
      timestamp: timestamps[index],
      complete: index < currentIndex,
      current: index === currentIndex,
    }));
  });

  formatDateTime(value: number | null | undefined): string {
    if (value == null || value === 0 || !Number.isFinite(value)) {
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
    }).format(new Date(value));
  }

  onAcknowledge(): void {
    const alert = this.alert();

    if (alert && this.canManage() && !this.saving()) {
      this.acknowledge.emit(alert);
    }
  }

  onStartAttention(): void {
    const alert = this.alert();

    if (alert && this.canManage() && !this.saving()) {
      this.startAttention.emit(alert);
    }
  }

  onResolve(): void {
    const alert = this.alert();

    if (alert && this.canManage() && !this.saving()) {
      this.resolve.emit(alert);
    }
  }

  onClose(): void {
    this.close.emit();
  }

  private readingGas(): string | null {
    const reading = this.alert()?.reading;

    if (
      reading &&
      typeof reading === 'object' &&
      'gas' in reading &&
      typeof reading.gas === 'string'
    ) {
      return reading.gas;
    }

    return null;
  }
}
