Para encontrar los componentes en la librería de Proteus ISIS, te dejo las palabras clave exactas que debes escribir en el buscador de componentes (`P` → Pick Devices).

Ten en cuenta que algunos módulos modernos no existen en la librería estándar de Proteus. En esos casos te indico qué componente equivalente puedes utilizar para simular el circuito.

# 1. Unidad principal de control

|Componente|Keyword para buscar en Proteus|Cantidad|
|---|---|---|
|Arduino Uno R3|`ARDUINO UNO R3`|1|
|Arduino Mega 2560|`ARDUINO MEGA 2560`|1|

Arduino UNO R3

Arduino Mega 2560

# 2. Sensores de gases

Aquí debes tener especial cuidado: Proteus no incluye necesariamente los sensores comerciales exactos. Puedes representar sus señales con componentes equivalentes para simular el funcionamiento del Arduino.

| Sensor real              | Keyword para buscar | Alternativa de simulación | estan |
| ------------------------ | ------------------- | ------------------------- | ----- |
| Oxígeno O₂ (SEN0465)     | `POT-HG`            | `POTENTIOMETER`           | si    |
| Monóxido CO              | `MQ-7`              | `MQ7` si está disponible  | si    |
| Sulfuro H₂S              | `MQ-136`            | `POT-HG`                  | si    |
| Gases combustibles       | `MQ-2`              | `MQ2` si está disponible  | si    |
| Dióxido CO₂ (MH-Z19C)    | `MH-Z19`            | `VIRTUAL TERMINAL`        | si    |
| Dióxido de nitrógeno NO₂ | `MQ-135`            | `POT-HG`                  | si    |

O₂ – SEN0465

CO – MQ-7

H₂S – MQ-136

Combustibles – MQ-2

CO₂ – MH-Z19C

NO₂ – electroquímico

Importante: MQ-2, MQ-7, MQ-135 y MQ-136 no son equivalentes a los sensores electroquímicos o NDIR indicados en tu proyecto. Sirven como referencias o sustitutos parciales para una simulación académica, pero no ofrecen las mismas prestaciones ni selectividad.

# 3. Sensores de temperatura

| Componente          | Keyword exacta | Cantidad | estan |
| ------------------- | -------------- | -------- | ----- |
| Termocupla tipo K   | `THERMOCOUPLE` | 1        | si    |
| Módulo MAX6675      | `MAX6675`      | 1        | si    |
| Sensor DS18B20      | `DS18B20`      | 1        | si    |
| Resistencia pull-up | `RES`          | 1        | si    |
| Resistencia 4.7 kΩ  | `RES`          | 1        | si    |


# 4. Sensor de frecuencia cardíaca

| Componente                | Keyword para buscar | Cantidad |         |
| ------------------------- | ------------------- | -------- | ------- |
| Sensor MAX30102           | `MAX30102`          | 1        | si()lib |
| Alternativa de simulación | `POT-HG`            | 1        | si      |

El MAX30102 puede no estar disponible en Proteus. Puedes representar la señal de entrada mediante un potenciómetro durante la simulación, pero necesitarás desarrollar o adaptar el modelo para simular sus datos I²C.

# 5. Pantalla y alarmas

| Componente           | Keyword exacta        | Cantidad |     |
| -------------------- | --------------------- | -------- | --- |
| Pantalla OLED 0.96"  | `SSD1306`             | 1        | si  |
| Alternativa LCD 20x4 | `LM044L` o `LCD 20X4` | 1        | si  |
| Buzzer               | `BUZZER`              | 1        | si  |
| LED verde            | `LED-GREEN`           | 1        | si  |
| LED amarillo         | `LED-YELLOW`          | 1        | si  |
| LED rojo             | `LED-RED`             | 1        | si  |
| Resistencias LED     | `RES`                 | 3        | si  |

OLED SSD1306

LCD 20x4

Buzzer

LED indicadores

# 6. Componentes electrónicos adicionales

También necesitarás estos elementos para construir el circuito:

| Componente                | Keyword en Proteus |     |
| ------------------------- | ------------------ | --- |
| Potenciómetro             | `POT-HG`           | si  |
| Resistencia               | `RES`              | si  |
| Condensador               | `CAP`              | si  |
| Condensador electrolítico | `CAP-ELEC`         | si  |
| Transistor NPN            | `BC547`            | si  |
| Diodo                     | `1N4007`           | si  |
| Fuente de 5 V             | `VDC` = DC de 5V   | si  |
| Tierra                    | `GROUND`           | si  |
| Terminal virtual          | `VIRTUAL TERMINAL` |     |
| Osciloscopio              | `OSCILLOSCOPE`     |     |

# 7. Lista maestra para copiar y buscar en Proteus

Estos son los términos que te recomiendo probar uno por uno en `P`:

Keywords de Proteus

25 términos

ARDUINO UNO R3

ARDUINO MEGA 2560

MQ-2

MQ-7

MQ-135

MQ-136

MAX6675

DS18B20

MAX30102

SSD1306

LM044L

BUZZER

LED-GREEN

LED-YELLOW

LED-RED

POT-HG

RES

CAP

CAP-ELEC

BC547

1N4007

VDC

GROUND

VIRTUAL TERMINAL

OSCILLOSCOPE

Copiar todas las keywords

## 8. Mi recomendación para tu proyecto

Para que puedas realizar una simulación funcional en Proteus, comenzaría con esta arquitectura:

[docs.cirkitdesigner.com](https://docs.cirkitdesigner.com/project/published/b5d9f5d2-f29d-4022-94ba-e06c4fce6609/arduino-uno-based-air-quality-monitoring-system-with-oled-display-and-multi-color-led-indicators?utm_source=chatgpt.com)

- Arduino Mega 2560 como controlador principal.
    
- Potenciómetros para representar las señales analógicas de los gases.
    
- DS18B20 para temperatura ambiental.
    
- MAX6675 con termocupla para temperatura de gases, si está disponible.
    
- LCD 20x4 para visualizar los resultados.
    
- Tres LEDs para los estados de alarma.
    
- Buzzer para la alarma sonora.
    

Una aclaración importante: la simulación de Proteus no valida la precisión ni la seguridad de un detector real de gases. Para un dispositivo de protección personal necesitarás sensores industriales adecuados, acondicionamiento de señal y calibración.

Puedo ayudarte a construir el esquemático completo en Proteus, indicando qué pin del Arduino Mega conectar a cada componente, para que puedas montarlo paso a paso.