import { RenderMode, ServerRoute } from '@angular/ssr';

// Las vistas se renderizan en el cliente: el estado semilla usa Math.random y
// Date.now, y la sesión vive en localStorage. Renderizarlas en el servidor
// produciría HTML distinto al del navegador y errores de hidratación. El
// servidor Node sigue sirviendo los activos estáticos, el JSON de ML y las
// rutas profundas de la SPA.
export const serverRoutes: ServerRoute[] = [
  {
    path: '**',
    renderMode: RenderMode.Client,
  },
];
