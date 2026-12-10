import { Component, input, output } from '@angular/core';
import { AlertFilterState } from '../../models/alert.model';

@Component({
  selector: 'app-alert-filters',
  standalone: true,
  templateUrl: './alert-filters.html',
})
export class AlertFiltersComponent {
  filters = input.required<AlertFilterState>();

  updateFilter = output<AlertFilterState>();
  resetFilters = output<void>();

  readonly priorities = [
    { value: '', label: 'Todas las prioridades' },
    { value: '2', label: 'Crítica' },
    { value: '1', label: 'Advertencia' },
    { value: '0', label: 'Informativa' },
  ];

  readonly statuses = [
    { value: '', label: 'Todos los estados' },
    { value: 'Nueva', label: 'Nueva' },
    { value: 'Reconocida', label: 'Reconocida' },
    { value: 'En atención', label: 'En atención' },
    { value: 'Resuelta', label: 'Resuelta' },
  ];

  readonly types = [
    { value: '', label: 'Todos los tipos' },
    { value: 'lectura', label: 'Lectura' },
    { value: 'ubicacion', label: 'Ubicación' },
    { value: 'conexion', label: 'Conexión' },
    { value: 'alerta', label: 'Alerta' },
    { value: 'sos', label: 'SOS' },
    { value: 'estado', label: 'Cambio de estado' },
    { value: 'supervisor', label: 'Acción supervisor' },
  ];

  setQuery(q: string): void {
    this.emitChange({ q });
  }

  setPriority(value: string): void {
    this.emitChange({ prio: value === '' ? '' : Number(value) });
  }

  setStatus(status: string): void {
    this.emitChange({ status });
  }

  setType(type: string): void {
    this.emitChange({ type });
  }

  clear(): void {
    this.resetFilters.emit();

    this.updateFilter.emit({
      ...this.filters(),
      q: '',
      prio: '',
      status: '',
      type: '',
    });
  }

  private emitChange(change: Partial<AlertFilterState>): void {
    this.updateFilter.emit({
      ...this.filters(),
      ...change,
    });
  }
}
