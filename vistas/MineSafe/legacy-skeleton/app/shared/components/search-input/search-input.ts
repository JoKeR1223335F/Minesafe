import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-search-input',
  standalone: true,
  templateUrl: './search-input.html',
  styleUrl: './search-input.css',
})
export class SearchInputComponent {
  label = input('Buscar');
  value = input('');
  placeholder = input('Buscar...');
  valueChange = output<string>();

  onValueChange(value: string): void {
    this.valueChange.emit(value);
  }
}
