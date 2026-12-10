import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BreadcrumbItem } from '../breadcrumb/breadcrumb';

@Component({
  selector: 'app-page-header',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './page-header.html',
  styleUrl: './page-header.css',
})
export class PageHeaderComponent {
  breadcrumbs = input<BreadcrumbItem[]>([]);
  title = input.required<string>();
  description = input('');
}
