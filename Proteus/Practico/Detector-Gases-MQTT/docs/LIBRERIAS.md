# Librerías utilizadas

## Python 3.12

Instalación: `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`.

| Dependencia directa | Versión verificada | Uso |
|---|---|---|
| aMQTT | 0.12.2 | Broker TCP local, puerto **1883**, plugins de autenticación anónima y trazas |
| paho-mqtt | 2.1.0, API de callbacks VERSION2 | Publicador, suscriptor, sonda y prueba de integración |
| pyserial | 3.5 | Puerto serial 9600/8N1; listado de puertos y lectura parcial |
| python-dotenv | 1.0.1 | Carga opcional de `.env` |
| pytest | 8.3.4 | Verificación del contrato y fronteras de los umbrales |
| psycopg[binary] | >=3.2,<4; opcional, no verificada con servidor | Inserciones parametrizadas en TimescaleDB; `requirements-db.txt` |

Biblioteca estándar: `argparse` (CLI), `asyncio` (broker), `logging`
(registro), `signal`/`sys` (proceso), `os`/`pathlib` (entorno y rutas),
`subprocess` (compiladores/procesos de prueba), `shutil` (copias),
`zipfile` (contenedor Proteus), `re` (XML del generador), `json`
(contrato y evidencias), `math` (números finitos), `time`/`datetime`
(temporización y UTC), `uuid` (identificadores), `threading`/`queue`
(coordinación MQTT y serial), `collections.Counter` (informe).

Las dependencias transitivas de aMQTT las resuelve pip. No se utilizan
SQLAlchemy, ArduinoJson ni Pydantic en el código de esta revisión:
la validación explícita está en `models/telemetry.py`, y la persistencia
opcional utiliza directamente Psycopg.

## Firmware del banco MQTT

Se utilizan las copias incluidas en **esta instalación de Proteus**.
No hace falta instalarlas globalmente en Arduino IDE para reconstruir el banco.

| Librería | Versión / procedencia | Función |
|---|---|---|
| Arduino AVR core | `Tools/ARDUINO/hardware/arduino/avr` | `Print`, GPIO, `Serial`, `millis`, `delay`, `F()` |
| Bridge | **1.6.3**, `Tools/ARDUINO/libraries/Bridge` | `Bridge`, `BridgeClient`, `Console` y transporte del ESP8266 virtual |
| PubSubClient | Copia de `DATA/VSM Studio/drivers/arduino/PubSubClient`; sin versión declarada en su encabezado | MQTT 3.1.1, conexión, suscripción y publicación por streaming |
| LiquidCrystal | **1.0.5** | LCD paralelo 16x2 del monitor |
| Core / CPU de Labcenter | `DATA/VSM Studio/drivers/arduino` | Integración con VSM Studio |
| avr-libc / C estándar | Incluida con AVR-GCC | `memcpy`, `strstr`, `strcpy`, `strcmp`, memoria de programa |

El monitor final usa `LiquidCrystal` y `PubSubClient` directamente.
Los drivers `Mqtt`/`AlphanumericLcd` se usaron en pruebas anteriores;
sus múltiples copias de `String` se retiraron del firmware final.

El firmware **serial** de prueba usa solamente Arduino AVR core.
No incorpora todavía ADS1X15, OneWire/DallasTemperature, MAX6675,
MAX3010x ni LiquidCrystal_I2C: la adquisición física sigue pendiente.

## Herramientas y recursos

- `mksketch`, `make`, AVR-GCC/G++ y `avr-size`: incluidos con Proteus.
- `MQTT Examples.pdsprj`: ejemplo de Labcenter utilizado como base del banco.
  Se conservan su esquema y `transport.js` como recurso adjunto.
  El generador utiliza la copia instalada; requiere una instalación de Proteus.
- com0com: controlador de puertos virtuales. Se comprobó el par **COM3/COM4**.
- PowerShell + Win32 `user32.dll` + `.NET System.Drawing`:
  foco de la ventana, teclas de simulación y capturas en `proteus_window.ps1`.
- TimescaleDB/PostgreSQL: motor opcional previsto por la guía; no se ejecutó
  en esta máquina durante esta revisión.
