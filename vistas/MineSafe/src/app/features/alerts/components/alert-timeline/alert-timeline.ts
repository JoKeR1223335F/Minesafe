import { Component, computed, input } from '@angular/core';
import { MineSafeAlertEvent } from '../../models/alert.model';

@Component({
  selector: 'app-alert-timeline',
  standalone: true,
  templateUrl: './alert-timeline.html',
})
export class AlertTimelineComponent {
  readonly events = input<MineSafeAlertEvent[]>([]);
  readonly alertId = input<string | number | null>(null);
  readonly emptyMessage = input('No hay eventos registrados para esta alerta.');

  readonly filteredEvents = computed<MineSafeAlertEvent[]>(() => {
    const currentAlertId = this.alertId();

    const events = this.events().filter(
      (event) => currentAlertId == null || event.alertId === currentAlertId,
    );

    return [...events].sort((a, b) => b.ts - a.ts);
  });

  readonly hasEvents = computed(() => this.filteredEvents().length > 0);

  getTypeLabel(type: string): string {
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

  getEventIcon(type: string): string {
    const icons: Record<string, string> = {
      lectura: '≋',
      ubicacion: '⌖',
      conexion: '↔',
      alerta: '!',
      sos: 'SOS',
      estado: '↻',
      supervisor: '✓',
    };

    return icons[type] ?? '•';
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
}
