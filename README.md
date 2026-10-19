# MineSafe Cloud — Documento de traspaso (para continuar con otra IA)

> Pega este documento al inicio de la nueva conversación y adjunta los archivos de código
> (`minesafe-sim`, `minesafe-engine`, `minesafe-ai`). El código completo NO está dentro de este
> documento; aquí están el contexto, las decisiones, los contratos entre módulos y lo pendiente.

## 1. Quién es el usuario y cómo trabaja

- Estudiante de un curso de servicios cloud. Escribe en español, informal y directo.
- Entorno: **Arch Linux, shell fish**, Docker, ruta `~/dev/Projects/servicios-cloud/`.
- Arch aplica PEP 668: **cada carpeta usa su propio venv** (`python -m venv .venv`,
  `source .venv/bin/activate.fish`). No usar `--break-system-packages`.
- Preferencias detectadas:
  - Cada parte nueva va en una **carpeta aparte**, sin modificar lo anterior.
  - Le sirve una explicación breve de **qué hace cada herramienta y para qué**.
  - Pega bloques enteros de comandos; si uno falla, los siguientes fallan en cascada.
    Conviene darle los pasos **por separado**.
  - Si un archivo se descarga pero no se copia sobre el anterior, sigue ejecutando la versión vieja
    (pasó dos veces). Pedirle verificar con `grep` de algo que solo exista en la versión nueva.
  - Antes de crear un archivo montado en Docker, debe existir como **archivo** (si no, Docker crea
    una carpeta y falla con "not a directory").

## 2. El proyecto (documento del curso)

**MineSafe Cloud**: sistema de seguridad de vida en tiempo real para ~1,200 trabajadores de
**Shougang Hierro Perú (SHP)**, con zonas dispersas (Mina, San Nicolás, San Juan), conectividad
limitada (enlace actual de 100 Mbps) y dispositivos wearable multigás + sensores ambientales.

El usuario pegó los Capítulos IV a VIII ya redactados. **Falta redactar el Capítulo IX
"Programación y procesamiento distribuido"** (solo existe el título). Estructura que propuse
(no confirmada por el usuario):

1. Modelo de procesamiento: stream en edge para alertas, batch en cloud para analítica.
2. Mensajería y colas (MQTT → broker; reintentos con buffer local).
3. Procesamiento de eventos (reglas de umbral, correlación zona/trabajador/tiempo).
4. Escalamiento horizontal (HPA en Kubernetes, de ~126 a ~260 msg/s).
5. Tolerancia a fallos (sincronización edge↔cloud, idempotencia, resolución de conflictos).
6. Procesamiento batch / ML sobre almacenamiento de objetos.
7. Serverless/funciones (opcional): notificaciones y reportes.
8. Observabilidad (logs centralizados, métricas de latencia).

### Decisiones ya tomadas en los capítulos del usuario

- **Modelo híbrido**: *Edge/On-Premise detecta y responde en tiempo real; Cloud almacena, analiza,
  predice e integra.* Los comandos de control OT (apagar máquinas, explosiones) nunca pasan por la nube.
- Objetivos: **RPO ≤ 1 min y RTO ≤ 5 min** para alertas críticas; RPO ≤ 15 min para datos ambientales.
- Carga: ~126 msg/s hoy, ~260 msg/s proyectados. Volumen: ~336 GB/mes, ~4 TB/año, ~20 TB en 5 años.
- On-premise: VMware vSphere 7, 2× Dell PowerEdge R740 (112 núcleos, 512 GB), 2× HPE DL380 con
  Oracle 19c, Synology NAS 48 TB, VLANs 10–99.
- Contenedores: VM Linux → Kubernetes (3 control plane + 3 workers); Deployments `shp-iot`(2),
  `shp-api`(2), `shp-data`(2), `shp-ai`(1), `shp-web`(2); imágenes en Harbor.
- Cloud (AWS): EKS, EFS, object storage con clases Hot/Cool/Archive; VPN site-to-site.
- Base de datos: **PostgreSQL + TimescaleDB** (tablas `wearable_telemetry`, `sensor_telemetry`,
  `workers`, `alerts`); retención 12 meses, compresión a los 7 días.
- Integración futura con SAP S/4HANA.

## 3. Estructura construida (tres carpetas independientes)

```
servicios-cloud/
├── minesafe-sim/      Paso 1: simulador de ingesta + broker MQTT
├── minesafe-engine/   Paso 2-3: consumidor + motor de reglas + TimescaleDB
└── minesafe-ai/       IA: alerta temprana y pronóstico de gases
```

Orden recomendado de construcción acordado: (1) ingesta → (2) reglas de gases con alerta local →
(3) TimescaleDB → (4) **buffer y sincronización edge→cloud (PENDIENTE)** → (5) dashboard →
(6) escalamiento en Kubernetes → (7) analítica/ML.

