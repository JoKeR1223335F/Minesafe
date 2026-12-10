# GUÍA DE IMPLEMENTACIÓN: DETECTOR MULTIGÁS CON PYTHON + MQTT + TIMESCALEDB

Vamos a estructurar el proyecto siguiendo el formato de tu primera guía, pero con la arquitectura corregida para que todos los servicios de aplicación estén desarrollados en Python, manteniendo MQTT y utilizando TimescaleDB para almacenar las mediciones.

El sistema funcionará localmente en tu computadora, sin Internet durante su ejecución, sin ESP32 físico y sin hardware adicional.

# 1. Arquitectura local definitiva

La computadora ejecutará Proteus, Python, el broker MQTT y TimescaleDB.

PROTEUS 8

Arduino Uno R3 + sensores simulados

Puerto serial virtual COM5 ↔ COM6

SERVICIO 1 — PYTHON

PySerial · Lectura JSON · UUID · Timestamp

Publicación MQTT

BROKER MQTT — aMQTT

127.0.0.1:1883 · Python

Suscripción MQTT

SERVICIO 2 — PYTHON

Recepción · Validación · Procesamiento

Psycopg / SQLAlchemy

TIMESCALEDB

PostgreSQL · Almacenamiento histórico

Flujo de funcionamiento:

1. Proteus simula los sensores del detector multigás.
    
2. Arduino envía las mediciones por el puerto serial COM5.
    
3. Python recibe los datos mediante COM6.
    
4. Python valida el JSON y agrega el UUID del trabajador.
    
5. Python publica los datos en MQTT.
    
6. El broker aMQTT distribuye los mensajes.
    
7. El segundo servicio Python recibe las mediciones.
    
8. Python almacena los registros en TimescaleDB.
    

# 2. Programas que debes instalar en Windows

|Programa|Función|
|---|---|
|Proteus 8|Simulación del detector multigás|
|com0com|Crear puertos seriales virtuales|
|Python 3|Ejecutar todos los servicios|
|Docker Desktop|Ejecutar TimescaleDB localmente|
|TimescaleDB|Almacenar mediciones históricas|
|Visual Studio Code|Desarrollar y ejecutar Python|

Importante: No necesitaremos instalar Node.js, Mosquitto ni Node-RED.

Descargas oficiales:

