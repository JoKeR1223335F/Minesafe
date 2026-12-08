import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-filter-bar',
  standalone: true,
  templateUrl: './filter-bar.html',
  styleUrl: './filter-bar.css',
})
export class FilterBarComponent {
  title = input('Filtros');
  description = input('');
  showReset = input(true);

  reset = output<void>();
}
