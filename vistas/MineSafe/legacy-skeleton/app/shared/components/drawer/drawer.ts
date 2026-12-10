import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-drawer',
  standalone: true,
  templateUrl: './drawer.html',
  styleUrl: './drawer.css',
})
export class DrawerComponent {
  open = input(false);
  title = input('');
  subtitle = input('');
  showFooter = input(false);

  close = output<void>();
}
