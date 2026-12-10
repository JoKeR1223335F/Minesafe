import { Component, input } from '@angular/core';

@Component({
  selector: 'app-loading-spinner',
  standalone: true,
  templateUrl: './loading-spinner.html',
  styleUrl: './loading-spinner.css',
})
export class LoadingSpinnerComponent {
  vertical = input(false);
  size = input<'sm' | 'md' | 'lg'>('md');
  message = input('Cargando...');
}
