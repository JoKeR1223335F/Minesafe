import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  input,
  output,
  signal,
} from '@angular/core';

import {
  MineSafeNotification,
  NotificationMenuComponent,
} from '../notification-menu/notification-menu';

import { UserMenuComponent } from '../user-menu/user-menu';

export type SimulationState = 'running' | 'paused' | 'stopped';

@Component({
  selector: 'ms-topbar',
  standalone: true,
  imports: [NotificationMenuComponent, UserMenuComponent],
  templateUrl: './topbar.html',
  styleUrl: './topbar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopbarComponent implements OnInit, OnDestroy {
  readonly user = input('Carlos Mendoza');
  readonly role = input('Supervisor');

  readonly notifications = input<MineSafeNotification[]>([]);
  readonly unreadCount = input(0);

  readonly simulationState = input<SimulationState>('running');

  readonly notificationSelected = output<MineSafeNotification>();
  readonly simulationToggle = output<void>();

  readonly clock = signal(this.formatClock());

  private clockHandle?: ReturnType<typeof setInterval>;

  get simulationLabel(): string {
    switch (this.simulationState()) {
      case 'running':
        return 'Simulación en ejecución';
      case 'paused':
        return 'Simulación en pausa';
      case 'stopped':
        return 'Simulación detenida';
    }
  }

  get simulationDot(): string {
    switch (this.simulationState()) {
      case 'running':
        return '#16a34a';
      case 'paused':
        return '#eab308';
      case 'stopped':
        return '#64748b';
    }
  }

  ngOnInit(): void {
    this.clockHandle = setInterval(() => {
      this.clock.set(this.formatClock());
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.clockHandle !== undefined) {
      clearInterval(this.clockHandle);
    }
  }

  toggleSimulation(): void {
    this.simulationToggle.emit();
  }

  onNotificationSelected(notification: MineSafeNotification): void {
    this.notificationSelected.emit(notification);
  }

  private formatClock(): string {
    return new Intl.DateTimeFormat('es-PE', {
      dateStyle: 'medium',
      timeStyle: 'medium',
    }).format(new Date());
  }
}