### 3.1 `minesafe-sim` (sin cambios desde que se entregó)

Archivos: `simulator.py`, `docker-compose.yml` (solo Mosquitto), `mosquitto/mosquitto.conf`,
`requirements.txt` (`paho-mqtt>=2.0`).

- Broker: contenedor `minesafe-mqtt` (eclipse-mosquitto:2), puerto 1883, anónimo.
- Topics: `shp/mina/wearable/<device_id>` y `shp/mina/sensor/<sensor_id>`.
- Wearable cada 10 s: `time, worker_id, device_id, latitude, longitude, zone, battery, gas_co,
  gas_h2s, gas_o2, temperature, heart_rate, status`.
- Sensor cada 15 s: `time, sensor_id, zone, gas_co, gas_h2s, gas_ch4, o2_level, temperature,
  humidity, pm25, noise`.
- Carga por defecto: 1,200 wearables + 100 sensores ≈ 127 msg/s; `--speed 2` ≈ 253 msg/s.
  Tasa = `(workers/10 + sensors/15) × speed`.
- Opciones: `--host --port --workers --sensors --speed --event-prob (0.002) --force-event
  {co,h2s,o2_drop} --duration --seed --qos --dry-run`.
- Eventos anómalos: **saltan de golpe** (CO 40–120, H2S 12–40, O2 15–19) durante 4–8 mensajes.
  Por eso la IA no puede anticiparlos.
- Los IDs de wearable dependen de `--seed`; los de sensor cambian si cambia `--workers`.

### 3.2 `minesafe-engine`

Archivos: `rules_engine.py`, `test_rules.py` (9 pruebas, pasan), `docker-compose.yml` (solo
TimescaleDB), `requirements.txt` (paho-mqtt, psycopg[binary]), `db/init.sql`, `db/checks.sql`.

- Contenedor `minesafe-db` (timescale/timescaledb:latest-pg16), usuario/clave/BD `minesafe`,
  puerto 5432. `init.sql` solo corre al crear el volumen (`docker compose down -v` para rehacer).
- `rules_engine.py` se suscribe a `shp/mina/wearable/+` y `shp/mina/sensor/+` (QoS 1), evalúa
  reglas y **publica la alerta ANTES de escribir en BD**; la escritura es asíncrona en un hilo
  (`Writer`) con lotes de 500 y buffer en memoria (máx. 200,000 filas; las alertas nunca se descartan).
  Si la BD cae, sigue alertando y reintenta cada 2 s.
- Umbrales **referenciales** (validar con DS 024-2016-EM): CO 25/50 ppm, H2S 10/20 ppm,
  CH4 1.0/2.5 %vol (solo sensores), O2 bajo 19.5/18 %, batería baja 15/5 % (solo wearables).
- Ciclo de vida de alerta: se abre una vez, escala `warning→critical`, se resuelve tras 2 lecturas
  normales (`--resolve-after`). Estado en memoria.
- Publica en `shp/mina/alerts` JSON con `event` (opened/escalated/resolved), `alert_id`, `type`,
  `severity`, `value`, `threshold`, `zone`, `worker_id`, `device_id`, `sensor_id`, lat/lon y
  `detection_latency_ms`.
- Opciones: `--host --port --db --no-db --persistent --client-id --resolve-after --batch-size
  --max-buffer`. Log de estadísticas cada 5 s.
- `db/checks.sql` (19 bloques) revisa volumen, ritmo, calidad, alertas y estado de TimescaleDB:
  `docker exec -i minesafe-db psql -U minesafe -d minesafe < db/checks.sql`.
- **Limitación conocida**: al reiniciar el motor se pierde el estado en memoria y las alertas
  `active` anteriores quedan abiertas para siempre en la tabla `alerts`.
- Prueba de tolerancia a fallos para la defensa: `docker stop minesafe-db` (el motor sigue
  alertando) y `docker start minesafe-db` (el buffer se vuelca).

### 3.3 `minesafe-ai`

Archivos: `config.py`, `features.py`, `generate_history.py`, `train.py`, `predictor.py`,
`test_ai.py` (4 pruebas, pasan), `requirements.txt`, `README.md`.

- **Objetivo**: detectar ANTES de que las reglas del edge se crucen. La IA no reemplaza las reglas.
- Por gas (CO, H2S, O2 bajo): un clasificador (probabilidad de cruzar el umbral warning en los
  próximos 15 min, solo sobre minutos aún seguros) y un regresor (valor a +15 min).
  Modelos: scikit-learn `HistGradientBoosting*`. Se guardan en `models/model_<gas>.joblib`.
- Variables (`features.py`, compartido por entrenamiento e inferencia): nivel, cambios a
  1/5/10/15/30 min, medias/desviación/máx/mín móviles, aceleración, máx/media de sensores vecinos
  de la misma zona (y su cambio a 5 min), otras variables del sensor, hora local (America/Lima) y zona.
  Una prueba verifica que la ventana de 60 min en vivo da las mismas variables que el entrenamiento.
