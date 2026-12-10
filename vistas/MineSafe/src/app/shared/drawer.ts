import { ChangeDetectionStrategy, Component, HostListener, input, output } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'app-drawer',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="overlay" (click)="backdrop($event)">
        <aside class="drawer" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
          <header class="drawer-head">
            <div class="grow">
              <h3>{{ title() }}</h3>
              @if (subtitle()) {
                <div class="card-sub">{{ subtitle() }}</div>
              }
            </div>
            <button class="icon-close" type="button" (click)="closed.emit()" aria-label="Cerrar">
              <app-icon name="x" [size]="16" />
            </button>
          </header>
          <div class="drawer-body">
            <ng-content />
          </div>
        </aside>
      </div>
    }
  `,
})
export class Drawer {
  readonly open = input(false);
  readonly title = input('');
  readonly subtitle = input('');
  readonly closed = output<void>();

  backdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open()) this.closed.emit();
  }
}
