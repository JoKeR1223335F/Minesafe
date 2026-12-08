import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  templateUrl: './confirm-dialog.html',
  styleUrl: './confirm-dialog.css',
})
export class ConfirmDialogComponent {
  open = input(false);
  title = input('¿Estás seguro?');
  message = input('Esta acción no se puede deshacer.');
  cancelText = input('Cancelar');
  confirmText = input('Confirmar');
  loading = input(false);

  cancel = output<void>();
  confirm = output<void>();
}
