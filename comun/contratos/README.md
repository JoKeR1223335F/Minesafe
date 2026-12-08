# Contratos de comunicación

Los ejemplos son **ilustrativos y reconstruidos a partir del código**, con identificadores y fechas de ejemplo; no son nuevas capturas de mediciones.

## Formatos actualmente utilizados

| Archivo | Productor / uso |
|---|---|
| [serial_actual.json](serial_actual.json) | Entrada NDJSON a Python: transmitir una línea compacta terminada en `\n` |
| [proteus_telemetria_actual.json](proteus_telemetria_actual.json) | Payload completo del banco MQTT nativo; sin timestamp/message_id de origen |
| [wearable_actual.json](wearable_actual.json) | Simulador `shp/mina/wearable/<device_id>` |
| [sensor_actual.json](sensor_actual.json) | Simulador `shp/mina/sensor/<sensor_id>` |
| [alerta_edge_actual.json](alerta_edge_actual.json) | Evento del motor `shp/mina/alerts` |
| [forecast_actual.json](forecast_actual.json) | Evento de IA `shp/mina/forecast` |

El mensaje nativo de Proteus lleva nueve mediciones y sus unidades exactas. La ruta serial agrega `timestamp` Unix y `message_id` UUID al objeto transformado, como se explica en [04_comunicacion.md](../04_comunicacion.md).

## Propuesta común

| Archivo | Uso |
|---|---|
| [telemetria_v1_propuesta.schema.json](telemetria_v1_propuesta.schema.json) | JSON Schema 2020-12, versión de contrato `1.0.0-draft` |
| [telemetria_v1_propuesta.json](telemetria_v1_propuesta.json) | Normalización conceptual de la muestra Proteus, sin inventar tiempo de adquisición |
| [telemetria_v1_fallo_propuesta.json](telemetria_v1_fallo_propuesta.json) | CO alto y H₂S ausente simultáneamente: alarma crítica y fallo de sensor |

**La propuesta todavía no está implementada en los servicios.**

En el primer ejemplo `gas_level=unknown` y `rule_set_id=politica-pendiente`: se evita afirmar cobertura completa de seis gases mientras falta resolver NO₂ y las diferencias de política. El segundo usa un perfil demostrativo que reconoce CO ≥50 ppm como crítico; no define una política de producción.

### Reglas del esquema

- Las lecturas `valid` requieren número; `missing` o `invalid` requieren `null`.
- `stale` conserva opcionalmente el último número, pero no cuenta como lectura fresca.
- Campos de tiempo en UTC terminado en `Z`, o adquisición `null` cuando no existe.
- `time_quality=gateway_received` exige `time=null`: la hora conocida es `received_at`.
- Equipo fijo: `worker_id=null`.
- Los campos de mediciones son opcionales porque un sensor fijo y un wearable pueden medir variables distintas. Debe existir al menos una medición.
- El inventario de canales configurados, rango específico del instrumento, calidad global y evaluación de umbrales pertenecen a la validación de aplicación.
- Usar un validador que compruebe también los formatos `uuid` y `date-time`, además de la estructura.

Un contrato de datos no transforma por sí mismo protocolos de equipos comerciales. Para Modbus/API/serial deben implementarse lectores y mapeos comprobados.
