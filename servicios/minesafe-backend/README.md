# MineSafe backend Python

FastAPI + TimescaleDB + MQTT + SSE/WebSocket para `vistas/MineSafe`.
Reutiliza `minesafe-engine.classify()` y la validación del detector Proteus.
La lógica de features evoluciona `minesafe-ai` con ventanas causales.

## Arranque local (Windows / Python 3.12)

Arrancar el TimescaleDB de los servicios desde `servicios/minesafe-engine`:

```powershell
docker compose up -d timescaledb
```

Después, desde `servicios/minesafe-backend`:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\run.ps1
```

- API: <http://127.0.0.1:8000>
- OpenAPI interactivo: <http://127.0.0.1:8000/docs>
- Estado: <http://127.0.0.1:8000/api/health>
- Configuración opcional: copiar `.env.example` a `.env` y definir
  `MINESAFE_DATABASE_URL` con la misma conexión que utiliza `minesafe-engine`.
  Por defecto se usa la base `minesafe` del Compose, puerto `5432`.
- Ejecutar **un proceso Uvicorn** para mantener un escritor por Edge. TimescaleDB
  confirma la muestra, la evaluación y la cola de salida en una transacción.
- Angular usa SSE o WebSocket. El stream comparte actualizaciones coalescidas
  entre clientes; el historial se consulta por HTTP.

### Esquema compartido y migración

- `public.workers` es el registro central de trabajadores. La API usa esos UUID y
  conserva código, nombre, área, cargo, turno y asignación; los datos adicionales
  de la interfaz se guardan en el esquema `minesafe_api`. El turno asignado no
  es un registro de entradas, salidas u horas trabajadas.
- `public.wearable_telemetry` y `public.sensor_telemetry` reciben los campos del
  contrato original. `minesafe_api` conserva el mensaje completo, las unidades,
  la identidad externa y los tiempos de adquisición/recepción. Identificadores de
  texto como `GAS-DETECTOR-001` se mapean a UUID estables al escribir las tablas
  originales. El historial también incluye lecturas anteriores de esas tablas.
- Mantener un solo escritor MQTT para esos topics. Con la API ingiriendo,
  ejecutar `rules_engine.py --no-db` si se necesita el publicador original de
  alertas MQTT. El predictor original puede seguir consultando `sensor_telemetry`.
  `public.alerts` refleja las alertas emitidas por el backend. `minesafe_api`
  conserva el detalle, la bitácora, los incidentes y los reportes de IA.

Para trasladar el prototipo anterior: detener la API, arrancar TimescaleDB y
ejecutar, **antes** del primer arranque del backend nuevo:

```powershell
.\.venv\Scripts\python.exe -m minesafe_api.migrate_sqlite
```

Lee `data/minesafe.sqlite3` en modo de solo lectura (o `--source <ruta>`).
La importación se puede repetir sin duplicar lecturas o eventos, y no sustituye
registros existentes en `public.workers`. Conservar el archivo SQLite como
respaldo hasta verificar la migración.

### Proteus

1. Desde `Proteus/Practico/Detector-Gases-MQTT`, iniciar el broker existente:

   ```powershell
   .\.venv\Scripts\python.exe -m broker.mqtt_broker
   ```

2. Abrir `proteus/Detector_Gases_MQTT.pdsprj` y ejecutar la simulación con F12.
   El banco publica muestras **simuladas por su firmware** mediante MQTT nativo.
   No requiere un par COM. La ruta COMPIM/serial puede usar el puente existente
   `main.py serial --port COM4`, sustituyendo COM4 por el puerto local configurado.
3. En Angular (`npm start` desde `vistas/MineSafe`), abrir Configuración →
   **Conectar backend local**. Una instalación nueva usa SSE por defecto.

El detector `GAS-DETECTOR-001` conserva su UUID de trabajador. El catálogo asigna
`450-C` al banco para ubicarlo en el plano: es una ubicación configurada, no GPS.
En Dispositivos se pueden registrar sensores fijos con el mismo `sensor_id` del
emisor y editar la zona. El tipo de mensaje debe coincidir con el registro.

### Topics de entrada

```text
industrial/workers/+/telemetry
industrial/workers/telemetry
industrial/devices/+/status
shp/mina/wearable/+
shp/mina/sensor/+
minesafe/v1/+/+/+/telemetry
```

Se conservan payload original, topic, identidad, origen, calidad, adquisición
y recepción. `%LEL` y `%vol CH₄` son magnitudes distintas. Los datos ausentes son
`null`, incluyendo humedad, batería y señal del banco. Los dispositivos sin
datos recientes pasan a desconectados: 45 s para portátiles y 150 s para sensores
fijos por defecto, configurables según el intervalo de muestreo.

Con `message_id`, la deduplicación sobrevive al reinicio. Legacy con tiempo usa
un ID determinista por dispositivo/instante; conflictos se rechazan. En el banco
nativo sin reloj ni secuencia se usa hora de recepción; no es posible deduplicar
reenvíos de aplicación ni reconstruir adquisición con precisión. QoS1 se confirma
después del commit; QoS0 del firmware sigue siendo QoS0. Las lecturas tardías se
archivan sin normalizar alertas más recientes.

Las reglas del servidor tienen versión y umbrales editables. La alarma original
del firmware se conserva por separado: sus umbrales de H₂S difieren de los del
servicio legacy. La normalización de riesgo requiere dos muestras válidas
consecutivas y banda de retorno. Reconocer/atender/cerrar es una acción del
operador; una nueva lectura peligrosa vuelve a abrir una alerta después del cierre.

Los portátiles compatibles pueden emitir `sos: true`. El identificador y la
asignación se validan, y una nueva señal no duplica un SOS ya abierto. Un
trabajador autenticado puede registrar el suyo desde Angular. El cierre de
alertas críticas conserva un informe con acciones, ubicación disponible y
trabajador identificado. Las transiciones de alertas se publican desde la cola
local en `shp/mina/alerts` con `message_id` para deduplicación por el consumidor.

### Acceso con cuentas

Para un piloto con usuarios, configurar `MINESAFE_REQUIRE_AUTH=true` antes de
iniciar la API y dar de alta el primer administrador:

```powershell
.\.venv\Scripts\python.exe -m minesafe_api.manage_accounts admin --role Administrador
```

Abrir Angular y API con el mismo nombre de host (por ejemplo ejecutar Angular
con `npm start -- --host 127.0.0.1` y abrir `http://127.0.0.1:4200`), para
que la sesión HTTP también funcione con SSE/WS. Desde Configuración, el
administrador puede dar de alta un supervisor o vincular un usuario al registro
de un trabajador. Fuera del banco local usar HTTPS y `MINESAFE_SECURE_COOKIE=true`;
las sondas y métricas quedan en la red interna.

