# Revisión contra las especificaciones

Fecha local: 2026-12-05. Trabajo y evidencias en `Detector-Gases-MQTT/`.
Las especificaciones originales están en la carpeta hermana
`Construccion de Detectopr de Gases/`.

## Resultado de ejecución

**Se verificó el banco Proteus → MQTT:1883 → monitor LCD y receptor Python.**

| Comprobación | Evidencia |
|---|---|
| Ambos programas compilan | ELF embebidos; fuentes coinciden con los archivos editables |
| Publicación desde el microcontrolador simulado | `logs/proteus_full_capture.json`: 39 telemetrías |
| Contrato completo y unidades | `models/telemetry.py`; captura validada sin errores |
| SAFE, WARNING y DANGER | Capturas y `logs/proteus_verified_report.json` |
| Monitor recibe y procesa las alertas | Confirmaciones SAFE/WARNING/DANGER en `industrial/devices/GAS-MONITOR-001/status` |
| LCD presenta nivel y UUID | `logs/proteus_monitor_memory_fix.png` |
| Python recibe telemetría de Proteus | `logs/native_subscriber.jsonl` |
| com0com disponible | COM3 → COM4 comprobado a 9600/8N1 |
| Puente serial Python → MQTT QoS 1 | `logs/serial_validation.json`, emisor de prueba Python |
| Umbrales y mensajes defectuosos | 28 pruebas de `tests/test_telemetry.py` |

La captura final con monitor contiene **27 mensajes**: 16 telemetrías
(8 SAFE, 6 WARNING, 2 DANGER), 5 alertas, 5 confirmaciones del monitor
y 1 estado ONLINE. El informe exige los tres niveles y no encontró errores.

## Correcciones realizadas

1. **Baudrate del Bridge explícito.** `Bridge.h` tiene un valor por defecto
   de 250000. El Makefile generado por VSM pasaba `BRIDGE_BAUDRATE=115200`
   a las librerías mediante APP, pero no lo mostraba en los flags CC del
   sketch. Ambos programas llaman ahora a `Bridge.begin(115200)`.
2. **Captura suficientemente larga.** Las sondas de 15–20 segundos terminaban
   antes de la compilación/arranque; los registros posteriores demostraron
   que el publicador mínimo sí conectaba. Aquella ausencia inicial de mensajes
   no probaba un fallo del modelo ESP8266.
3. **JSON objeto.** El publicador mínimo con `Mqtt.publish(...).arg(...)`
   generaba un string JSON escapado. El detector final emite un objeto JSON
   mediante `PubSubClient` por streaming.
4. **Streaming por bloques de 64 bytes.** Evita almacenar dos veces el
   mensaje y reduce transacciones del Bridge. El buffer MQTT del detector
   es de 192 bytes para CONNECT/cabeceras/topics, no para el payload completo.
5. **Monitor sin copias dinámicas de String.** El monitor anterior llegaba a
   mostrar `ALERTA` y mensajes vacíos en el log. Se sustituyó por buffers
   acotados, `LiquidCrystal` y callback directo; la prueba final confirmó
   los tres estados y el LCD.
6. **Recepción de alertas con buffer de 384 bytes**, contando topic y payload.
7. **Recurso `transport.js` adjunto** conservado en el proyecto generado.
   No se atribuye a su ausencia la causa del bloqueo anterior: la prueba mínima
   también había conectado antes de añadirlo.
8. **Broker local con trazas activas.** El plugin `EventLogger` ahora está
   registrado en aMQTT y el listener por defecto es `127.0.0.1:1883`.

## Correspondencia con las carpetas

| Regla / archivo | Situación actual |
|---|---|
| `Formato de Mensaje.md`: UUID, device_id, MULTIGAS, ACTIVE, nueve mediciones, alarm.level | Implementado. Se añade `source: PROTEUS` para identificar la simulación, según la guía local |
| `Componentes.md`: O₂ 19.5–23.5; peligro <18 | Implementado, con pruebas de frontera |
| CO >25 / ≥50; H₂S >5 / ≥10; LEL >10 / ≥20; CO₂ >5000 / ≥30000 | Implementado |
| NO₂, temperatura y BPM | Se transmiten; sus umbrales siguen pendientes de definición en las fuentes |
| `Programa.md`: topics generales o por trabajador, status | Banco nativo: topic por trabajador; servicio serial: topic general; status retenido y Last Will |
| `Programa.md`: cada dos segundos | Dos segundos de reloj simulado más el tiempo de transmisión; el tiempo real depende de la velocidad de Proteus |
| `Flujo de Conexion.md`: Python y aMQTT en 1883 | Broker y servicios implementados y probados |
| COM5/COM6 a 9600/8N1 | Valores de la guía conservados por defecto. Par instalado y probado: COM3/COM4 |
| Uno → COMPIM → Python | Servicio y firmware serial de prueba disponibles; COMPIM todavía no está incorporado al `.pdsprj` verificado |
| TimescaleDB | Esquema y conexión preparados; ejecución pendiente de un servidor |
| `Tabla de conexiones.md`: sensores, 2 ADS1115, LCD 20x4 I²C, LEDs y buzzer | Pendiente de montaje del esquema detector; el sample actual sólo prueba transporte y monitor LCD 16x2 |
| `Programa.md`: Uno + ESP32 físico | Es otra modalidad. El banco usa el ESP8266 virtual del sample; no se presenta como firmware ESP32 |

