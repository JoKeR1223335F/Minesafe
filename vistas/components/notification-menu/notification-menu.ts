import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

export interface MineSafeNotification {
  id: string | number;
  text: string;
  when: string;
  color?: string;
  alertId?: string | number;
}

@Component({
  selector: 'ms-notification-menu',
  standalone: true,
  templateUrl: './notification-menu.html',
  styleUrl: './notification-menu.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationMenuComponent {
  readonly notifications = input<MineSafeNotification[]>([]);
  readonly unreadCount = input(0);

  readonly notificationSelected = output<MineSafeNotification>();

  readonly opened = signal(false);

  readonly hasUnread = computed(() => this.unreadCount() > 0);

  toggle(): void {
    this.opened.update((isOpen) => !isOpen);
  }

  close(): void {
    this.opened.set(false);
  }

  select(notification: MineSafeNotification): void {
    this.notificationSelected.emit(notification);
    this.close();
  }
}
