# 04. Formato de comunicación común

## Integración implementada

[MineSafe backend Python](../servicios/minesafe-backend/README.md) recibe los
contratos Proteus, legacy y `1.0.0-draft`, persiste en el TimescaleDB de los
servicios (incluyendo su registro `workers`) y publica el
estado para Angular por SSE o WebSocket. Incluye validación, tiempos separados,
deduplicación, alertas e historial. El banco nativo publica sin reloj; el puente
serial agrega tiempo del gateway, que no se presenta como adquisición del Arduino.
El contrato HTTP activo y el arranque están en el README del backend.
Las secciones siguientes conservan la descripción de los emisores y servicios
originales; el esquema draft ahora tiene un adaptador en ese nuevo backend.

## 1. Capas: qué significa cada tecnología

| Capa | Tecnología encontrada o propuesta |
|---|---|
| Datos | JSON UTF-8 |
| Serial del banco | Un objeto JSON por línea: **NDJSON**, terminado en `\n` |
| Aplicación de mensajería | MQTT, clientes Paho/PubSubClient y brokers aMQTT/Mosquitto |
| Transporte MQTT actual | TCP, puerto 1883 |
| Transporte previsto fuera del banco | MQTT sobre TLS, normalmente 8883 |
| Acceso físico actual | Serial virtual o red del emulador/PC |
| Acceso físico de instalación | Ethernet, Wi-Fi, radio compatible o red de banda ancha sobre leaky feeder |
| Persistencia | PostgreSQL/TimescaleDB; varias tablas y esquemas diferentes |

**Leaky feeder es el medio de distribución RF.** No define el JSON ni implementa MQTT. Si el enlace ofrece IP, MQTT puede atravesarlo; si ofrece solamente serial/telemetría propietaria, un gateway debe decodificarla y publicar MQTT.

## 2. Contratos actuales

### A. Puerto serial práctico

Configuración de la guía: **9600 baud, 8 bits, sin paridad, 1 stop, sin control de flujo**.

```json
{"o2":20.8,"co":4,"h2s":0.3,"lel":1,"co2":1475,"no2":0.1,"gas_temperature":35.5,"ambient_temperature":25.5,"heart_rate":78}
```

El objeto debe terminar en salto de línea. Sus unidades se acuerdan por campo: gases tóxicos en ppm; O₂ en %vol; `lel` en %LEL; temperaturas en °C; pulso en bpm.

`serial_service.py`:

- reconstruye líneas partidas;
- limita la línea a 2.048 bytes;
- rechaza JSON/tipos inválidos;
- agrega UUID del trabajador, ID del dispositivo, hora del gateway y `message_id`;
- publica un fallo después de 10 segundos sin lectura válida;
- utiliza `source: PROTEUS`, incluso en la prueba con emisor Python. Este campo debe configurarse al integrar hardware.

El par original de guía es COM5/COM6. La evidencia guardada usa COM3/COM4. Estos números son configuración local, no parte del formato de red.

### B. MQTT del detector práctico

Formato completo: [contratos/proteus_telemetria_actual.json](contratos/proteus_telemetria_actual.json).

```json
{
  "worker_uuid": "550e8400-e29b-41d4-a716-446655440000",
  "device_id": "GAS-DETECTOR-001",
  "device_type": "MULTIGAS",
  "status": "ACTIVE",
  "source": "PROTEUS",
  "measurements": {
    "co": {"value": 4, "unit": "ppm"}
  },
  "alarm": {"level": "SAFE"}
}
```

El fragmento anterior ilustra la estructura; **el validador actual requiere las nueve mediciones**, incluidas temperaturas y BPM. El ejemplo completo del archivo sí las contiene.

| Campo | Regla actual |
|---|---|
| `worker_uuid` | UUID canónico, obligatorio |
| `device_id` | Texto no vacío, no tiene que ser UUID |
| `device_type` | `MULTIGAS` |
| `status` | `ACTIVE` o `SENSOR_FAULT` |
| `measurements` | Exactamente nueve claves; cada una tiene `value` y `unit` |
| `value` | Número finito o `null`; no acepta booleanos como números |
| `unit` | Literal exacto: `%`, `ppm`, `C` o `BPM` según campo |
| `alarm.level` | `SAFE`, `WARNING`, `DANGER` o `SENSOR_FAULT`; debe coincidir con la función de reglas |
| `timestamp` | Opcional en el contrato Python; Unix UTC en segundos |
| `message_id` | Lo agrega la ruta serial, no el firmware MQTT nativo |

El símbolo `%` es ambiguo fuera del contexto: en `o2` significa %vol y en `lel` significa %LEL. La propuesta común hace explícita la diferencia.

### C. MQTT del simulador y Velxio

