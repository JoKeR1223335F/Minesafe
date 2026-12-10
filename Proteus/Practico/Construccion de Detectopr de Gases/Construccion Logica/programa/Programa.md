Vamos a desarrollar el programa para que tu detector multiparámetro con Arduino Uno R3 pueda realizar las mediciones, identificar al trabajador mediante su UUID, activar las alarmas y transmitir todos los datos a un servidor MQTT.

La arquitectura tendrá dos partes:

1. Arduino Uno R3: recibe y procesa los datos de los sensores, calcula las mediciones y controla las alarmas.
    
2. ESP32: recibe los datos del Arduino y los envía al servidor MQTT mediante Wi-Fi.
    

Te recomiendo esta arquitectura porque el Arduino Uno R3 tiene solamente 2 KB de SRAM y no dispone de Wi-Fi integrado. Intentar gestionar seis gases, frecuencia cardíaca, pantalla, sensores y MQTT directamente en el Uno puede provocar problemas de memoria y comunicación.

# 1. Arquitectura del sistema

SENSORES DEL TRABAJADOR

O₂ · CO · H₂S · LEL · CO₂ · NO₂

Temperatura · BPM

ARDUINO UNO R3

Lecturas · Cálculos · Alarmas · LCD

ESP32 – COMUNICACIÓN WI-FI

Identificación UUID · JSON · MQTT

SERVIDOR MQTT

Broker · Publicación de telemetría

PLATAFORMA DE MONITOREO

Dashboard · Base de datos · Alertas · Historial

# 2. Identificación UUID de cada trabajador

Cada dispositivo tendrá asociado un trabajador mediante un UUID único.

Por ejemplo:

|Campo|Ejemplo|
|---|---|
|worker_uuid|`550e8400-e29b-41d4-a716-446655440000`|
|device_id|`GAS-DETECTOR-001`|
|device_type|`MULTIGAS`|
|device_status|`ACTIVE`|
|protocol|`MQTT`|

Importante: el UUID de ejemplo no es un UUID real asignado a uno de tus trabajadores. Debes registrar el UUID correspondiente en tu sistema.

La relación será:

- Un trabajador tiene un UUID.
    
- Un detector tiene un identificador único.
    
- Cada mensaje MQTT incluye ambos identificadores.
    
- Cada lectura queda asociada al trabajador y al dispositivo que la generó.
    

Esto permite tener varios detectores funcionando simultáneamente.

# 3. Estructura de los datos que enviaremos por MQTT

El Arduino medirá y el ESP32 publicará un mensaje JSON de esta estructura:

json

```
{
  "worker_uuid": "550e8400-e29b-41d4-a716-446655440000",
  "device_id": "GAS-DETECTOR-001",
  "device_type": "MULTIGAS",
  "status": "ACTIVE",
  "measurements": {
    "o2": {
      "value": 20.8,
      "unit": "%"
    },
    "co": {
      "value": 4,
      "unit": "ppm"
    },
    "h2s": {
      "value": 0.3,
      "unit": "ppm"
    },
    "lel": {
      "value": 1,
      "unit": "%"
    },
    "co2": {
      "value": 1475,
      "unit": "ppm"
    },
    "no2": {
      "value": 0.1,
      "unit": "ppm"
    },
    "gas_temperature": {
      "value": 35.5,
      "unit": "C"
    },
    "ambient_temperature": {
      "value": 25.5,
      "unit": "C"
    },
    "heart_rate": {
      "value": 78,
      "unit": "BPM"
    }
  },
  "alarm": {
    "level": "SAFE"
  }
}
```

Los números anteriores son ilustrativos, no mediciones reales.

# 4. Configuración de comunicación entre Arduino Uno y ESP32

Necesitarás:

- Arduino Uno R3.
    
- ESP32 DevKit.
    
- Conversor de niveles lógicos bidireccional.
    
- Cables Dupont.
    
- Alimentación regulada.
    

|Arduino Uno|ESP32|Función|
|---|---|---|
|D5 (TX de SoftwareSerial)|GPIO16 (RX2) mediante conversor|Datos Arduino a ESP32|
|D6 (RX de SoftwareSerial)|GPIO17 (TX2) mediante conversor|Datos ESP32 a Arduino|
|GND|GND|Tierra común|

El ESP32 trabaja con lógica de 3.3 V. Nunca conectes directamente una salida de 5 V del Arduino a una entrada GPIO del ESP32.

En esta distribución, D5 y D6 quedan reservados para la comunicación entre placas.

# 5. Programa principal del Arduino Uno R3

Este programa se encargará de:

- Leer los seis sensores de gases mediante los módulos de adquisición.
    
- Leer temperatura de gases y ambiente.
    
- Leer frecuencia cardíaca.
    
- Determinar los niveles de seguridad.
    
- Encender LEDs y buzzer.
    
- Mostrar las mediciones en la pantalla LCD.
    
- Enviar los datos al ESP32 en formato JSON.
    

## Librerías que debes instalar

Desde Arduino IDE, entra en Programa → Incluir librería → Administrar bibliotecas e instala:

|Librería|Uso|
|---|---|
|Adafruit ADS1X15|Lectura de ADC|
|Adafruit GFX Library|Pantalla y gráficos|
|LiquidCrystal_I2C|Pantalla LCD|
|OneWire|DS18B20|
|DallasTemperature|Temperatura|
|MAX6675 library|Termocupla|
|SparkFun MAX3010x|Frecuencia cardíaca|
|SoftwareSerial|Comunicación entre placas|
|ArduinoJson|Solo si posteriormente quieres ampliar el protocolo JSON|

## Código 1: Arduino Uno R3