### Réplica cloud y archivo

La instancia receptora tiene su **propio** TimescaleDB y usa
`MINESAFE_SYNC_RECEIVER=true`, `MQTT_ENABLED=false` y `MINESAFE_SYNC_KEY`.
En el Edge, configurar `MINESAFE_CLOUD_URL=https://servidor` y la misma clave
de al menos 32 caracteres. En laboratorio se acepta `http://127.0.0.1`.
El Edge sigue guardando y emitiendo alertas locales mientras la réplica está
desconectada; al volver, envía primero alertas e incidentes. `/api/health`
expone registros pendientes, el más antiguo y la última confirmación.
La réplica es de consulta: las decisiones y operaciones siguen en el Edge.

Generar y verificar archivos del periodo antes de que expire la retención
de las hypertables. Ejemplo para días UTC (fin excluido):

```powershell
.\.venv\Scripts\python.exe scripts/archive_telemetry.py 2026-12-01 2026-12-02 telemetry-2026-12-01.jsonl.gz
```

Subir el archivo y su manifiesto al almacenamiento de largo plazo, comprobar
SHA‑256 y ensayar la recuperación. El exportador no elimina filas. Para el
resto del estado operativo respaldar PostgreSQL completo, incluyendo los
esquemas `public` y `minesafe_api`.

## Contrato HTTP

| Ruta | Función |
|---|---|
| `GET /api/health` | MQTT, almacenamiento y disponibilidad ML |
| `GET /livez`, `GET /readyz`, `GET /metrics` | Sondas y métricas del servicio |
| `GET /api/state` | Estado completo del tablero |
| `GET /api/telemetry/stream` | SSE, evento `snapshot`, reconexión automática |
| `WS /api/telemetry/ws` | Mismo estado completo en JSON |
| `GET /api/telemetry` | Payloads normalizados; `device_id,since,until,limit` |
| `GET /api/history` | Lecturas/eventos; `since,until,zone,worker,limit,offset` |
| `GET /api/stats?days=30` | Agregados ambientales sobre todo el histórico del periodo |
| `POST /api/commands` | Trabajadores, dispositivos, alertas, umbrales y plano |
| `GET /api/incidents/{id}` | Informe de alerta crítica cerrada |
| `GET /api/session`, `POST /api/session/login`, `POST /api/accounts` | Sesiones y administración de cuentas |
| `POST /api/sync` | Recepción idempotente de registros Edge (réplica opcional) |
| `POST /api/devices/{id}/warning` | Publicar advertencia compatible con el LCD |
| `GET /api/ai/health` | Disponibilidad y metadatos del bundle |
| `GET /api/ai/report` | Evaluación temporal, referencias y perfiles |
| `GET /api/ai/reports` | Reportes de situaciones; `active,before,limit` |
| `GET /api/ai/predictions` | Último resultado por dispositivo |
| `POST /api/ai/predict` | Inferencia bajo demanda |

