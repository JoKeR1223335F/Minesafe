import { Component } from '@angular/core';

import { MineSafeAlert, AlertFilterState } from '../../models/alert.model';

import { AlertFiltersComponent } from '../../components/alert-filters/alert-filters';
import { AlertsTableComponent } from '../../components/alerts-table/alerts-table';
import { AlertDetailsComponent } from '../../components/alert-details/alert-details';

@Component({
  selector: 'app-alerts-page',
  standalone: true,
  imports: [AlertFiltersComponent, AlertsTableComponent, AlertDetailsComponent],
  templateUrl: './alerts-page.html',
  styleUrl: './alerts-page.css',
})
export class AlertsPageComponent {
  filters: AlertFilterState = {
    q: '',
    prio: '',
    status: '',
    type: '',
  };

  alerts: MineSafeAlert[] = [];

  selectedAlert: MineSafeAlert | null = null;

  loading = false;

  get totalAlerts(): number {
    return this.alerts.length;
  }

  get criticalCount(): number {
    return this.alerts.filter((alert) => alert.priority === 2).length;
  }

  get newCount(): number {
    return this.alerts.filter((alert) => alert.status === 'Nueva').length;
  }

  get resolvedCount(): number {
    return this.alerts.filter((alert) => alert.status === 'Resuelta').length;
  }

  get filteredAlerts(): MineSafeAlert[] {
    const query = this.filters.q.trim().toLowerCase();

    return this.alerts.filter((alert) => {
      const matchesQuery =
        !query ||
        String(alert.desc ?? '')
          .toLowerCase()
          .includes(query) ||
        String(alert.id).toLowerCase().includes(query) ||
        String(alert.workerId ?? '')
          .toLowerCase()
          .includes(query) ||
        String(alert.deviceId ?? '')
          .toLowerCase()
          .includes(query);

      const matchesPriority = !this.filters.prio || String(alert.priority) === this.filters.prio;

      const matchesStatus = !this.filters.status || alert.status === this.filters.status;

      const matchesType = !this.filters.type || alert.type === this.filters.type;

      return matchesQuery && matchesPriority && matchesStatus && matchesType;
    });
  }

  onFilterChange(change: Partial<AlertFilterState>): void {
    this.filters = {
      ...this.filters,
      ...change,
    };
  }

  onResetFilters(): void {
    this.filters = {
      q: '',
      prio: '',
      status: '',
      type: '',
    };
  }

  onSelectAlert(alert: MineSafeAlert): void {
    this.selectedAlert = alert;
  }

  onCloseDetails(): void {
    this.selectedAlert = null;
  }

  onAcknowledgeFromDetails(alert: MineSafeAlert): void {
    this.updateAlertStatus(alert, 'Reconocida');
  }

  onStartAttentionFromDetails(alert: MineSafeAlert): void {
    this.updateAlertStatus(alert, 'En atención');
  }

  onResolveFromDetails(alert: MineSafeAlert): void {
    this.updateAlertStatus(alert, 'Resuelta');
  }

  onAcknowledgeFromTable(alert: MineSafeAlert): void {
    this.updateAlertStatus(alert, 'Reconocida');
  }

  onResolveFromTable(alert: MineSafeAlert): void {
    this.updateAlertStatus(alert, 'Resuelta');
  }

  private updateAlertStatus(alert: MineSafeAlert, status: MineSafeAlert['status']): void {
    const now = Date.now();

    const updatedAlert: MineSafeAlert = {
      ...alert,
      status,
      ...(status === 'Reconocida' && { ackAt: now }),
      ...(status === 'Resuelta' && { resolvedAt: now }),
    };

    this.alerts = this.alerts.map((item) => (item.id === alert.id ? updatedAlert : item));

    if (this.selectedAlert?.id === alert.id) {
      this.selectedAlert = updatedAlert;
    }
  }
}
