# 01. Diagnóstico del proyecto

## 1. Arquitectura que realmente aparece en los archivos

```text
servicios/minesafe-sim
    JSON plano → MQTT shp/mina/{wearable|sensor}/<uuid>
                         ↓
servicios/minesafe-engine
    reglas → shp/mina/alerts
    persistencia → wearable_telemetry / sensor_telemetry / alerts
                                               ↓
servicios/minesafe-ai
    agregación de sensor_telemetry a 1 minuto
    features → clasificador + regresor → shp/mina/forecast

Proteus/Practico/Detector-Gases-MQTT
    Arduino simulado + Bridge/ESP8266 virtual
    JSON anidado → industrial/workers/<uuid>/telemetry
                         ↓
    monitor LCD + suscriptor Python → JSONL / gas_measurements

    Ruta adicional:
    NDJSON serial → Python → industrial/workers/telemetry

Simulacion-Arduino(velxio)
    ESP32 emulado → shp/mina/wearable/<uuid>
    añade gas_lel, gas_co2 y gas_no2
```

Las dos primeras ramas no están conectadas automáticamente. Compartir MQTT o TimescaleDB como tecnologías no significa compartir topics, esquema, base de datos o semántica.

### Inventario resumido

| Carpeta | Función comprobada en archivos |
|---|---|
| `servicios/minesafe-ai` | Generador sintético, entrenamiento, inferencia, tres modelos `.joblib`, CSV y evaluación |
| `servicios/minesafe-engine` | Reglas, ciclo de alertas, buffer RAM y escritura SQL asíncrona |
| `servicios/minesafe-sim` | Simulación de carga; contiene también otra copia de `rules_engine.py`, que conviene identificar al ejecutar |
| `Proteus/Practico/Detector-Gases-MQTT` | Banco de transporte con lecturas sintéticas, validación, puente serial y SQL propio |
| `Proteus/Practico/Construccion de Detectopr de Gases` | Especificación de componentes y montaje; no constituye evidencia de adquisición física |
| `Simulacion-Arduino(velxio)` | Firmware ESP32 y escenarios emulados |
| `minesafe-infra` | Terraform AWS, manifiestos y diseño de conexión IoT Core → Kinesis |
| `minesafe-images` | Empaquetado en contenedores |
| `minesafe` | Interfaz React con simulación y `localStorage` |
| `vistas/MineSafe` | Proyecto Angular y archivos de interfaz/simulación; `src/logic.js` también usa `localStorage` |
| `Minesafe-main/Minesafe-main` | Directorio vacío en esta revisión |

No se identificó un adaptador que una el JSON `industrial/...` con las tablas que consulta el predictor.

## 2. Revisión del documento Word

Archivo: `PROYECTO CLOUD (3).docx`.

