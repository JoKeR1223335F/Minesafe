Para construir tu proyecto te recomiendo desarrollar un detector multiparámetro de gases, temperatura ambiental, temperatura de gases y ritmo cardíaco, utilizando Arduino Uno R3.

El equipo podrá monitorear los seis tipos de gases que mencionas, mostrar sus concentraciones en una pantalla y activar alarmas cuando se superen los límites establecidos.

# 1. Diseño general del proyecto

[docs.cirkitdesigner.com](https://docs.cirkitdesigner.com/project/published/b5d9f5d2-f29d-4022-94ba-e06c4fce6609/arduino-uno-based-air-quality-monitoring-system-with-oled-display-and-multi-color-led-indicators?utm_source=chatgpt.com)

El sistema tendrá estas funciones:

1. Detectar oxígeno (O₂).
    
2. Detectar monóxido de carbono (CO).
    
3. Detectar sulfuro de hidrógeno (H₂S).
    
4. Detectar gases combustibles (%LEL).
    
5. Detectar dióxido de carbono (CO₂).
    
6. Detectar dióxido de nitrógeno (NO₂).
    
7. Medir la temperatura de los gases.
    
8. Medir la temperatura ambiental.
    
9. Medir los latidos del corazón (BPM).
    
10. Activar alarmas sonoras y visuales cuando exista peligro.
    

# 2. Lista completa de componentes necesarios

## A. Unidad principal de control

1. Arduino Uno R3

Componente principal

- 1 unidad.
    
- Controla los sensores y las alarmas.
    
- Procesa las mediciones.
    

Alternativa: Arduino Mega 2560

- Recomendado si deseas conectar todos los sensores directamente.
    
- Tiene más entradas analógicas y digitales.
    
- Facilita la ampliación del proyecto.
    

Puedes comenzar con Arduino Uno, pero para integrar todos los sensores y sus comunicaciones será necesario organizar las conexiones y posiblemente incorporar expansores o módulos de comunicación.

## B. Sensores de gases

Esta es la parte más importante del proyecto.

2. Sensor de oxígeno O₂

- Tipo: electroquímico.
    
- Cantidad: 1.
    
- Ejemplo: DFRobot SEN0465.
    
- Rango recomendado: 0–25 % VOL.
    
- Permite medir la concentración de oxígeno.
    
    [Ficha técnica y conexión](https://wiki.dfrobot.com/sen0465/?utm_source=chatgpt.com) 
    

3. Sensor de monóxido de carbono CO

- Tipo: electroquímico.
    
- Cantidad: 1.
    
- Rango recomendado: 0–1000 ppm.
    
- Resolución deseable: 1 ppm.
    

4. Sensor de sulfuro de hidrógeno H₂S

- Tipo: electroquímico.
    
- Cantidad: 1.
    
- Rango recomendado: 0–100 ppm.
    
- Resolución deseable: 0.1–1 ppm.
    

5. Sensor de gases combustibles

- Tipo: catalítico (pellistor) o infrarrojo.
    
- Cantidad: 1.
    
- Rango: 0–100 % LEL.
    
- Debe estar calibrado para el gas combustible específico que deseas detectar.
    

6. Sensor de dióxido de carbono CO₂

- Tipo: NDIR infrarrojo.
    
- Cantidad: 1.
    
- Ejemplo: MH-Z19C.
    
- Rango recomendado: 0–50 000 ppm o superior.
    
- Importante: el MH-Z19C estándar de 5000 ppm no alcanza los 30 000 ppm que deseas detectar. Necesitas una versión de mayor rango.
    

7. Sensor de dióxido de nitrógeno NO₂

- Tipo: electroquímico.
    
- Cantidad: 1.
    
- Rango sugerido: 0–20 ppm.
    
- Resolución deseable: 0.1 ppm.
    

Importante: los sensores electroquímicos no se conectan directamente al Arduino como si fueran simples sensores analógicos. Necesitan circuitos de acondicionamiento, como potenciostatos y amplificadores de transimpedancia, o módulos que ya incorporen esos circuitos. Una alternativa es la plataforma CN0396 de Analog Devices para medición electroquímica.

System Level Documentation documentation

+2

## C. Sensores de temperatura

Necesitas dos mediciones diferentes: temperatura ambiental y temperatura de los gases.

8. Termocupla tipo K + módulo MAX6675

- Cantidad: 1.
    
- Mide temperaturas de gases.
    
- Adecuada para temperaturas elevadas dentro del rango de la sonda.
    
- Se conecta mediante comunicación SPI.
    

9. Sensor DS18B20

- Cantidad: 1.
    
- Mide temperatura ambiental o de la ubicación.
    
- Tiene comunicación digital.
    
- Necesita una resistencia de 4.7 kΩ.
    

## D. Sensor de latidos del corazón

10. Sensor MAX30102

- Cantidad: 1.
    
- Detecta frecuencia cardíaca.
    
- Muestra los latidos por minuto (BPM).
    
- Comunicación I²C.
    
- Se coloca en el dedo.
    

Este sensor sirve para monitorear el pulso, pero no es un dispositivo médico ni sustituye un monitor clínico.

## E. Pantalla y sistema de alarmas

11. Pantalla OLED 0.96 pulgadas

- Cantidad: 1.
    
- Muestra las concentraciones y temperaturas.
    

Alternativa LCD 20x4

- Permite visualizar más datos.
    
- Recomendada para una pantalla de monitoreo.
    

12. Zumbador (buzzer)

- Cantidad: 1.
    
- Emite alarmas sonoras.
    

13. LEDs indicadores

- 1 verde: seguro.
    
- 1 amarillo: precaución.
    
- 1 rojo: peligro.
    

## F. Componentes electrónicos adicionales

| N.º | Componente                          | Cantidad        |
| --- | ----------------------------------- | --------------- |
| 14  | Protoboard                          | 1               |
| 15  | Cables Dupont macho-macho           | 20              |
| 16  | Cables Dupont macho-hembra          | 20              |
| 17  | Módulo ADC ADS1115                  | 1–2             |
| 18  | Conversor de niveles lógicos        | 2               |
| 19  | Resistencias de 4.7 kΩ              | 2               |
| 20  | Resistencias de 220 Ω               | 5               |
| 21  | Transistores o drivers para alarmas | 2               |
| 22  | Módulo regulador de voltaje         | Según sensores  |
| 23  | Fuente de alimentación regulada     | Según consumo   |
| 24  | Interruptor de encendido            | 1               |
| 25  | Caja protectora para electrónica    | 1               |
| 26  | Conectores y terminales             | Según necesidad |

También te recomiendo incorporar una batería recargable con protección y un circuito de supervisión de alimentación.

# 3. Tabla de valores y alarmas

Estos son los valores que quieres visualizar en tu pantalla. Los separaré en niveles de operación, precaución y peligro para no confundir los límites.

|Gas|Valor de referencia|Precaución|Peligro|
|---|---|---|---|
|O₂|20.8 %|Fuera de 19.5–23.5 %|Menor de 18 % según tu criterio|
|CO|4 ppm|Más de 25 ppm|≥ 50 ppm|
|H₂S|0.3 ppm|Más de 5 ppm|≥ 10 ppm|
|Combustible|1 % LEL|Más de 10 % LEL|≥ 20 % LEL|
|CO₂|1475 ppm|Más de 5000 ppm|≥ 30 000 ppm|
|NO₂|0.1 ppm|Por definir|Por definir|

Atención: para O₂, tu intervalo seguro de 19.5–23.5 % debe tratarse como rango de referencia; los valores inferiores a 19.5 % y superiores a 23.5 % requieren advertencia, aunque no hayan alcanzado tu umbral de peligro. Para NO₂ debes definir límites con una norma de exposición aplicable. Los límites de alarma definitivos deben ser revisados según el uso y la normativa local.

# 4. Cómo se conectaría el sistema

Este sería el esquema general de funcionamiento:

SENSORES DE GAS

O₂ · CO · H₂S · Combustible · CO₂ · NO₂

SENSORES COMPLEMENTARIOS

Temperatura · MAX30102 · BPM

ARDUINO UNO R3

Procesamiento y comparación de valores

Pantalla

Mediciones

Buzzer

Alarma

LED

Estado

Una consideración técnica: el Arduino Uno tiene memoria y entradas limitadas. El MAX30102, la pantalla y algunos módulos pueden compartir I²C, pero hay que comprobar sus direcciones y niveles eléctricos. Los sensores industriales pueden necesitar interfaces UART, RS485 o ADC externos. Para seis gases, temperatura y pulso, el Arduino Mega 2560 será más cómodo.

# 5. Presupuesto orientativo de materiales

No son cotizaciones verificadas, sino una estimación para organizar tu proyecto.

|Elementos|Presupuesto aproximado|
|---|---|
|Arduino y electrónica de control|S/ 50–150|
|Sensores electroquímicos O₂, CO, H₂S y NO₂|S/ 500–1,500|
|Sensor combustible industrial|S/ 150–500|
|Sensor CO₂ de amplio rango|S/ 150–450|
|Temperatura|S/ 40–100|
|MAX30102|S/ 15–40|
|Pantalla y alarmas|S/ 30–100|
|Alimentación, caja y accesorios|S/ 80–200|

Presupuesto total estimado: S/ 1,015–3,040. Los equipos industriales certificados, módulos de acondicionamiento y calibración pueden elevar el costo considerablemente.

Para un proyecto de seguridad real, debes usar detectores certificados y calibrados como sistema independiente. El prototipo Arduino no debe sustituirlos. Tampoco se deben probar los sensores liberando gases peligrosos en un ambiente ocupado.

# 6. Vamos a definir cómo construiremos tu detector

Quiero ayudarte a desarrollar también el circuito eléctrico, las conexiones y el programa completo de Arduino.

1. ¿Qué placa utilizarás?

uno Arduino Uno R3 (la que ya tengo)

Arduino Mega 2560

Recomiéndame la mejor

2. ¿Qué pantalla deseas?

lcd LCD 20x4

OLED 0.96 pulgadas

Pantalla TFT a color

3. ¿Cómo alimentarás el detector?

battery Batería recargable

Fuente de alimentación

Batería y alimentación externa

4. ¿Dónde utilizarás el detector?

portable Portátil, para llevarlo en el cuerpo

Instalado en una habitación o ambiente

Ambiente industrial o espacio confinado

5. ¿Qué deseas que prepare?

all Proyecto completo: circuito, componentes, conexiones y código

Solo circuito eléctrico y conexiones

Solo programación Arduino

Continuar con el diseño

Mi recomendación es construirlo como un detector portátil con pantalla, alarmas y registro de todas las mediciones, pero manteniendo un sistema de detección certificado independiente para la seguridad de las personas.