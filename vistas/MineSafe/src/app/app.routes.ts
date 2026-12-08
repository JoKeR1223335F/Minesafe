import { Routes } from '@angular/router';

import { AlertsPageComponent } from './features/alerts/pages/alerts-page/alerts-page';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'alerts',
    pathMatch: 'full',
  },
  {
    path: 'alerts',
    component: AlertsPageComponent,
  },
  {
    path: '**',
    redirectTo: 'alerts',
  },
];
