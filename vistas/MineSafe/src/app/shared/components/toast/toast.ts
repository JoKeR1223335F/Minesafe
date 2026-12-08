import { Component, computed, input, output } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

@Component({
  selector: 'app-toast',
  standalone: true,
  templateUrl: './toast.html',
  styleUrl: './toast.css',
})
export class ToastComponent {
  visible = input(false);
  type = input<ToastType>('info');
  title = input('');
  message = input('');

  dismiss = output<void>();

  borderClass = computed(() => {
    switch (this.type()) {
      case 'success':
        return 'border-emerald-300';
      case 'error':
        return 'border-red-300';
      case 'warning':
        return 'border-amber-300';
      case 'info':
        return 'border-blue-300';
    }
  });

  iconClass = computed(() => {
    switch (this.type()) {
      case 'success':
        return 'bg-emerald-100 text-emerald-800';
      case 'error':
        return 'bg-red-100 text-red-800';
      case 'warning':
        return 'bg-amber-100 text-amber-800';
      case 'info':
        return 'bg-blue-100 text-blue-800';
    }
  });

  icon = computed(() => {
    switch (this.type()) {
      case 'success':
        return '✓';
      case 'error':
        return '!';
      case 'warning':
        return '⚠';
      case 'info':
        return 'i';
    }
  });

  defaultTitle = computed(() => {
    switch (this.type()) {
      case 'success':
        return 'Operación completada';
      case 'error':
        return 'Ha ocurrido un error';
      case 'warning':
        return 'Advertencia';
      case 'info':
        return 'Información';
    }
  });
}
