import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  templateUrl: './empty-state.html',
  styleUrl: './empty-state.css',
})
export class EmptyStateComponent {
  icon = input('inbox');
  title = input('No hay información');
  description = input('');
  actionLabel = input('');

  action = output<void>();
}
