# Tabla completa de conexiones para Arduino Uno R3

Vamos a organizar las conexiones de tu detector multiparámetro para que puedas construirlo físicamente con Arduino Uno R3.

El proyecto tendrá los siguientes elementos:

- 6 sensores de gases: O₂, CO, H₂S, combustible, CO₂ y NO₂.
    
- 1 sensor de temperatura de gases.
    
- 1 sensor de temperatura ambiental.
    
- 1 sensor de frecuencia cardíaca MAX30102.
    
- 1 pantalla LCD 20x4 con I²C.
    
- 3 LEDs indicadores.
    
- 1 buzzer de alarma.
    
- Módulos de acondicionamiento y conversión de señales.
    

Importante: los sensores de gases industriales necesitan módulos electrónicos específicos para acondicionar sus señales. La siguiente tabla contempla módulos con salida digital o analógica compatible; no debes conectar directamente una celda electroquímica desnuda a un pin del Arduino.

## 1. Distribución de pines del Arduino Uno R3

Esta distribución permite conectar los periféricos sin ocupar los mismos pines para funciones diferentes.

[electra.store](https://electra.store/products/arduino-uno-r3-board?utm_source=chatgpt.com)

|Pin Arduino Uno R3|Componente|Función|
|---|---|---|
|5V|Módulos compatibles de 5 V|Alimentación|
|3.3V|Módulos compatibles de 3.3 V|Alimentación|
|GND|Todos los módulos|Tierra común|
|A4 (SDA)|LCD, MAX30102, ADS1115|Datos I²C|
|A5 (SCL)|LCD, MAX30102, ADS1115|Reloj I²C|
|D2|Sensor CO₂|Recepción UART|
|D3|Sensor CO₂|Transmisión UART|
|D4|MAX6675|Selección CS|
|D7|DS18B20|Datos|
|D8|LED verde|Indicador seguro|
|D9|LED amarillo|Indicador precaución|
|D10|LED rojo|Indicador peligro|
|D11|Buzzer mediante transistor|Alarma sonora|
|D12|MAX6675|Datos SO|
|D13|MAX6675|Reloj SCK|
|A0–A3|ADS1115|No se utilizan directamente en el Uno|

Los seis canales analógicos de gases se conectarán a los dos módulos ADS1115, no directamente a los pines analógicos del Arduino.

## 2. Tabla de conexiones de los seis sensores de gases

Para esta propuesta utilizaremos módulos industriales con salida analógica de 0–5 V y alimentación compatible con sus especificaciones.

|Sensor|Salida del módulo|Conexión|Función|
|---|---|---|---|
|O₂|OUT|ADS1115 #1 A0|Concentración de oxígeno|
|CO|OUT|ADS1115 #1 A1|Monóxido de carbono|
|H₂S|OUT|ADS1115 #1 A2|Sulfuro de hidrógeno|
|Gas combustible|OUT|ADS1115 #1 A3|Porcentaje LEL|
|CO₂|TX|Arduino D2|Comunicación UART|
|CO₂|RX|Arduino D3|Comunicación UART|
|NO₂|OUT|ADS1115 #2 A0|Dióxido de nitrógeno|

Conexiones de alimentación para cada módulo de gases:

|Terminal del módulo|Conexión|
|---|---|
|VCC|Fuente según especificación|
|GND|Tierra común|
|OUT|Entrada del ADS1115 correspondiente|
|TX/RX|Pines UART, cuando corresponda|

Advertencia técnica: los sensores electroquímicos desnudos requieren circuitos potenciostáticos y amplificadores específicos. No basta con conectar sus terminales a un ADS1115. Los ADS1115 reciben la señal acondicionada, no sustituyen el circuito de medición. Puedes consultar el diseño CN0396 de Analog Devices, que demuestra la electrónica necesaria para sensores electroquímicos de CO y H₂S.

Analog Devices

+2

Además, si utilizas salidas de 4–20 mA en lugar de 0–5 V, necesitarás receptores de corriente adecuados antes del ADC.

## 3. Tabla de conexión de los módulos ADS1115

Necesitarás dos módulos ADS1115 para disponer de suficientes entradas analógicas.

|Pin ADS1115|ADS1115 #1|ADS1115 #2|
|---|---|---|
|VDD|5V regulados|5V regulados|
|GND|GND común|GND común|
|SDA|A4 Arduino|A4 Arduino|
|SCL|A5 Arduino|A5 Arduino|
|ADDR|GND|5V|
|A0|Sensor O₂|Sensor NO₂|
|A1|Sensor CO|Libre|
|A2|Sensor H₂S|Libre|
|A3|Sensor combustible|Libre|

Direcciones I²C:

- ADS1115 #1: `0x48`
    
- ADS1115 #2: `0x49`
    

Comprueba que las entradas del ADC nunca reciban voltajes superiores a su alimentación y rango configurado. Si los transmisores entregan más tensión, necesitas acondicionamiento.

## 4. Tabla de temperatura de gases y ambiente

MAX6675 + termocupla tipo K

DS18B20

### Conexión del MAX6675

|MAX6675|Arduino Uno R3|
|---|---|
|VCC|5V, si el módulo lo admite|
|GND|GND|
|SCK|D13|
|CS|D4|
|SO|D12|
|T+|Termocupla K positiva|
|T-|Termocupla K negativa|

La termocupla debe conectarse respetando su polaridad.

### Conexión del DS18B20

|DS18B20|Arduino Uno R3|
|---|---|
|VDD (rojo)|5V|
|GND (negro)|GND|
|DATA (amarillo)|D7|

Añade una resistencia de 4.7 kΩ entre DATA y 5V.

El DS18B20 se utilizará para temperatura ambiental. Para gases calientes utiliza una sonda tipo K con protección térmica adecuada.

## 5. Tabla de conexión del sensor de latidos MAX30102

|MAX30102|Arduino Uno R3|
|---|---|
|VIN|Alimentación compatible con el módulo|
|GND|GND|
|SDA|A4|
|SCL|A5|
|INT|Sin conectar inicialmente|

El MAX30102 comparte el bus I²C con la pantalla y los ADS1115.

Importante: verifica el regulador y los conversores de nivel de tu placa MAX30102. No todos los módulos económicos admiten conexión directa a 5 V. Si el módulo utiliza lógica de 3.3 V, coloca un conversor bidireccional de niveles para I²C.

wiring and heart-rate code · FlashReady

+1

## 6. Tabla de conexión de la pantalla LCD 20x4

|LCD 20x4 I²C|Arduino Uno R3|
|---|---|
|VCC|5V|
|GND|GND|
|SDA|A4|
|SCL|A5|

Dirección I²C habitual: `0x27` o `0x3F`. Debes comprobarla con un escáner I²C.

## 7. Tabla de conexión de LEDs indicadores

|LED|Ánodo (+) mediante resistencia|Cátodo (-)|
|---|---|---|
|Verde|D8 mediante 220 Ω|GND|
|Amarillo|D9 mediante 220 Ω|GND|
|Rojo|D10 mediante 220 Ω|GND|

Funcionamiento:

|Estado|LED|
|---|---|
|Condiciones normales|Verde|
|Nivel de advertencia|Amarillo|
|Nivel de peligro|Rojo|

## 8. Tabla de conexión del buzzer

Recomiendo utilizar un buzzer activo de 5 V con transistor de manejo.

|Componente|Conexión|
|---|---|
|Arduino D11|Resistencia 1 kΩ a base del transistor|
|Emisor del transistor NPN|GND|
|Colector del transistor|Terminal negativo del buzzer|
|Terminal positivo del buzzer|Alimentación de 5 V|
|GND de fuente|GND Arduino|

Esto evita exigir demasiada corriente a un pin del Arduino.

## 9. Tabla de conexión del sensor CO₂

Aquí utilizaremos un sensor NDIR con comunicación UART.

|MH-Z19|Arduino Uno R3|
|---|---|
|Vin|5V regulados|
|GND|GND|
|TX|D2|
|RX|D3 mediante adaptación de nivel si es necesaria|

El MH-Z19C estándar tiene versiones de hasta 5000 ppm, por lo que no sirve para medir tu límite de 30 000 ppm. Compra una versión NDIR con rango de 0–50 000 ppm o superior, verificando su ficha técnica.

## 10. Tabla general de alimentación

No recomiendo alimentar todos los sensores desde el pin 5V del Arduino.

|Componente|Alimentación|
|---|---|
|Arduino Uno R3|USB o alimentación apropiada|
|LCD 20x4|5 V|
|ADS1115 #1|5 V|
|ADS1115 #2|5 V|
|MAX30102|Según módulo|
|MAX6675|Según módulo|
|DS18B20|5 V|
|Sensor CO₂|Según ficha técnica|
|Sensores electroquímicos|Fuente y acondicionamiento especificados|
|Sensor combustible|Según fabricante|
|Buzzer|Fuente de 5 V mediante driver|

Todos los circuitos deben compartir una referencia GND compatible, utilizando alimentación regulada y separando las líneas de potencia de las señales sensibles.

# 11. Tabla maestra de conexiones

Esta es la tabla que puedes utilizar como guía al momento de armar tu prototipo.

|N.º|Componente|Pin del componente|Pin Arduino|
|---|---|---|---|
|1|ADS1115 #1|SDA|A4|
|2|ADS1115 #1|SCL|A5|
|3|ADS1115 #1|A0|O₂|
|4|ADS1115 #1|A1|CO|
|5|ADS1115 #1|A2|H₂S|
|6|ADS1115 #1|A3|Combustible|
|7|ADS1115 #2|SDA|A4|
|8|ADS1115 #2|SCL|A5|
|9|ADS1115 #2|A0|NO₂|
|10|Sensor CO₂|TX|D2|
|11|Sensor CO₂|RX|D3|
|12|MAX6675|CS|D4|
|13|MAX6675|SCK|D13|
|14|MAX6675|SO|D12|
|15|DS18B20|DATA|D7|
|16|MAX30102|SDA|A4|
|17|MAX30102|SCL|A5|
|18|LCD 20x4|SDA|A4|
|19|LCD 20x4|SCL|A5|
|20|LED verde|Ánodo|D8|
|21|LED amarillo|Ánodo|D9|
|22|LED rojo|Ánodo|D10|
|23|Buzzer|Control transistor|D11|

# 12. Lista definitiva de materiales para comprar

Lista de compra

0/25 adquiridos

Arduino Uno R3

1

Módulo de oxígeno electroquímico O₂ con transmisor

1

Módulo de CO electroquímico con transmisor

1

Módulo de H₂S electroquímico con transmisor

1

Detector de gases combustibles 0–100 % LEL

1

Sensor NDIR CO₂ de 0–50 000 ppm o superior

1

Módulo de NO₂ electroquímico con transmisor

1

Módulos de acondicionamiento electroquímico

Según sensores

ADS1115 de 16 bits

2

Termocupla tipo K

1

Módulo MAX6675

1

DS18B20

1

Resistencia 4.7 kΩ

1

MAX30102

1

LCD 20x4 I²C

1

LED verde

1

LED amarillo

1

LED rojo

1

Resistencias 220 Ω

3

Buzzer activo 5 V

1

Transistor NPN y resistencia de base

1 conjunto

Conversores de nivel lógico

Según módulos

Fuente regulada y protecciones

1 conjunto

Protoboard y cables Dupont

1 conjunto

Caja protectora y conectores

1 conjunto

Copiar lista de compra

## 13. Recomendación importante para tu proyecto

Antes de construirlo, hay tres aspectos fundamentales:

1. Los sensores de gases deben tener calibración individual y compensación de temperatura cuando corresponda.
    
2. Los valores de peligro deben activar alarmas independientes y no depender exclusivamente del Arduino.
    
3. Este prototipo no debe utilizarse como único equipo de protección para ingresar a espacios confinados o ambientes industriales peligrosos.
    

Para referencia técnica, puedes consultar el [diseño CN0396 de Analog Devices](https://www.analog.com/en/resources/reference-designs/circuits-from-the-lab/CN0396.html?utm_source=chatgpt.com) .

El siguiente paso que recomiendo es preparar el diagrama eléctrico completo y el código Arduino IDE, incluyendo lectura de los seis gases, temperatura, BPM, pantalla LCD y alarmas. Así podrás pasar de las tablas de conexiones al montaje real sin improvisar los cables.