El objetivo local toma como referencia `Flujo de Conexion.md`, que se
denomina **arquitectura local definitiva**. La validación MQTT nativa es
una etapa de diagnóstico; no acredita todavía el montaje físico completo.

## Montaje requerido para la ruta serial de la guía

En una copia de trabajo del esquema detector:

1. Uno a 16 MHz con `build/proteus/serial/SERIAL_UNO/Debug/Debug.elf`
   para probar primero la comunicación.
2. Añadir **COMPIM**; conectar **TX/D1 del Uno → RXD de COMPIM**.
   Para retorno, **TXD de COMPIM → RX/D0 del Uno**.
3. Configurar puerto físico COM5 y ambos baudrates a 9600, 8 bits,
   sin paridad, un stop, sin control de flujo. Python abre COM6.
   Con el par existente usar COM3 en COMPIM y COM4 en Python.
4. Iniciar broker y receptor; ejecutar el puente serial y la simulación.
   El puerto COM de COMPIM y el del servicio Python deben ser diferentes.
5. Confirmar un ciclo SAFE → WARNING → DANGER en el receptor.
   El firmware serial suministrado produce valores sintéticos para esta fase.
6. Incorporar adquisición y periféricos siguiendo la tabla siguiente;
   reemplazar las muestras sintéticas por lecturas validadas.

| Periférico requerido | Conexión de la especificación |
|---|---|
| ADS1115 #1, dirección 0x48 | SDA A4, SCL A5; A0 O₂, A1 CO, A2 H₂S, A3 LEL |
| ADS1115 #2, dirección 0x49 | SDA A4, SCL A5; A0 NO₂ |
| LCD 20x4 I²C | A4/A5, dirección verificada 0x27 o 0x3F |
| MAX30102 | A4/A5; calidad de señal y validez de BPM por incorporar |
| MAX6675 | CS D4, SO D12, SCK D13 |
| DS18B20 | D7, pull-up de 4.7 kΩ |
| Verde / amarillo / rojo | D8 / D9 / D10, resistencias de 220 Ω |
| Buzzer activo vía NPN | D11, resistencia de base de 1 kΩ |
| CO₂ UART según tabla física | TX sensor → D2; RX sensor ← D3 |
| Comunicación Uno → ESP32, sólo modalidad física | TX D5 → GPIO16; RX D6 ← GPIO17 |

**Inconsistencia que falta resolver antes del montaje de CO₂:**
`Tabla de conexiones.md` indica UART D2/D3, mientras que `Programa.md`
selecciona un transmisor analógico 0–50000 ppm y propone ADS1115 #2 A1.
El banco de mensajes no elige un sensor ni valida una de esas conexiones.

## Límites concretos de esta verificación

- Las lecturas del `.pdsprj` son sintéticas; no provienen de componentes MQ,
  ADS1115, MAX6675, DS18B20 ni MAX30102.
- El sample utiliza LCD paralelo **16x2**, no el **20x4 I²C** requerido.
- La publicación nativa con PubSubClient es **QoS 0**. La ruta Python
  usa **QoS 1** y espera PUBACK.
- El suscriptor JSONL sirve como registro de prueba, no como sustitución
  de TimescaleDB. Su callback MQTT encola mensajes; la confirmación de MQTT
  no equivale a confirmación de una transacción de base de datos.
- La clave `(time, message_id)` evita duplicar reenvíos del mismo mensaje
  serial en SQL. El banco nativo no lleva message_id/timestamp de origen;
  la recepción le asigna hora y un identificador nuevos.
- No se ha verificado persistencia de sesiones a través de un reinicio del
  broker ni persistencia SQL. No hay Docker ni TimescaleDB configurado.
- Metadatos observados de `PDS.EXE`: **8.13.31525**, ProductVersion **8.13**.
  El título de la ventana indica Proteus 8 Professional.
