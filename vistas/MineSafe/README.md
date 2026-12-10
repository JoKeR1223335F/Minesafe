# MineSafe Cloud · Frontend Angular

Aplicación Angular para MineSafe Cloud, conectada al backend Python por HTTP y SSE/WebSocket. Incluye recepción MQTT de Proteus, gestión persistente de alertas e inventario, plano, historial y modelos ML. Conserva un modo de simulación local.

> **Estado:** piloto académico. El banco Proteus transmite nueve magnitudes simuladas por firmware. Los modelos se entrenan con históricos sintéticos.

## Inicio rápido

Requisitos: Node.js 20+ y npm.

```bash
cd vistas/MineSafe
npm install
npm start          # http://localhost:4200
npm run build      # compilación de producción y del servidor Node
npm test           # pruebas unitarias con Vitest
npm run serve:ssr:MineSafe   # sirve la SPA compilada en http://localhost:4000
```

El servidor SSR solo acepta los hosts declarados en `angular.json` (`localhost` y `127.0.0.1`). Para un despliegue real, agregue el dominio público a `security.allowedHosts` o defina `NG_ALLOWED_HOSTS`; no use `*` sin un proxy que valide el encabezado `Host`.

Una instalación nueva conecta por SSE a `http://127.0.0.1:8000/api/telemetry/stream`.
Para un navegador con preferencias anteriores, usar **Configuración → Conectar backend local**.
Arranque de API, broker y Proteus: [backend Python](../../servicios/minesafe-backend/README.md).
El simulador local se activa explícitamente en Configuración y conserva sus datos anteriores.

## Vistas

| Ruta | Vista | Contenido principal |
| --- | --- | --- |
| `/inicio` | Inicio | KPIs, mapa de Marcona, plano didáctico por nivel, rutas/refugios, predicción ML y bitácora |
| `/trabajadores` | Trabajadores | Directorio, alta/edición, certificaciones, asignación de monitor, ficha y advertencia |
| `/ambiente` | Control ambiental | Comparativa por gas y nivel, detalle de zona, tendencia y exportación |
| `/alertas` | Alertas | Bandeja, filtros, drawer de gestión, bitácora, reconocimiento y cierre |
| `/dispositivos` | Dispositivos IoT | Inventario, estados, batería, mantenimiento, alta y asignación |
| `/gases` | Registro de gases | Catálogo, unidades, umbrales, dirección de riesgo y edición validada |
| `/historial` | Historial | Lecturas y eventos, rangos, filtros, gráfico y exportación CSV |
| `/estadisticas` | Estadísticas | Alertas por día/tipo, tiempos de atención, ranking de zonas y métricas ML |
| `/simulador` | Simulador | Ocho escenarios, velocidad, batería, comunicación, movimiento y evacuación |
| `/configuracion` | Configuración | Cuentas del servidor (administrador), reglas, umbrales, integración, auditoría y preferencias |

## Arquitectura

```
src/app/
  core/
    models.ts        Contratos TypeScript de entidades, configuración y mensajes
    seed.ts          Datos semilla, catálogo de gases y configuración inicial
    mine-store.ts    Estado reactivo (signals), simulador, reglas y acciones CRUD
    backend.service.ts  HTTP, SSE/WebSocket, reconexión y estado del servidor
    ml.service.ts     Carga de métricas, inferencia local y cliente HTTP del backend
    format.ts        Formato, clases de riesgo, CSV y descargas
  layout/shell.ts    Navegación, topbar, notificaciones, banner de evacuación y toasts
  shared/            Iconos, gráfico SVG, drawer y modal
  features/          Una página standalone por vista
    home/mine-map.*   Plano interactivo, capas y editor de rutas/refugios
    home/worker-preview.ts  Gases, dispositivo y alertas del trabajador seleccionado
public/ml/           Métricas publicadas del experimento GPR + K-means
```

- **Estado:** un único `MineStore` con Angular signals. Las vistas derivan sus datos con `computed`; las mutaciones pasan por acciones del store.
- **Persistencia externa:** TimescaleDB compartido con los servicios MineSafe, incluida la tabla `workers`. El snapshot contiene 600 lecturas recientes y 300 eventos; Historial consulta la base por periodo con paginación. Las mutaciones se confirman en el servidor.
- **Persistencia de demo:** `localStorage` con `minesafe.cloud.v3`. Las preferencias de conexión usan `.connection`; no se mezclan muestras del simulador con las del servidor.
- **Renderizado:** el servidor Node sirve la SPA y las rutas profundas; las vistas se hidratan en el cliente (`RenderMode.Client`). No se renderizan en servidor porque el estado semilla usa aleatoriedad y `localStorage`, lo que provocaría HTML distinto y errores de hidratación.
- **Simulación:** ciclo cada 2.2 s (configurable), 3 niveles, 18 zonas, 44 trabajadores y 46 monitores iniciales; 24 son equipos virtuales de Proteus. Genera lecturas, movimiento, drenaje de batería, fallos, alertas y eventos.
- **Reglas:** gases personales (O₂, CO, H₂S, LEL), gases fijos (CO₂, NO₂), SOS, inmovilidad, zona restringida, desconexión, batería y fallo de sensor. Las alertas no se cierran solas: cuando la condición se normaliza quedan pendientes de gestión.
- **Evacuación:** el escenario 8 ordena evacuar el nivel afectado y bloquea el reingreso hasta finalizar la evacuación o resolver la alerta de sustancia desconocida.

