import { Component, computed, input } from '@angular/core';

export type StatusBadgeStatus =
  | 'Nueva'
  | 'Reconocida'
  | 'En atención'
  | 'Resuelta'
  | 'Activo'
  | 'Inactivo'
  | 'Pendiente'
  | 'Crítico'
  | 'Advertencia'
  | 'Informativo'
  | string;

@Component({
  selector: 'app-status-badge',
  standalone: true,
  templateUrl: './status-badge.html',
  styleUrl: './status-badge.css',
})
export class StatusBadgeComponent {
  status = input<StatusBadgeStatus>('Pendiente');

  cssClass = computed(() => {
    const normalized = this.status().trim().toLowerCase();

    switch (normalized) {
      case 'nueva':
      case 'crítico':
      case 'critico':
        return 'tag tag-danger';

      case 'reconocida':
      case 'advertencia':
      case 'pendiente':
        return 'tag tag-warning';

      case 'en atención':
      case 'en atencion':
        return 'tag tag-info';

      case 'resuelta':
      case 'activo':
      case 'informativo':
        return 'tag tag-success';

      case 'inactivo':
        return 'tag tag-neutral';

      default:
        return 'tag';
    }
  });
}
