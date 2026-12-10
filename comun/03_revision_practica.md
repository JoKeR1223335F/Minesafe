# 03. Revisión de la documentación y del modelo práctico

## 1. Hay tres montajes diferentes

| Modalidad | Camino de comunicación | Qué existe |
|---|---|---|
| Banco MQTT de Proteus | Uno simulado → Bridge/ESP8266 virtual → broker → segundo Uno/LCD y Python | Firmware, proyecto y capturas de funcionamiento |
| Ruta serial local | Uno → COMPIM → com0com → Python → MQTT | Firmware sintético y servicios; prueba serial previa con emisor Python |
| Dispositivo físico propuesto | Sensores acondicionados → Uno + periféricos → ESP32/gateway | Guías de componentes/conexiones; no evidencia de detector físico completo |

El fichero `Detector_Gases_MQTT.pdsprj` verificado corresponde al **banco de comunicaciones**. El firmware `detector_proteus.ino` selecciona tres filas de `samples[]`; no lee sensores de gas.

### Evidencia exacta

- `logs/proteus_verified_report.json`: 27 mensajes; 16 telemetrías, con 8 SAFE, 6 WARNING y 2 DANGER; confirmaciones de los tres estados; lista de errores vacía.
- `logs/serial_validation.json`: declara expresamente `proteus_in_this_test: false`. Demuestra emisor Python → COM3/COM4 → servicio serial → MQTT.
- El monitor del banco es LCD paralelo **16×2**. La guía propone LCD **20×4 I²C**.
- Los dos segundos del firmware son de **tiempo simulado**, más transmisión; no equivalen a dos segundos reales garantizados.
- Las 28 pruebas de contrato se volvieron a ejecutar y pasaron. No prueban precisión metrológica, cobertura RF ni adquisición física.

## 2. Tabla de umbrales encontrada

Las columnas siguientes reproducen el código, no límites normativos aprobados.

| Magnitud | Proteus / `models/telemetry.py` | Motor `minesafe-engine` | Velxio, `.ino` inspeccionado |
|---|---|---|---|
| CO | warning `>25`; danger `>=50 ppm` | warning `>=25`; critical `>=50 ppm` | `>=25 / >=50 ppm` |
| H₂S | warning `>5`; danger `>=10 ppm` | warning `>=10`; critical `>=20 ppm` | `>=10 / >=20 ppm` |
| O₂ bajo | warning `<19,5`; danger `<18 %vol` | igual | warning `<=19,5`; critical `<=18` |
| O₂ alto | warning `>23,5 %vol` | sin regla | sin regla |
| Combustibles | warning `>10`; danger `>=20 %LEL` | no hay regla `%LEL` | `>=10 / >=20 %LEL` |
| CH₄ | no hay concentración específica de CH₄ | `>=1,0 / >=2,5 %vol`, solo sensor fijo | no equivale a `gas_lel` |
| CO₂ | warning `>5000`; danger `>=30000 ppm` | sin regla | `>=5000 / >=10000 ppm` |
| NO₂ | se transmite; sin umbral | sin regla | `>=1 / >=5 ppm` |
| Temperaturas/BPM | se transmiten; sin umbral | sin regla | auxiliares simulados |

Ejemplos de discrepancia:

- **CO = 25 ppm:** SAFE en Proteus y warning en el motor.
- **H₂S = 10 ppm:** DANGER en Proteus y warning en el motor.
- **O₂ = 18 %:** WARNING en Proteus/motor y critical en Velxio.
- **NO₂ = 10 ppm con los demás valores normales:** el validador práctico devuelve SAFE; hay una prueba que exige ese resultado porque la guía dejó el umbral pendiente.

Por tanto, `SAFE` significa actualmente “no se activaron las reglas implementadas”, no “todos los riesgos de los seis gases están evaluados”.

### Política común que falta

Definir una sola versión de reglas con:

- magnitud, unidad, dirección del riesgo y comparadores exactos;
- niveles instantáneos y criterios de exposición temporal cuando correspondan;
- periodo de confirmación, histéresis y condiciones de resolución;
- tratamiento de saturación, calibración y lecturas ausentes;
- identificador `rule_set_id` incluido en las decisiones.

Los umbrales del prototipo no pueden trasladarse sin más a entrenamiento o instalación. Una referencia TWA de jornada tampoco se convierte automáticamente en un umbral instantáneo. La normativa y política operacional aplicables deben quedar citadas al fijar esa configuración.

## 3. Error de prioridad comprobado

En `models/telemetry.py`, primero se comprueba si falta **cualquiera** de las nueve variables. Si falta, se retorna `SENSOR_FAULT` antes de comprobar gases.

Entrada comprobada:

```text
CO = 80 ppm
Resto de gases normales
heart_rate = null
Resultado actual = SENSOR_FAULT
```