Comando de ejemplo:

```json
{"name":"alert.action","data":{"id":"AL-...","action":"ack","owner":"Ana"},"user":"Ana"}
```

Comandos: `worker.create/update`, `device.create/assign/unassign/install/toggle/maintenance`,
`alert.action`, `config.threshold`, `map.create/toggle/delete`. Entradas inválidas
responden 422; conflictos de negocio 409. La UI espera la confirmación de guardado.
Los umbrales/registros/plano son del servidor; conexión, sonido y rol local son
preferencias del navegador. La demo conserva su almacenamiento anterior.

El snapshot completo se envía al conectar, con cada actualización y cada 5 s.
Una cola acotada por conexión conserva el estado más reciente. Al reconectar se
recupera el estado actual persistido, no se reproducen todos los eventos SSE.
El historial completo se consulta por HTTP y tiene paginación.

Las advertencias al monitor se publican QoS1 en
`industrial/workers/<uuid>/alerts`. La respuesta acredita publicación al broker,
no recepción humana. Los estados del LCD se conservan en `mqttStatus`.

## Machine learning

```powershell
.\.venv\Scripts\python.exe -m minesafe_api.ml.train --horizons 5 10 15
```

Escribe `artifacts/models.joblib` y `artifacts/models.report.json`.
`run.ps1` ejecuta este entrenamiento una vez si falta el bundle; para reentrenar,
ejecutar el comando anterior y reiniciar la API. No reemplaza modelos del servicio anterior.

- CO, H₂S y O₂: HistGradientBoosting, regresión logística y Random Forest;
  selección de clasificador por average precision **en validación**, calibración
  en una partición independiente. HistGradientBoostingRegressor pronostica el valor.
- GPR: kernels Matérn/RBF seleccionados en validación, subconjunto acotado del
  entrenamiento, intervalo ajustado con residuos de calibración.
- K-means: escalado solo con train, selección de K en validación, distancia al perfil.
- Isolation Forest: anomalías multivariadas; umbral con datos de calibración.
- Split global cronológico 60/10/10/20, purga de 60 min. Sin interpolación futura
  ni validación aleatoria interna del boosting. Persistencia como referencia.
- Tracker de confirmación compartido entre evaluación e inferencia. Un hueco o
  cambio de zona rompe la continuidad. Se evalúan eventos, anticipación y falsas
  alarmas por sensor/día, además de MAE, Brier/AP y cobertura.

La inferencia requiere un **sensor fijo** y 31 minutos cerrados consecutivos de
CO/H₂S/O₂. No inventa humedad. Los portátiles, ventanas incompletas y datos antiguos
devuelven `status: unavailable`, una razón y `predictions: []`. En modo externo
Angular no sustituye ese estado por una heurística local. K-means describe gases,
no identifica hierro ni otros minerales. El dataset de entrenamiento es sintético;
la cobertura global de los intervalos no garantiza cobertura en precruces (ver
el desglose `before_crossing` del reporte).

### Reportes de situaciones

La inferencia automática evalúa a 15 min y abre un reporte al detectar un
cruce confirmado por el clasificador, un umbral del modelo ya cruzado, una
anomalía de Isolation Forest o una distancia atípica al perfil de K-means.
El reporte registra dispositivo, zona, versión, hora y evidencia; para gases
incluye pronóstico e intervalo de GPR. Se actualiza la misma detección mientras
persiste. El historial distingue el fin de una detección de la falta de datos
para reevaluarla. Las peticiones con ventanas proporcionadas por el usuario no
crean reportes operativos.

Angular muestra los activos al inicio y en el menú. **Reportes de IA** permite
consultar el historial, ver la evidencia y descargar cada caso en JSON.

## Verificación

```powershell
.\.venv\Scripts\python.exe -m pytest -q
# Para incluir la prueba de integración real, indicar una conexión con CREATEDB:
# $env:MINESAFE_TEST_DSN = 'postgresql://minesafe:minesafe@127.0.0.1:5432/minesafe'
# Con Proteus y el broker en ejecución; solo observa, no genera datos:
.\.venv\Scripts\python.exe scripts/check_live.py
```

Las pruebas usan bases temporales: validación de contratos/unidades, fallos,
deduplicación, mensajes tardíos, histéresis, persistencia, comandos HTTP, WebSocket,
causalidad, cortes de ventanas e inferencia del bundle entrenado.

La prueba de TimescaleDB crea una base separada, inicializa el esquema original,
comprueba registros compartidos, históricos y migración, y elimina esa base temporal.
Los datos del Compose se guardan en su volumen `tsdata`. Las dependencias
instaladas se documentan en `requirements.lock.txt`.