- **Datos sintéticos**: el simulador MQTT no sirve para entrenar (picos instantáneos).
  `generate_history.py` crea 45 días × 12 sensores por minuto (~777k filas, ~58 MB) con ciclo diario,
  fugas graduales, casi-eventos que no cruzan, picos abruptos, propagación a vecinos y correlaciones.
- Evaluación honesta: división por tiempo 60/20/20, umbral elegido en validación (F-beta, default
  `--beta 1`), métricas por evento (detección, minutos de anticipación, falsas alarmas por sensor-día).
- **Resultados en prueba** (datos sintéticos): fugas graduales 100 % detectadas con 8–10 min de
  anticipación mediana; propagadas 91–100 %; **picos abruptos 0 %** (límite real); falsas alarmas
  CO 0.27, H2S 0.14, O2 0.09 por sensor-día. El pronóstico reduce el error frente a "repetir el
  último valor", sobre todo justo antes de un cruce (CO: 17.7 vs 30.2 ppm).
- `predictor.py`:
  - `replay`: reproduce el histórico minuto a minuto (demo reproducible).
  - `live`: lee `sensor_telemetry` cada minuto (promedio por minuto), escribe `ai_predictions`
    y `ai_warnings` (las crea el script) y publica avisos en `shp/mina/forecast`.
  - Opciones comunes (`--models`, `--mqtt-host`, `--mqtt-port`) aceptadas antes o después del modo.
  - Necesita **31 minutos continuos de datos por sensor**; un hueco > 5 min reinicia la cuenta.
    La versión nueva del log muestra `historia continua=X-Y min`.
- Comandos: `python test_ai.py`, `python generate_history.py`, `python train.py` (~1 min,
  `--quick`, `--beta`), `python predictor.py replay --minutes 150`,
  `python predictor.py live --mqtt-host localhost`.

## 4. Estado actual de ejecución (según lo último que mostró el usuario)

- `docker ps`: `minesafe-db` (healthy) y `minesafe-mqtt` arriba.
- `predictor.py live` conectó a modelos, MQTT y BD y leyó 20 sensores, pero daba
  `predicciones=0` por falta de 31 min continuos de historia. Además seguía usando la versión
  anterior del archivo (su log no mostraba `historia continua`). Pendiente que lo actualice y espere.
- Verificado por mí solo con pruebas offline y datos sintéticos; **no** pude probar contra un
  Mosquitto/PostgreSQL reales. El usuario sí ejecutó broker, BD, simulador y el arranque de `live`.

## 5. Lo pendiente (próximos pasos sugeridos)

1. **Buffer y sincronización edge → cloud** (lo pidió y aún no se construyó). Propuesta:
   TimescaleDB local = edge; segundo TimescaleDB (otro contenedor/puerto) = "cloud"; un servicio
   `sync` con tabla *outbox* local o *watermark* por tabla, envío por lotes, reintentos con
   backoff, inserciones idempotentes (`ON CONFLICT`, `alert_id` ya es clave primaria), prioridad
   a alertas sobre telemetría, solo eventos y agregados por el enlace limitado, y prueba de corte
   de red. Carpeta nueva, sin tocar las anteriores.
2. Dashboard de alertas en tiempo real (capa SaaS para supervisores).
3. Contenerizar (Dockerfiles) y manifiestos de Kubernetes con HPA (126 → 260 msg/s).
4. Mejorar el motor: recuperar o cerrar las alertas activas al arrancar; sembrar la tabla `workers`.
5. Redactar el **Capítulo IX** usando como evidencia los tres módulos y sus resultados.
6. Revisar umbrales con la normativa y, con datos reales, reentrenar y validar el modelo.

## 6. Advertencias que deben mantenerse

- Los umbrales de gases son **referenciales**.
- Los resultados de IA vienen de **datos sintéticos**: validan el pipeline, no son resultados de producción.
- Los picos abruptos no son anticipables: las reglas en el edge siguen siendo la protección principal.
- Ritmo cardíaco y ubicación son datos personales: anonimizar o cifrar antes de enviarlos a la nube.

## 7. Mensaje sugerido para empezar con la otra IA

> Estoy construyendo "MineSafe Cloud" para un curso de servicios cloud (documento adjunto de
> traspaso). Ya tengo tres carpetas funcionando: minesafe-sim, minesafe-engine y minesafe-ai.
> Quiero continuar con **[el buffer y sincronización edge → cloud / el dashboard / el Capítulo IX]**
> en una carpeta nueva, sin modificar las anteriores. Uso Arch Linux con fish, Docker y un venv por
> carpeta. Dame los comandos paso a paso, por separado.