Wearable: [contratos/wearable_actual.json](contratos/wearable_actual.json).

```text
time, worker_id, device_id, latitude, longitude, zone, battery,
gas_co, gas_h2s, gas_o2, temperature, heart_rate, status
```

Sensor fijo: [contratos/sensor_actual.json](contratos/sensor_actual.json).

```text
time, sensor_id, zone, gas_co, gas_h2s, gas_ch4, o2_level,
temperature, humidity, pm25, noise
```

Son objetos **planos**, con `time` ISO 8601. El motor convierte los identificadores correspondientes a UUID. Las unidades están implícitas en el contrato.

Velxio añade `gas_lel`, `gas_co2`, `gas_no2` al wearable. El motor actual no los inserta en `wearable_telemetry` ni evalúa esas tres magnitudes. El campo `status` también varía: el simulador usa `ok/alert/low_battery`; Velxio `ok/warning/critical`.

## 3. Topics, QoS y frecuencia actuales

| Productor / tipo | Topic | QoS de publicación | Frecuencia |
|---|---|---:|---|
| Proteus MQTT nativo, telemetría | `industrial/workers/<worker_uuid>/telemetry` | 0 | 2 s simulados + transmisión |
| Proteus MQTT nativo, alerta | `industrial/workers/<worker_uuid>/alerts` | 0 | Cambio de nivel |
| Puente serial Python | `industrial/workers/telemetry` por defecto | 1, espera PUBACK | Cada línea válida |
| Puente serial, alerta | `industrial/workers/<worker_uuid>/alerts` | 1 | Cambio de nivel/reconexión |
| Estado de detector | `industrial/devices/<device_id>/status` | Nativo 0; Python 1 | ONLINE/OFFLINE, retained y Last Will |
| Confirmación de monitor | `industrial/devices/GAS-MONITOR-001/status` | Según firmware del monitor | Nivel mostrado |
| Simulador wearable | `shp/mina/wearable/<device_id>` | 1 por defecto, configurable 0/1 | 10 s / `speed` |
| Simulador sensor fijo | `shp/mina/sensor/<sensor_id>` | 1 por defecto, configurable 0/1 | 15 s / `speed` |
| Velxio wearable | `shp/mina/wearable/<device_id>` | 0 | 10 s o cambio de estado |
| Motor edge | `shp/mina/alerts` | 1 | `opened/escalated/resolved` |
| Predictor | `shp/mina/forecast` | 1 | `early_warning/cleared/rule_crossed` |

Suscribirse con QoS 1 **no eleva** a QoS 1 una publicación de origen QoS 0. PUBACK confirma el intercambio MQTT correspondiente, no que TimescaleDB haya confirmado una transacción.

El banco aMQTT está configurado en `127.0.0.1:1883`. El `.ino` Velxio independiente inspeccionado apunta a `broker.hivemq.com`; las guías y escenarios Docker emplean brokers locales. El destino debe comprobarse en el artefacto que realmente se ejecuta.

### Alertas y predicciones

- [alerta_edge_actual.json](contratos/alerta_edge_actual.json): identificador de alerta, ciclo de vida, valor, umbral, unidad, identidad, zona y latencia.
- [forecast_actual.json](contratos/forecast_actual.json): valor actual, pronóstico, probabilidad de cruce, horizonte, umbral de regla y anticipación cuando corresponde.

Un aviso de IA y una alarma de gas medido son eventos diferentes. El consumidor no debe convertir automáticamente un pronóstico en una medición.

## 4. Mapeo para integrar los contratos

| Detector práctico | Contrato normalizado propuesto | Legacy wearable | Legacy sensor fijo / ML |
|---|---|---|---|
| `worker_uuid` | `worker_id` | `worker_id` | No asignar trabajador a un fijo |
| `device_id` texto | `device_id` estable | UUID mediante registro de dispositivos | `sensor_id` UUID registrado |
| `timestamp` si existe | `time` + procedencia del reloj | `time` ISO UTC | `time` ISO UTC |
| Hora de recepción | `received_at` | No existe | No existe |
| `measurements.co.value` | `measurements.co` | `gas_co` | `gas_co` → `co` |
| `measurements.h2s.value` | `measurements.h2s` | `gas_h2s` | `gas_h2s` → `h2s` |
| `measurements.o2.value` | `measurements.o2`, `%vol` | `gas_o2` | `o2_level` → `o2` |
| `measurements.lel.value` | `measurements.lel`, `%LEL` | `gas_lel` requiere extensión | No mapear a `gas_ch4` automáticamente |
| `measurements.co2/no2` | `measurements.co2/no2` | Extensión de esquema | Modelos nuevos |
| `ambient_temperature` | Mismo significado | `temperature`, solo si es ambiental | `temperature` → `temp` |
| `gas_temperature` | Magnitud independiente | Extensión | No sustituye temperatura ambiental |
| Humedad ausente | Ausente o `null` con calidad | Sin campo | `hum` no puede inventarse |
| Zona ausente | Registro fijo o localización válida | `zone` | `zone` para vecinos |
| `alarm.level` | Gas y avería separados | No traducir ciegamente | Reevaluar con política común |

