import { Component, input } from '@angular/core';

export interface TableColumn {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
}

@Component({
  selector: 'app-data-table',
  standalone: true,
  templateUrl: './data-table.html',
  styleUrl: './data-table.css',
})
export class DataTableComponent {
  columns = input<TableColumn[]>([]);
  rows = input<Record<string, unknown>[]>([]);
  showActions = input(false);
  emptyMessage = input('No hay datos para mostrar.');

  getCellValue(row: Record<string, unknown>, key: string): string | number | boolean | null {
    const value = row[key];

    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return value;
    }

    return null;
  }

  getRowKey(row: Record<string, unknown>, index: number): string | number {
    const id = row['id'];

    return typeof id === 'string' || typeof id === 'number' ? id : index;
  }
}
