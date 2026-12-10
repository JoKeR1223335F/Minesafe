import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inicio' },
  {
    path: 'inicio',
    title: 'Inicio · MineSafe Cloud',
    loadComponent: () => import('./features/home/home-page').then((module) => module.HomePage),
  },
  {
    path: 'trabajadores',
    title: 'Trabajadores · MineSafe Cloud',
    loadComponent: () => import('./features/workers/workers-page').then((module) => module.WorkersPage),
  },
  {
    path: 'ambiente',
    title: 'Control ambiental · MineSafe Cloud',
    loadComponent: () => import('./features/environment/environment-page').then((module) => module.EnvironmentPage),
  },
  {
    path: 'alertas',
    title: 'Alertas · MineSafe Cloud',
    loadComponent: () => import('./features/alerts/alerts-page').then((module) => module.AlertsPage),
  },
  {
    path: 'dispositivos',
    title: 'Dispositivos IoT · MineSafe Cloud',
    loadComponent: () => import('./features/devices/devices-page').then((module) => module.DevicesPage),
  },
  {
    path: 'gases',
    title: 'Registro de gases · MineSafe Cloud',
    loadComponent: () => import('./features/gases/gases-page').then((module) => module.GasesPage),
  },
  {
    path: 'historial',
    title: 'Historial · MineSafe Cloud',
    loadComponent: () => import('./features/history/history-page').then((module) => module.HistoryPage),
  },
  {
    path: 'reportes-ia',
    title: 'Reportes de IA · MineSafe Cloud',
    loadComponent: () => import('./features/reports/reports-page').then((module) => module.ReportsPage),
  },
  {
    path: 'estadisticas',
    title: 'Estadísticas · MineSafe Cloud',
    loadComponent: () => import('./features/stats/stats-page').then((module) => module.StatsPage),
  },
  {
    path: 'simulador',
    title: 'Simulador · MineSafe Cloud',
    loadComponent: () => import('./features/simulator/simulator-page').then((module) => module.SimulatorPage),
  },
  {
    path: 'configuracion',
    title: 'Configuración · MineSafe Cloud',
    loadComponent: () => import('./features/config/config-page').then((module) => module.ConfigPage),
  },
  { path: '**', redirectTo: 'inicio' },
];