- [Python](https://www.python.org/downloads/?utm_source=chatgpt.com) 
    
- [com0com](https://sourceforge.net/projects/com0com/?utm_source=chatgpt.com) 
    
- [Docker Desktop](https://www.docker.com/products/docker-desktop/?utm_source=chatgpt.com) 
    
- [Documentación de TimescaleDB](https://docs.timescale.com/?utm_source=chatgpt.com) 
    
- [Visual Studio Code](https://code.visualstudio.com/?utm_source=chatgpt.com) 
    
- [SQLite (no será necesario para esta arquitectura)](https://www.sqlite.org/?utm_source=chatgpt.com) 
    

# 3. Crear los puertos seriales virtuales

Instala com0com y crea un par de puertos virtuales.

|Aplicación|Puerto|
|---|---|
|Proteus COMPIM|COM5|
|Servicio Python|COM6|

La comunicación será:

Proteus

COM5

Comunicación serial virtual

Python

COM6

En COMPIM configura:

- Baud rate: 9600.
    
- Data bits: 8.
    
- Parity: None.
    
- Stop bits: 1.
    

Ambos extremos deben tener la misma configuración.

# 4. Instalar y configurar TimescaleDB local

Utilizaremos Docker Desktop para ejecutar TimescaleDB sin necesidad de instalar un servidor PostgreSQL nativo en Windows.

Abre PowerShell y crea el contenedor:

powershell

```
docker run -d `
  --name timescaledb `
  -p 127.0.0.1:5432:5432 `
  -e POSTGRES_PASSWORD=DetectorLocal2026 `
  -e POSTGRES_USER=postgres `
  -e POSTGRES_DB=detector_multigas `
  -v timescale_data:/var/lib/postgresql/data `
  timescale/timescaledb:latest-pg17
```

Comprueba que esté funcionando:

powershell

```
docker ps
```

El servidor estará disponible localmente en:

text

```
Host: 127.0.0.1
Port: 5432
Database: detector_multigas
User: postgres
Password: DetectorLocal2026
```

Importante La contraseña anterior es de ejemplo. Cámbiala por una contraseña propia antes de utilizar el sistema fuera de pruebas.

Comprueba la extensión:

powershell

```
docker exec -it timescaledb psql -U postgres -d detector_multigas
```

Dentro de PostgreSQL ejecuta:

sql

```
CREATE EXTENSION IF NOT EXISTS timescaledb;
```

Si se ejecuta correctamente, TimescaleDB estará preparado.

# 5. Crear la base de datos del detector multigás

Vamos a crear una tabla que almacene las mediciones de los sensores.

Ejecuta este SQL:

sql

```
CREATE TABLE gas_measurements (
    time TIMESTAMPTZ NOT NULL,

    worker_uuid UUID NOT NULL,

    device_id TEXT NOT NULL,

    source TEXT NOT NULL,

    o2 DOUBLE PRECISION,
    co DOUBLE PRECISION,
    h2s DOUBLE PRECISION,
    lel DOUBLE PRECISION,
    co2 DOUBLE PRECISION,
    no2 DOUBLE PRECISION
);
```

Convertimos la tabla en una hypertable:

sql

```
SELECT create_hypertable(
    'gas_measurements',
    by_range('time'),
    if_not_exists => TRUE
);
```

La estructura permitirá almacenar:

|Variable|Descripción|
|---|---|
|time|Fecha y hora de medición|
|worker_uuid|Identificador del trabajador|
|device_id|Identificador del detector|
|source|Origen de los datos|
|o2|Oxígeno|
|co|Monóxido de carbono|
|h2s|Sulfuro de hidrógeno|
|lel|Límite inferior de explosividad (%)|
|co2|Dióxido de carbono|
|no2|Dióxido de nitrógeno|

Así podremos consultar las mediciones por trabajador, dispositivo y período de tiempo.

# 6. Crear el proyecto Python

Crea una carpeta:

text

```
DETECTOR_MULTIGAS/
```

Dentro crea esta estructura:

text

```
DETECTOR_MULTIGAS/
│
├── main.py
│
├── config/
│   ├── __init__.py
│   └── settings.py
│
├── services/
│   ├── __init__.py
│   ├── serial_service.py
│   ├── mqtt_broker.py
│   ├── mqtt_publisher.py
│   ├── mqtt_subscriber.py
│   └── telemetry_service.py
│
├── database/
│   ├── __init__.py
│   ├── connection.py
│   ├── models.py
│   └── schema.sql
│
├── models/
│   ├── __init__.py
│   └── telemetry.py
│
├── logs/
│
├── .env
├── requirements.txt
└── README.md
```

Cada archivo tendrá una responsabilidad:

|Archivo|Función|
|---|---|
|main.py|Iniciar los servicios|
|settings.py|Configuración general|
|serial_service.py|Leer los datos de Proteus|
|mqtt_broker.py|Iniciar el broker aMQTT|
|mqtt_publisher.py|Publicar mediciones|
|mqtt_subscriber.py|Recibir mediciones|
|telemetry_service.py|Procesar y validar información|
|connection.py|Conectar con TimescaleDB|
|models.py|Modelos de almacenamiento|
|telemetry.py|Estructura de las mediciones|

# 7. Instalar las dependencias de Python

Abre PowerShell dentro de la carpeta del proyecto.

Crea el entorno virtual:

powershell

```
python -m venv venv
```

Actívalo:

powershell

```
.\venv\Scripts\activate
```

Instala las dependencias:

powershell

```
pip install pyserial paho-mqtt amqtt psycopg[binary] sqlalchemy python-dotenv pydantic
```

Guarda las dependencias:

powershell

```
pip freeze > requirements.txt
```

Nota: aMQTT y Paho MQTT tienen funciones diferentes: aMQTT será el broker y Paho será el cliente publicador/suscriptor. Debemos verificar sus versiones compatibles antes de fijarlas en el proyecto.

# 8. Crear la configuración general

En `.env`:

env

```
WORKER_UUID=550e8400-e29b-41d4-a716-446655440000

DEVICE_ID=GAS-DETECTOR-001

SERIAL_PORT=COM6
BAUDRATE=9600

MQTT_HOST=127.0.0.1
MQTT_PORT=1883

MQTT_TOPIC=industrial/workers/telemetry

DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=detector_multigas
DB_USER=postgres
DB_PASSWORD=CAMBIAR_PASSWORD
```

En `config/settings.py`:

python

```
import os
from dotenv import load_dotenv

load_dotenv()

WORKER_UUID = os.getenv("WORKER_UUID")
DEVICE_ID = os.getenv("DEVICE_ID")

SERIAL_PORT = os.getenv("SERIAL_PORT", "COM6")
BAUDRATE = int(os.getenv("BAUDRATE", "9600"))

MQTT_HOST = os.getenv("MQTT_HOST", "127.0.0.1")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))

MQTT_TOPIC = os.getenv(
    "MQTT_TOPIC",
    "industrial/workers/telemetry"
)

DATABASE_URL = (
    f"postgresql+psycopg://"
    f"{os.getenv('DB_USER')}:"
    f"{os.getenv('DB_PASSWORD')}@"
    f"{os.getenv('DB_HOST')}:"
    f"{os.getenv('DB_PORT')}/"
    f"{os.getenv('DB_NAME')}"
)
```

# 9. Crear el puente Proteus → Python → MQTT

El primer servicio Python leerá las mediciones que Arduino envíe por el puerto serial.

El formato esperado desde Arduino será:

json

```
{"o2":20.8,"co":4,"h2s":0.3,"lel":1,"co2":1475,"no2":0.1}
```

El archivo `services/serial_service.py`:

python

```
import serial
import json
import time

from config.settings import (
    SERIAL_PORT,
    BAUDRATE,
    WORKER_UUID,
    DEVICE_ID
)

from services.mqtt_publisher import publish_data


def start_serial_service():

    ser = serial.Serial(
        SERIAL_PORT,
        BAUDRATE,
        timeout=1
    )

    print("SERVICIO SERIAL ACTIVO")

    try:

        while True:

            line = ser.readline().decode(
                "utf-8",
                errors="ignore"
            ).strip()

            if not line:
                continue

            try:

                sensor_data = json.loads(line)

                payload = {
                    "worker_uuid": WORKER_UUID,
                    "device_id": DEVICE_ID,
                    "source": "PROTEUS",
                    "timestamp": int(time.time()),
                    "measurements": sensor_data
                }

                publish_data(payload)

                print("DATOS ENVIADOS:", payload)

            except json.JSONDecodeError:

                print("JSON INVALIDO:", line)

    except KeyboardInterrupt:

        print("FINALIZANDO SERIAL")

    finally:

        ser.close()
```

# 10. Crear el servicio publicador MQTT

Archivo `services/mqtt_publisher.py`:

python

```
import json
import paho.mqtt.client as mqtt

from config.settings import (
    MQTT_HOST,
    MQTT_PORT,
    MQTT_TOPIC
)

client = mqtt.Client(
    mqtt.CallbackAPIVersion.VERSION2,
    client_id="DETECTOR-PUBLISHER"
)

def connect_mqtt():

    client.connect(
        MQTT_HOST,
        MQTT_PORT,
        60
    )

    client.loop_start()

    print("PUBLICADOR MQTT CONECTADO")


def publish_data(data):

    message = json.dumps(data)

    result = client.publish(
        MQTT_TOPIC,
        message,
        qos=1
    )

    result.wait_for_publish()
```

# 11. Crear el broker MQTT en Python

Archivo `services/mqtt_broker.py`:

Utilizaremos aMQTT como broker local, en lugar de instalar Mosquitto.

La configuración del broker debe utilizar un listener TCP en `127.0.0.1:1883`, con autenticación y permisos definidos según el entorno. La API de arranque depende de la versión de aMQTT instalada; por eso no conviene mezclar ejemplos de versiones distintas.

La responsabilidad de este servicio será:

- Iniciar el broker.
    
- Escuchar conexiones MQTT locales.
    
- Administrar publicaciones y suscripciones.
    
- Mantener el tráfico dentro de la computadora.
    

# 12. Crear el receptor MQTT y almacenamiento en TimescaleDB

Archivo `services/mqtt_subscriber.py`:

Este servicio recibirá los mensajes y los enviará al procesador de mediciones.

python

```
import json
import paho.mqtt.client as mqtt

from config.settings import (
    MQTT_HOST,
    MQTT_PORT,
    MQTT_TOPIC
)

from services.telemetry_service import process_telemetry


def on_connect(client, userdata, flags, reason_code, properties):

    if reason_code == 0:

        print("RECEPTOR MQTT CONECTADO")

        client.subscribe(
            MQTT_TOPIC,
            qos=1
        )


def on_message(client, userdata, message):

    try:

        data = json.loads(
            message.payload.decode("utf-8")
        )

        process_telemetry(data)

    except Exception as error:

        print("ERROR PROCESANDO MENSAJE:", error)


def start_subscriber():

    client = mqtt.Client(
        mqtt.CallbackAPIVersion.VERSION2,
        client_id="DETECTOR-RECEIVER"
    )

    client.on_connect = on_connect
    client.on_message = on_message

    client.connect(
        MQTT_HOST,
        MQTT_PORT,
        60
    )

    client.loop_forever()
```

# 13. Procesar y guardar las mediciones

Archivo `services/telemetry_service.py`:

python

```
from datetime import datetime, timezone
from database.connection import get_connection


def process_telemetry(data):

    measurements = data["measurements"]

    timestamp = datetime.fromtimestamp(
        data["timestamp"],
        tz=timezone.utc
    )

    with get_connection() as conn:

        with conn.cursor() as cursor:

            cursor.execute("""
                INSERT INTO gas_measurements (
                    time,
                    worker_uuid,
                    device_id,
                    source,
                    o2,
                    co,
                    h2s,
                    lel,
                    co2,
                    no2
                )
                VALUES (
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, %s, %s
                )
            """, (
                timestamp,
                data["worker_uuid"],
                data["device_id"],
                data["source"],
                measurements.get("o2"),
                measurements.get("co"),
                measurements.get("h2s"),
                measurements.get("lel"),
                measurements.get("co2"),
                measurements.get("no2")
            ))

    print("MEDICION GUARDADA EN TIMESCALEDB")
```

En `database/connection.py`:

python

```
import psycopg
from config.settings import DATABASE_URL

def get_connection():

    return psycopg.connect(
        DATABASE_URL.replace(
            "postgresql+psycopg://",
            "postgresql://"
        )
    )
```

Este ejemplo es la base del almacenamiento; antes de usarlo de forma continua debemos agregar validación estricta de campos, manejo de reconexiones y confirmación de persistencia.

# 14. Orden correcto para ejecutar todo

La ejecución debe seguir este orden:

|Orden|Componente|Acción|
|---|---|---|
|1|Docker Desktop|Iniciar Docker|
|2|TimescaleDB|Verificar contenedor activo|
|3|aMQTT|Iniciar broker Python|
|4|Python Subscriber|Iniciar receptor|
|5|Python Publisher|Conectar publicador|
|6|Proteus|Ejecutar simulación|
|7|Python Serial|Leer mediciones|

La idea es que el receptor esté suscrito antes de comenzar a transmitir.

# 15. Resultado esperado

Cuando todo esté funcionando, el servicio receptor debería mostrar algo similar:

text

```
=====================================
       DETECTOR MULTIGAS LOCAL
=====================================

Trabajador:
550e8400-e29b-41d4-a716-446655440000

Dispositivo:
GAS-DETECTOR-001

Origen:
PROTEUS

MEDICIONES:

O2: 20.8 %
CO: 4 ppm
H2S: 0.3 ppm
LEL: 1 %
CO2: 1475 ppm
NO2: 0.1 ppm

ESTADO:
DATOS RECIBIDOS

BASE DE DATOS:
REGISTRO ALMACENADO

=====================================
```

Son valores simulados, no mediciones reales.

Podrás consultar los registros desde PostgreSQL:

sql

```
SELECT *
FROM gas_measurements
ORDER BY time DESC
LIMIT 20;
```

# 16. Consideraciones para que el sistema sea confiable

Hay algunas mejoras que debemos implementar antes de considerar terminado el sistema:

- Validar UUID, dispositivo y estructura JSON.
    
- Evitar insertar dos veces un mismo mensaje cuando se produzcan reintentos MQTT.
    
- Implementar reconexión automática del puerto serial y del broker.
    
- Utilizar timestamps UTC y conservar la precisión temporal.
    
- Añadir autenticación MQTT.
    
- Configurar almacenamiento persistente de TimescaleDB.
    
- Implementar reglas de alertas por gas y registrar los eventos por separado.
    
- Diferenciar claramente los datos simulados de las mediciones de hardware real.
    

Importante: MQTT QoS 1 permite entrega al menos una vez, por lo que necesitamos una estrategia de deduplicación para evitar registros repetidos.

# 17. Meta final del proyecto

## DETECTOR MULTIGAS — SISTEMA LOCAL

Arquitectura definida

|Elemento|Tecnología|
|---|---|
|Simulación|Proteus 8|
|Microcontrolador simulado|Arduino Uno R3|
|Comunicación serial|COM5 / COM6|
|Servicios backend|Python|
|Broker|aMQTT|
|Protocolo|MQTT|
|Base de datos|TimescaleDB|
|Motor de datos|PostgreSQL|
|Almacenamiento|Hypertables|
|Internet|No requerido en ejecución|

Resultado: un sistema local capaz de recibir, identificar, transportar, procesar y almacenar mediciones multigás mediante servicios Python.

## 18. Comenzamos con la instalación

Para avanzar ordenadamente, primero necesitamos preparar tu entorno Windows. No conviene construir todos los archivos antes de verificar que Docker, TimescaleDB, Python y los puertos virtuales funcionan correctamente.

Indica tu situación actual:

Sistema operativo

Windows 10

Windows 11 Windows 11

Versión de Proteus

Proteus 8.16 Proteus 8.16

Proteus 8.17

Otra versión

¿Docker Desktop está instalado?

Sí

No instalado No

¿Python está instalado?

Instalado Sí

No

¿Tienes creados los puertos COM virtuales?

Sí

No creados No

Continuar con la instalación

Mi recomendación es implementar y probar cada componente por separado antes de integrarlo todo. Así podremos identificar y corregir los errores sin comprometer el funcionamiento del sistema completo.