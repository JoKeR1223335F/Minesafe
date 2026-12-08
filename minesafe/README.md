# MineSafe Cloud

Centro de control minero (prototipo académico con simulador IoT). Portado desde el HTML standalone v4 a **Vite + React 18**.

## Uso

```bash
npm install
npm run dev        # desarrollo en http://localhost:5173
npm run build      # genera dist/ (estático)
npm run preview    # sirve dist/ localmente
```

## Despliegue

Sitio 100 % estático (sin backend; los datos se guardan en `localStorage`, clave `minesafe.v2`).

- **Vercel / Netlify**: importa el repo; ya incluyen `vercel.json` / `netlify.toml` (build `npm run build`, salida `dist`).
- **GitHub Pages / S3 / Nginx**: sube el contenido de `dist/`. Si lo sirves bajo una subruta, añade `base: '/subruta/'` en `vite.config.js`.

## Estructura

| Archivo | Contenido |
|---|---|
| `src/logic.js` | Lógica y simulador (clase `Component`, sin cambios funcionales) |
| `src/view.jsx` | Vista JSX **generada** desde la plantilla original |
| `scripts/template.src.html` | Plantilla original (`sc-for`, `sc-if`, `{{ }}`) |
| `scripts/compile-template.mjs` | Compilador plantilla → JSX (`npm run compile`) |
| `src/dc.jsx` | Mini-runtime: clase base `DCLogic` y puente a React |
| `src/styles.css`, `public/fonts` | Estilos y fuente Archivo |

Para cambiar la interfaz edita `scripts/template.src.html` y ejecuta `npm run compile`, o edita `src/view.jsx` directamente y prescinde del compilador.