La solución de diseño es conservar dos dimensiones:

```json
{
  "alarm": {
    "gas_level": "critical",
    "sensor_fault": true,
    "triggered": ["co"],
    "rule_set_id": "perfil-demo-proteus-2026-12"
  }
}
```

El gas alto conserva prioridad visible y sonora; la avería de BPM también queda registrada. Una lectura de un gas faltante produce incertidumbre sobre ese gas, sin anular peligros confirmados por otros canales.

## 4. Revisión eléctrica y de adquisición

### 4.1 CO₂: resolver una contradicción antes de montar

- `Tabla de conexiones.md`: sensor UART, RX/TX en D2/D3.
- `Programa.md`: selección final de transmisor **analógico 0–50.000 ppm**, salida al ADS1115 #2, A1.

Si se mantiene esa selección final, actualizar la tabla a entrada analógica acondicionada y liberar D2/D3. Si se elige otro sensor UART, ajustar la adquisición y las interfaces seriales. No comprar por el nombre genérico “sensor CO₂”.

Un sensor cuyo rango termina en 5.000 ppm no permite medir una alarma de 30.000 ppm. El firmware Velxio inspeccionado tampoco llega a ella: usa un fondo de escala sintético de 15.000 ppm y otra regla crítica.

### 4.2 Electroquímicos y ADC

- O₂/CO/H₂S/NO₂ necesitan transmisores o acondicionamiento apropiado al sensor. El ADC no reemplaza un potenciostato/transimpedancia.
- Las entradas del ADS1115 deben respetar tanto la alimentación como el rango de medida configurado; elegir una escala PGA mayor no permite sobrepasar los límites eléctricos.
- Una salida industrial de 4–20 mA necesita receptor de corriente; una de 0–10 V necesita adaptación si se lleva a un ADC de menor tensión.
- Registrar curva de transferencia, cero, span, rango, sensibilidad cruzada y estado de calibración.

### 4.3 Comunicaciones de placa

- Uno R3 trabaja con lógica de 5 V; ESP32 usa 3,3 V. La línea de transmisión Uno → ESP32 necesita adaptación compatible.
- UART TTL, RS-232 y RS-485 son interfaces eléctricas diferentes. Un conector DB9 no identifica por sí solo el nivel de señal.
- D0/D1 del Uno se comparten con el puerto serial utilizado para programación/USB; planificar su uso en la modalidad COMPIM/física.
- Dos periféricos sobre `SoftwareSerial` pueden perder recepción si requieren escucha simultánea. Para varias UART continuas es preferible una placa con puertos hardware adecuados o un gateway industrial.
- Bridge a **115200** en el banco MQTT y NDJSON a **9600/8N1** en el puente serial son protocolos/modalidades distintos.

### 4.4 Periféricos y energía

- Las direcciones previstas ADS1115 `0x48/0x49` y LCD `0x27/0x3F` son configuraciones a comprobar, no direcciones descubiertas en hardware.
- Revisar niveles y pull-ups compartidos del bus I²C, especialmente MAX30102.
- La lectura de pulso debe llevar calidad de señal; movimiento y contacto alteran la medición.
- Presupuestar consumo de sensores, transmisores, pantalla, alarma y radio; la batería requiere cálculo por ciclo de trabajo.
- Para instalación se selecciona detector/transmisor y envolvente adecuados al ambiente. La aprobación de un componente no acredita automáticamente el conjunto montado.

## 5. Datos prácticos que faltan para el modelo

| Dato | Por qué importa |
|---|---|
| Timestamp de adquisición y calidad del reloj | Alineación temporal y medición de anticipación |
| Identidad estable y número de secuencia | Duplicados, reinicios y huecos |
| Zona y ubicación de sensor fijo | Vecinos y propagación |
| Humedad | El modelo actual la utiliza; el detector no la transmite |
| Calidad individual de cada medición | Evita tratar ausencia como cero o ambiente seguro |
| Modelo/rango/calibración del detector | Transferir aprendizaje entre equipos |
| Ventilación y actividad | Precursores físicos de acumulación de gases |
| Eventos reales revisados | Evaluación externa al generador sintético |

El banco de tres estados cíclicos sirve para probar contratos y alarmas; no aporta un histórico independiente para entrenar predicción de incidentes.

## 6. Cómo presentar la parte práctica

Texto sugerido para el informe:

> El prototipo valida el transporte de telemetría multigás simulada desde Proteus hacia un broker MQTT local, su validación mediante Python y la visualización de estados en un monitor. La predicción se demuestra mediante un módulo independiente entrenado con históricos sintéticos. La adquisición física, la integración entre ambos módulos y la comunicación mediante leaky feeder constituyen etapas posteriores, especificadas mediante contratos y diseño de integración.