Este es el firmware base. Para evitar presentar mediciones inventadas, las conversiones de los gases quedan deshabilitadas hasta introducir las curvas de calibración reales de cada transmisor.

cpp

Limitación de este primer firmware: todavía no se debe considerar operativo para medir gases. La conversión está deliberadamente bloqueada y el CO₂ queda sin lectura hasta integrar el transmisor. También debes incorporar una verificación de comunicación y validez de cada sensor antes de permitir el estado SAFE. El código es una base de integración, no un detector certificado.

# 6. Programa del ESP32 para enviar los datos a MQTT

Este segundo programa se instala en el ESP32, no en el Arduino Uno.

Se encargará de:

- Conectarse a la red Wi-Fi.
    
- Conectarse al broker MQTT.
    
- Recibir el JSON del Arduino.
    
- Incorporar el UUID del trabajador.
    
- Incorporar la identificación del dispositivo.
    
- Publicar la telemetría cada dos segundos.
    
- Reconectarse cuando se pierda la conexión.
    

## Librerías del ESP32

Instala:

- WiFi (incluida en el paquete ESP32).
    
- PubSubClient.
    
- ArduinoJson.
    

## Código 2: ESP32 MQTT Gateway

cpp

## 7. Configuración de MQTT

En este ejemplo estamos utilizando un broker MQTT con dirección IP local.

Debes reemplazar:

cpp

```
const char* MQTT_SERVER = "192.168.1.100";
const int MQTT_PORT = 1883;

const char* MQTT_USER = "TU_USUARIO_MQTT";
const char* MQTT_PASSWORD = "TU_PASSWORD_MQTT";
```

Por los datos de tu servidor.

### Estructura de los tópicos MQTT

|Tópico|Función|
|---|---|
|`industrial/workers/telemetry`|Mediciones de los trabajadores|
|`industrial/devices/GAS-DETECTOR-001/status`|Estado del dispositivo|

Para varios trabajadores puedes mantener un tópico general y filtrar por `worker_uuid`, o utilizar tópicos individuales.

Ejemplo:

text

```
industrial/workers/550e8400-e29b-41d4-a716-446655440000/telemetry
industrial/workers/550e8400-e29b-41d4-a716-446655440000/alerts
industrial/devices/GAS-DETECTOR-001/status
```

Para una instalación real utiliza MQTT sobre TLS, autenticación por dispositivo, ACL de tópicos y protección de credenciales. El puerto 1883 sin TLS debe reservarse para una red de pruebas aislada.

# 8. Ejemplo de cómo se visualizarán los datos en MQTT

Cuando los sensores estén calibrados y funcionando, el servidor recibirá los mensajes de telemetría.

Monitor de trabajador

Ejemplo ilustrativo

GAS-DETECTOR-001 · UUID asociado al trabajador

Oxígeno

# 20.8

%

Monóxido CO

# 4

ppm

H₂S

# 0.3

ppm

Combustible

# 1

% LEL

CO₂

# 1475

ppm

NO₂

# 0.1

ppm

Temperatura gases

# 35.5

°C

Temperatura ambiente

# 25.5

°C

Frecuencia cardíaca

# 78

BPM

Valores de demostración, no mediciones en vivo.

# 9. Ajustes necesarios antes de compilar y probar

Hay algunas adaptaciones importantes para que los dos programas trabajen juntos:

1. CO₂: el firmware que te he preparado espera un transmisor analógico acondicionado. Conecta su salida al ADS1115 #2, canal A1, y agrega una calibración específica para ese canal. Si utilizas un sensor UART, habrá que modificar el código y reservar una interfaz serial diferente.
    
2. Calibración: debes configurar `GAS_CALIBRATED` solamente después de introducir los coeficientes reales de cada transmisor.
    
3. NO₂: establece los umbrales de advertencia y peligro según la normativa de exposición aplicable.
    
4. Temperatura: configura también los límites de temperatura según el proceso y ambiente.
    
5. BPM: la lectura del MAX30102 debe validarse por calidad de señal y tiempo de contacto.
    
6. UUID: el ESP32 debe tener asignado el UUID correcto. El servidor debe comprobar que ese dispositivo está autorizado para reportar en nombre de ese trabajador.
    

No habilites un estado SAFE cuando falten mediciones, haya sensores desconectados o se pierda la comunicación. El código inicial ya contempla un estado SENSOR_FAULT, pero todavía hay que ampliar la supervisión individual de cada sensor y la detección de datos obsoletos.

# 10. Necesito estos datos para terminar la integración con tu servidor

Quiero dejarte el firmware preparado para que puedas conectarlo directamente a tu plataforma.

1. ¿Qué servidor MQTT utilizarás?

mosquitto Mosquitto

EMQX

HiveMQ

Servidor MQTT en la nube

Todavía no tengo servidor

2. Dirección IP o dominio del broker

3. Puerto MQTT

1883 1883

8883 TLS

4. ¿Cómo se asignará el UUID?

individual Un UUID por trabajador y dispositivo

Asignación dinámica desde el servidor

5. ¿Qué base de datos utilizarás?

postgres PostgreSQL

MySQL

MongoDB

Todavía no tengo base de datos

6. ¿Qué conexión tendrá el dispositivo?

wifi Wi-Fi mediante ESP32

Internet mediante módulo GSM/4G

Wi-Fi y 4G

7. ¿Qué modelo de sensor CO₂ comprarás?

analog Transmisor analógico de 0–50 000 ppm

Sensor NDIR con UART

Todavía no lo he comprado

Enviar configuración

Con estos datos podremos completar la siguiente etapa: un sistema de monitoreo de gases y salud por trabajador, con telemetría MQTT, identificación UUID, historial de mediciones y alertas en tiempo real.