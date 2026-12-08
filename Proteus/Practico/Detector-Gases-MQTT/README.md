# MineSafe — revisión de ejecución Proteus/MQTT

**El banco de comunicaciones funciona en `127.0.0.1:1883`:**
Proteus publica nueve mediciones simuladas, cambia entre SAFE/WARNING/DANGER
y el segundo Arduino muestra las alertas en su LCD.

Proyecto: **[`proteus/Detector_Gases_MQTT.pdsprj`](proteus/Detector_Gases_MQTT.pdsprj)**.

La comparación con las reglas de las carpetas está en
**[docs/REVISION.md](docs/REVISION.md)**. El esquema actual corresponde al
banco MQTT basado en el ejemplo de Labcenter. La adquisición con sensores,
LCD 20x4 I²C y COMPIM de la arquitectura local aún requiere montaje.

## Ejecutar el banco verificado

Abrir PowerShell en esta carpeta. Si falta el entorno:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

1. Iniciar el broker, si no hay uno escuchando en 1883:

```powershell
.\.venv\Scripts\python.exe -m broker.mqtt_broker
```

2. En otra consola, iniciar el receptor:

```powershell
.\.venv\Scripts\python.exe main.py subscribe
```

3. Abrir `proteus/Detector_Gases_MQTT.pdsprj` y pulsar **Run/F12**.
   Esperar la compilación y la conexión. El tiempo de simulación puede avanzar
   más despacio que el reloj del PC; la primera conexión puede tardar cerca
   de un minuto al recompilar.

4. En **Source Code**, observar el panel
   **Arduino Alphanumeric LCD**: `SEGURO`, `PRECAUCION` o `PELIGRO`,
   con los primeros 16 caracteres del UUID. Ese panel es la visualización
   interactiva del LCD del ejemplo.

Detener con **Shift+F12** o el botón cuadrado. Para cerrar los procesos Python,
usar **Ctrl+C**. Al cerrar Proteus, responder a cualquier diálogo pendiente
antes de volver a generar o abrir el mismo proyecto.

### Captura y validación reproducibles

En una tercera consola, antes de iniciar la simulación:

```powershell
.\.venv\Scripts\python.exe tools\mqtt_probe.py --topic industrial/# --duration 240 --output logs\capture.json
.\.venv\Scripts\python.exe tools\validate_capture.py logs\capture.json --require-monitor --report logs\validation.json
```

La validación exige JSON válido, UUID, nueve mediciones, unidades correctas,
alarmas coherentes con los umbrales, estado ONLINE y los tres niveles
confirmados por el monitor. Devuelve código distinto de cero si falla.

La sonda imprime sólo los primeros 500 caracteres por mensaje; el archivo
JSON conserva el payload completo.

## Evidencias de esta revisión

- `logs/proteus_full_capture.json`: 53 mensajes; 39 telemetrías válidas.
- `logs/proteus_verified_capture.json`: prueba final tras corregir el monitor.
- `logs/proteus_verified_report.json`: **27 mensajes**, 16 telemetrías válidas
  y confirmaciones del monitor para SAFE/WARNING/DANGER; **0 errores**.
- `logs/proteus_monitor_memory_fix.png`: LCD mostrando `SEGURO` y UUID.
- `logs/native_subscriber.jsonl`: recepción real del servicio Python.
- `logs/serial_validation.json`: prueba com0com → Python → MQTT, con un
  emisor Python explícito, datos partidos y una línea inválida.

## Puente serial de la guía

La guía define COM5/COM6 a 9600/8N1. En este equipo existe un par funcional
**COM3/COM4**. Para un circuito con COMPIM en COM3, usar:

```powershell
.\.venv\Scripts\python.exe main.py serial --port COM4
```

Con COM5/COM6, usar `--port COM6`. Los valores por defecto de configuración
se encuentran en `.env.example`; se puede copiar a `.env`.

Entrada serial: una línea JSON terminada en `\n`, por ejemplo:

```json
{"o2":20.8,"co":4,"h2s":0.3,"lel":1,"co2":1475,"no2":0.1,"gas_temperature":35.5,"ambient_temperature":25.5,"heart_rate":78}
```

Python agrega UUID, device_id, unidades, timestamp UTC y message_id;
calcula alarmas y publica con **QoS 1**, verificando PUBACK. Una medición
ausente genera SENSOR_FAULT. Tras 10 segundos sin una lectura válida,
el servicio publica SENSOR_FAULT.

Prueba independiente del puente, con COM3/COM4 libres:

```powershell
.\.venv\Scripts\python.exe tools\check_serial_bridge.py --tx COM3 --rx COM4
```

Esta prueba usa un emisor Python. El proyecto MQTT verificado usa el
ESP8266 virtual y no necesita ejecutar `main.py serial`.

## TimescaleDB

El SQL está en `database/schema.sql`, incluyendo las nueve mediciones,
la alarma, el JSON original y una clave `(time, message_id)`.
Para habilitar persistencia en un servidor TimescaleDB ya instalado:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-db.txt
```

Ejecutar el SQL en `detector_multigas`, configurar `DATABASE_URL` en `.env`
y arrancar:

```powershell
.\.venv\Scripts\python.exe main.py subscribe --database
```

La persistencia SQL no se verificó en esta máquina: no están disponibles
Docker ni un servidor TimescaleDB configurado. El registro JSONL permite
inspeccionar las capturas durante esta etapa.

## Reconstruir y probar

Cerrar el proyecto en Proteus antes de regenerarlo:

```powershell
.\.venv\Scripts\python.exe tools\make_proteus_project.py
.\.venv\Scripts\python.exe -m pytest -q
```

Los dos ELF quedan embebidos en `.pdsprj`. Los fuentes editables están en
`firmware/proteus_mqtt/`. El generador conserva el recurso `transport.js`.

Firmware adicional para montar Uno + COMPIM con datos de prueba:

```powershell
.\.venv\Scripts\python.exe tools\build_proteus_firmware.py --sketch firmware\proteus_serial\detector_serial.ino --output build\proteus\serial --name SERIAL_UNO
```

Ese ELF emite JSON serial a 9600, **no protocolo Bridge**, por lo que se usa
en el esquema con COMPIM descrito en la revisión, no en el banco ESP8266.

Bibliotecas y herramientas: **[docs/LIBRERIAS.md](docs/LIBRERIAS.md)**.