- El resumen y los objetivos hablan de **operaciones subterráneas**.
- El propio diagnóstico menciona **tajo abierto** en la zona Mina.
- La ficha oficial de Shougang confirma explotación a tajo abierto [F01](06_fuentes.md#f01-shougang).
- La sección 3.7 plantea LoRaWAN, gateways y Wi-Fi industrial; no especifica una red leaky feeder instalada.
- El capítulo VIII contiene `wearable_telemetry` y `sensor_telemetry`, coherentes con `servicios/minesafe-engine`.
- Los capítulos IX, XV y XVI tienen principalmente títulos/subtítulos pendientes de desarrollo. Los archivos del prototipo deben convertirse en evidencia de esos capítulos.

**Corrección recomendada del alcance:** describir MineSafe para riesgos de la operación real —tajo, planta, mantenimiento y espacios confinados— y presentar leaky feeder como diseño para un tramo subterráneo identificado o como escenario académico expresamente definido.

La ubicación “exacta” de trabajadores tampoco está demostrada: el simulador usa coordenadas referenciales y Velxio coordenadas constantes. Leaky feeder proporciona cobertura; la localización exige un subsistema como BLE, RFID o UWB con precisión y cobertura medidas.

## 3. Hallazgos priorizados

| Prioridad | Hallazgo y evidencia | Consecuencia | Acción |
|---|---|---|---|
| P0 | `models/telemetry.py:16-26` devuelve `SENSOR_FAULT` antes de evaluar gas si falta cualquier medición | Un BPM ausente oculta `DANGER` en el campo global aunque CO sea alto | Separar severidad de gases y estado de adquisición |
| P0 | H₂S, límites inclusivos y O₂ alto difieren entre firmware, motor e IA | El mismo ambiente recibe decisiones distintas | Política de reglas versionada y pruebas de frontera compartidas |
| P0 | `%LEL` en el detector frente a `%vol` de CH₄ en el motor | Una conversión incorrecta cambia radicalmente el peligro reportado | Preservar magnitud, unidad y gas de calibración |
| P1 | `industrial/...` frente a `shp/mina/...`; tablas diferentes | No llega información práctica al predictor existente | Adaptador explícito y almacenamiento normalizado |
| P1 | `device_id="GAS-DETECTOR-001"` frente a `uuid.UUID(device_id)` en el motor | El mensaje del detector sería rechazado incluso cambiando solo el topic | Registro de identificadores y traducción estable |
| P1 | IA consulta únicamente sensores fijos | Publicar un wearable no alimenta el modelo | Definir modelo/consulta de exposición personal aparte |
| P1 | `rules_engine.py` no rechaza valores no finitos antes de clasificar | `NaN` resulta sin alerta y puede contribuir a resolver una alerta activa | Validación finita; dato inválido no significa normal |
| P1 | `regularize()` y `WarningTracker` no garantizan continuidad temporal | Se puede confirmar con muestras separadas por varios minutos | Comprobar timestamps, antigüedad y ventanas realmente continuas |
| P1 | Estado de alertas y buffer del motor en RAM | Reiniciar pierde estado y mensajes pendientes | Estado recuperable y outbox persistente |
| P1 | Captura MQTT nativa sin timestamp ni ID de origen | No permite reconstruir exactamente tiempo de muestreo o deduplicación | Identidad/tiempo en origen o limitación explícita del gateway |
| P2 | Reporte guardado distinto del README raíz | La exposición puede citar resultados que no corresponden a esta copia | Citar `reports/evaluation.json` y asociarlo a versión/dataset |
| P2 | `gas_lel`, `gas_co2`, `gas_no2` de Velxio no están en el INSERT del motor | Se pierden al persistir en las tablas actuales | Extender modelo de datos conservando payload original |

P0: resolver antes de presentar una decisión de peligro coherente. P1: necesario para integrar y evaluar de extremo a extremo. P2: trazabilidad y cobertura funcional.

## 4. Nube y comunicación

En `minesafe-infra/stacks/50-iot/main.tf`:

- La regla de telemetría selecciona `shp/mina/+/+`.
- La de alertas selecciona `shp/mina/alerts`.
- `industrial/workers/...` queda fuera de ambas.
- `shp/mina/forecast`, de tres niveles, tampoco coincide con la regla de telemetría y no tiene una regla Kinesis específica en ese archivo.
- Los permisos de publicación se limitan al prefijo `shp/mina/*`.

Adoptar nuevos topics requiere actualizar conjuntamente productor, suscriptores, bridge, permisos IoT y reglas de enrutamiento. Declarar recursos Terraform no acredita que estén desplegados ni que el flujo extremo a extremo funcione.

## 5. Qué sí puede defenderse ahora

- Existe un pipeline funcional de simulación → reglas → persistencia diseñada → predicción.
- Hay un modelo supervisado implementado y un reporte cuantitativo sobre datos sintéticos.
- El banco práctico demuestra intercambio MQTT y procesamiento de mensajes de nueve mediciones.
- Las pruebas locales de lógica y contrato pasan.

La integración del detector práctico con IA, la adquisición/calibración física, el enlace leaky feeder y la precisión predictiva sobre campo siguen siendo trabajos por demostrar.