Para IDs legacy, registrar una asociación persistente entre el identificador textual y un UUID. Generar un UUID aleatorio en cada mensaje rompería las series temporales.

**Conversión de explosividad:** solo para un gas conocido, escala y calibración compatibles:

```text
concentración (%vol) = lectura (%LEL) × LEL_del_gas (%vol) / 100
```

Ejemplo puramente numérico: si una configuración documenta LEL del gas = 5,0 %vol, 10 %LEL equivale a 0,5 %vol en esa escala. No se debe imponer ese valor a todos los detectores ni tratar un combustible genérico como metano.

## 5. Propuesta de contrato común, todavía no implementada

Se entrega [telemetria_v1_propuesta.schema.json](contratos/telemetria_v1_propuesta.schema.json), versión **`1.0.0-draft`**, y ejemplos completos.

Decisiones:

1. JSON UTF-8 con números finitos; ausencia como `null` y calidad explícita.
2. Identidad de mensaje estable ante reintentos.
3. Tiempo de adquisición UTC y tiempo de recepción separados.
4. Procedencia `PROTEUS/VELXIO/SIMULATOR/HARDWARE`.
5. Tipo de equipo `wearable/fixed`; trabajador nullable.
6. Unidad explícita por magnitud: `ppm`, `%vol`, `%LEL`, `Cel`, `bpm`, `%RH`.
7. Calidad individual `valid/missing/invalid/stale`.
8. Alarma con `gas_level` y `sensor_fault` independientes.
9. Identificador de política de umbrales.
10. Campos opcionales para `sequence` y `boot_id`, útiles cuando el emisor los soporta.

Topics propuestos:

```text
minesafe/v1/<site_id>/<device_kind>/<device_id>/telemetry
minesafe/v1/<site_id>/<device_kind>/<device_id>/status
minesafe/v1/<site_id>/alerts
minesafe/v1/<site_id>/forecast
```

`site_id`/`device_id` de topic deben ser segmentos sin `/`, `+` ni `#`. Suscripciones y permisos deben limitarse al emisor autorizado. No incluir el identificador de trabajador en el topic de la propuesta: la asignación puede cambiar.

### Entrega, orden y persistencia

- Telemetría, alertas y forecast: QoS 1 con consumidor idempotente; `retain=false`.
- Estado: retained con Last Will, fecha/edad y periodo de caducidad definido.
- Guardar outbox en disco antes de considerar una transmisión recuperable tras reinicio.
- Reutilizar `message_id`, timestamp y payload al reintentar; no convertir un reenvío en una lectura nueva.
- Las claves `(time,message_id)` de Timescale solo deduplican si ambos valores se conservan. Para unicidad global de `message_id`, usar un registro de deduplicación compatible con el particionado.
- Procesar por tiempo de evento y detectar mensajes tardíos; no resolver una alarma nueva usando una muestra antigua.
- Registrar huecos y última lectura válida; “sin comunicación” no es “gas normal”.
- Separar confirmación de broker, persistencia local y sincronización cloud.

El esquema valida estructura, unidades y algunas relaciones de calidad. La coincidencia topic/identidad, cronología, calibración y coherencia de alarma con una política requieren validación de aplicación adicional.

## 6. Secuencia de integración

```text
Entrada legacy
  → validar contrato original
  → normalizar identidad/unidades/tiempo/calidad
  → conservar payload original
  → reglas comunes + persistencia normalizada
  → vista de sensores fijos por minuto
  → features/modelo
  → eventos de alerta y forecast
```

El adaptador legacy debe documentar pérdidas. El motor existente no puede transportar de vuelta todas las magnitudes del detector sin ampliar SQL. Para el modelo actual, comenzar por sensores fijos con zona y variables válidas; el modelo de exposición personal se valida por separado.

## 7. Contexto para GPR, K-means y operaciones

El [documento 08](08_gpr_kmeans_operaciones_materiales.md) propone posiciones con sistema de referencia/precisión, operaciones, aire y muestras de material vinculadas por tiempo e identificadores.

La versión `1.0.0-draft` no incluye esos campos y rechaza propiedades adicionales. Su incorporación requiere una versión nueva o contratos de contexto separados. Conservar adquisición y recepción, vigencia de asignación dispositivo/trabajador, edad de posición y fecha de disponibilidad de los registros operacionales para evitar asociaciones retrospectivas incorrectas.
