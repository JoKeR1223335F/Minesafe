import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { SidebarComponent } from '../sidebar/sidebar';

@Component({
  selector: 'ms-mobile-sidebar',
  standalone: true,
  imports: [SidebarComponent],
  templateUrl: './mobile-sidebar.html',
  styleUrl: './mobile-sidebar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MobileSidebarComponent {
  readonly open = input(false);
  readonly activeId = input('home');
  readonly alertCount = input(0);

  readonly navigate = output<string>();
  readonly close = output<void>();

  onNavigate(id: string): void {
    this.navigate.emit(id);
    this.close.emit();
  }

  onClose(): void {
    this.close.emit();
  }
}