## Mapa de Marcona y plano didáctico

**Inicio → Mapa de Marcona** muestra un mapa de superficie local que sigue disponible sin Internet. El contorno y las vías simplificadas provienen de [OpenStreetMap, Mina Marcona (vía 200953374, versión 5)](https://www.openstreetmap.org/way/200953374) bajo [ODbL](https://www.openstreetmap.org/copyright). Se diferencia del plano subterráneo ficticio. Los puntos públicos de Tajo 5, Zona Minera 2 y Tajo 14 proceden de la [segunda MEIA de Shougang, p. 7](https://www.shougang.com.pe/SHP%202MEIA%20ppt-Jul24%2021horas.pdf#page=7), con transformación de UTM WGS 84 zona 18S (EPSG:32718) a WGS 84 (EPSG:4326).

El visor comprueba rango WGS 84, cobertura de la vista y pertenencia al contorno cartográfico. Los 24 puntos `PROTEUS-LAB-001` a `PROTEUS-LAB-024` son ubicaciones simuladas dentro del contorno, no coordenadas de personas ni de equipos instalados. Para telemetría externa se grafica la última posición válida que el equipo reportó, indicando su origen; una zona asignada sin coordenadas no genera un pin. La pertenencia al contorno OSM no acredita precisión de campo ni sustituye mapas autorizados. En **Dispositivos IoT → Proteus** puedes filtrar y abrir el mapa desde la ficha. Para recibir la flota desde MQTT, ver el [publicador de laboratorio](../../Proteus/Practico/Detector-Gases-MQTT/README.md#flota-virtual-para-angular).

Desde **Inicio → Plano didáctico → Opciones del plano**:

- Localizar un trabajador cambia al nivel correspondiente y abre su resumen junto al plano. Incluye pestañas de gases, dispositivo y alertas, con enlaces a su ficha e historial filtrado.
- Las capas permiten mostrar personal, códigos, rutas y refugios. **Solo riesgo** destaca las zonas y trabajadores en precaución o estado crítico.
- **Dibujar ruta:** indicar el nombre, marcar al menos dos puntos y guardar. Se puede deshacer el último punto o cancelar.
- **Añadir refugio:** indicar nombre y capacidad, marcar su posición y guardar.
- **Gestionar rutas y refugios:** habilitar/deshabilitar rutas y eliminar elementos del nivel seleccionado. En modo externo se guardan en el servidor; en simulación, en el navegador.
- El rol Observador permite consultar el plano con los controles de edición deshabilitados.

El plano es esquemático; los trazados son referencias visuales. Para dibujar con teclado, enfocar el plano, mover el cursor con las flechas y marcar con Enter o Espacio. Mayús + flecha mueve un paso fino y Escape cancela el trazado.

En móvil, el menú lateral se abre desde la barra superior y el plano permite desplazamiento horizontal. La navegación admite teclado, cierre con Escape y retorno del foco al botón de menú.

## Integración ML

`servicios/minesafe-backend` expone `/api/ai/health`, `/report` y `/predict`.
El tablero recibe predicciones por snapshot y consulta por dispositivo:

```json
{"sensor_id":"FIX-450-C","zone":"450-C","horizon_min":15}
```

El servidor obtiene su ventana persistida. Devuelve `predictions`, `status`,
`reason` y `profile`. La IA requiere sensores **fijos** y 31 minutos consecutivos
de CO/H₂S/O₂. El banco portátil no se convierte artificialmente en sensor fijo.
Boosting/regresión logística/Random Forest se comparan en validación; GPR añade
pronóstico e intervalos, K-means perfiles e Isolation Forest anomalías. Métricas
del bundle actual en `/api/ai/report`. No se identifica mineralogía.

La heurística local y el reporte del piloto anterior se usan solamente en la
demostración. Una desconexión o falta de historial externo se muestra explícitamente.

## Telemetría

Flujo activo: **Proteus → MQTT :1883 → FastAPI :8000 → SSE/WebSocket → Angular**.
La barra superior muestra conexión API/MQTT y contador de mensajes. Al desconectar,
los dispositivos dejan de considerarse conectados; el simulador no se activa como
respaldo. Se conservan `null` para datos no enviados. El detalle del dispositivo
muestra las nueve magnitudes, unidades, calidad y alarma del firmware. La zona de
Proteus es una asignación de registro, no una coordenada medida.

## Presupuesto e infraestructura

El escenario reducido de 1 km, 50 trabajadores y 12 estaciones es un ejercicio de radio; no sustituye el dimensionamiento del proyecto: 1.200 wearables y 180 sensores. La red leaky feeder y el inventario se evalúan como opciones sin acreditar una instalación existente. Ver:

- `comun/presupuesto/calcular_presupuesto.py`
- `comun/presupuesto/supuestos.json`
- `comun/presupuesto/partidas.csv`
- `comun/presupuesto/inventario_shp.csv`

## Supuestos y límites declarados

- Los umbrales iniciales son valores de demostración; deben validarse con higiene ocupacional, normativa aplicable y el procedimiento de la unidad minera.
- `%LEL` no equivale a `%vol CH₄`. La conversión exige el LIE del gas y no se aplica como regla fija para mezclas.
- En demostración el rol local es una preferencia. Con autenticación activada en el backend, Administrador y Supervisor inician sesión y el perfil Trabajador accede a su propio SOS. La API controla los permisos.
- El DNI, contactos de emergencia, alergias y grupos sanguíneos son ficticios. No deben usarse con personas reales sin base legal y medidas de protección de datos.
- La cobertura global y en precruces difiere; consultar el reporte del bundle usado.
- El plano, las posiciones y los recorridos son esquemáticos; no provienen de un levantamiento del piloto.
- El BPM del prototipo físico es sintético y no se presenta como medición validada.
- En modo externo las advertencias se publican en MQTT para el monitor Proteus.
  La confirmación del broker no equivale a recepción humana.

## Verificación realizada

- `npm run build`: compilación de navegador y servidor correcta.
- Pruebas funcionales en navegador (CDP): las 10 rutas renderizan; alta de trabajador; mantenimiento de dispositivo; reconocimiento de alerta; edición/restauración de umbrales; cambio de rol y modo lectura; cambio de pestañas del historial; escenario 8 con evacuación y finalización; exportaciones y gráficos sin errores de consola.
- Pruebas de selects, persistencia y responsive básico en 1440 px y 390 px.
- Servidor Node: las 11 rutas (incluida `/`) responden 200, las rutas profundas sirven la SPA y `/ml/resultado_gpr_kmeans.json` responde 200. El renderizado de vistas es de cliente por diseño.

Pruebas automatizadas del plano: `npm test -- --watch=false` ejecuta cinco casos en `src/app/core/mine-map-state.spec.ts`: migración compatible del estado v3, persistencia por nivel, eliminación persistente, validación de geometría/capacidad y modo lectura.

Cuatro pruebas adicionales en `core/backend-integration.spec.ts` comprueban
aislamiento entre demo y telemetría, valores ausentes, pérdida/reconexión y
rechazos HTTP sin cambios optimistas. Se verificó en navegador el flujo Proteus
MQTT → TimescaleDB → SSE/WebSocket. Los reportes de IA aparecen al inicio y se
pueden consultar y descargar desde **Reportes de IA**. El detalle conserva el
algoritmo, el instante, la zona, el dispositivo y la evidencia de cada caso.

Comprobaciones adicionales en navegador (CDP): selección de trabajador y sus pestañas, historial contextual, dibujo mediante clic y teclado, creación/eliminación de rutas, creación de refugios, recarga persistente y navegación móvil en 390 y 320 px. Las comprobaciones CDP se ejecutaron con un script externo.

## Documentación relacionada

- `comun/01_requerimientos.md`
- `comun/02_machine_learning.md`
- `comun/03_infraestructura.md`
- `comun/04_comunicacion.md`
- `comun/presupuesto/`
- `servicios/minesafe-ai/README.md`

## Próximos pasos sugeridos

1. Integrar la identidad corporativa y validar el acceso en el entorno de producción.
2. Validar la adquisición física y ampliar el registro de instalaciones.
3. Validar umbrales y procedimientos con operación, higiene ocupacional y seguridad minera.
4. Probar el modelo con datos reales etiquetados y un conjunto retenido por sector/tiempo; no promover con las métricas sintéticas actuales.
5. Completar pruebas unitarias y e2e en el repositorio, incluidas accesibilidad y presupuesto de rendimiento.
