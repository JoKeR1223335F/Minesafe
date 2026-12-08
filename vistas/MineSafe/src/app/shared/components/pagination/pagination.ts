import { Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-pagination',
  standalone: true,
  templateUrl: './pagination.html',
  styleUrl: './pagination.css',
})
export class PaginationComponent {
  totalPages = input(0);
  page = input(1);
  totalItems = input(0);

  pageChange = output<number>();

  pages = computed(() => {
    const total = Math.max(0, this.totalPages());
    return Array.from({ length: total }, (_, index) => index + 1);
  });

  goToPage(page: number): void {
    const total = this.totalPages();

    if (page < 1 || page > total || page === this.page()) {
      return;
    }

    this.pageChange.emit(page);
  }

  previous(): void {
    this.goToPage(this.page() - 1);
  }

  next(): void {
    this.goToPage(this.page() + 1);
  }
}
