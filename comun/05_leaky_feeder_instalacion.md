# 05. Leaky feeder: equipos, adaptadores e instalación real

**Investigación de fichas oficiales consultadas el 08/12/2026.** Los modelos siguientes son referencias para ingeniería y cotización; la compatibilidad del conjunto depende de la red instalada y de sus variantes.

## 1. Primero, definir dónde se instala

Shougang describe su explotación de Marcona como **tajo abierto** [F01](06_fuentes.md#f01-shougang). No se encontró en los archivos un inventario de red leaky feeder existente, plano de galerías, longitud, frecuencia, fabricante o mediciones RF.

Para el proyecto:

- identificar el túnel, galería, corredor o zona confinada donde se requiere cobertura;
- indicar si se reutiliza infraestructura o se diseña un escenario académico;
- usar la red de superficie apropiada para las áreas abiertas y reservar el diseño de cable radiante al tramo que lo necesita.

Esto determina metraje, posición de sensores, potencia, propagación y presupuesto. La escala de 1.200 trabajadores no permite deducir por sí sola cuántos metros de cable ni cuántos amplificadores comprar.

## 2. Qué es y qué equipo hace falta

El leaky feeder es un **cable coaxial radiante** que distribuye señales RF a lo largo de una ruta. La instalación completa puede incluir:

```text
Sala técnica
  servidor edge + broker MQTT + almacenamiento
                  │ Ethernet
  gateway / equipo de datos de cabecera
                  │
  cabecera RF + repetidores + acoplamiento de alimentación
                  │
  coaxial radiante ─ amplificador ─ divisor ─ ramal ─ terminación
                  │
        equipo de datos compatible
                  │
       sensor / gateway / punto Wi-Fi
```

Hay **dos interfaces distintas**:

1. **Adaptación del instrumento:** TTL, RS-232, RS-485/Modbus, 4–20 mA o Ethernet.
2. **Acceso a la red leaky feeder:** radio/módem RF compatible o sistema de banda ancha sobre coaxial.

Un adaptador USB–RS485 resuelve la primera interfaz. No realiza modulación RF. Un adaptador de conector SMA/BNC/N tampoco convierte frecuencia, impedancia o protocolo.

## 3. Arquitecturas posibles y su aplicación

### A. Red VHF/UHF de banda estrecha existente

```text
Detector fijo con RS-485/Modbus
    → interfaz/módem de telemetría compatible
    → RF en la banda de la red
    → cable radiante + amplificadores + cabecera
    → módem base
    → gateway que interpreta registros
    → MQTT JSON → edge
```

Adecuada para un número limitado de estaciones, variables compactas y eventos priorizados. El enlace puede transportar registros Modbus o tramas seriales, sin ofrecer IP transparente.

La familia smartcom documenta conexiones de datos de banda estrecha de **9.600 bit/s** [F02](06_fuentes.md#f02-becker-smartcom). No debe dimensionarse el sistema completo de 1.200 wearables como si todos dispusieran de esa capacidad individual.

### B. Banda ancha sobre leaky feeder

```text
Wearable con interfaz inalámbrica compatible → AP Wi-Fi industrial
                                                │ Ethernet
Detector fijo → Modbus/Ethernet o gateway ────────┤
                                                ↓
          nodo Ethernet sobre leaky feeder
                      ⇅
          cabecera de datos compatible
                      │ Ethernet
             edge → MQTT/Timescale/IA
```

Aquí MQTT puede circular sobre IP. El wearable Wi-Fi se conecta al **AP**; no directamente al coaxial VHF. El AP necesita su cobertura propia.

Dos familias investigadas:

- **Strata DigitalBRIDGE Plus+**: incorpora Ethernet y puntos PoE a una red VHF leaky feeder, con usos de telemetría, Wi-Fi y vídeo [F10](06_fuentes.md#f10-strata-digitalbridge-plus).
- **Becker RNG-CMI + CMTSI + sistema CMTS/cable módem compatible**: adapta el canal de datos a las bandas de paso de smartcom 150 con RNG-AMP/RNG-AMPS [F04](06_fuentes.md#f04-becker-rng-cmi).

Se selecciona un diseño integral. No está demostrada la interoperabilidad entre nodos Strata y componentes activos Becker. El ancho de banda útil de cada solución debe cotizarse y probarse para la topología concreta.

### C. Backbone de fibra con cobertura local

Para una instalación nueva, evaluar fibra/Ethernet industrial con AP y gateways en los puntos necesarios. Puede coexistir con leaky feeder de voz. **DigitalBRIDGE sin “Plus+”** es una familia de extensión Ethernet/PoE sobre coaxial; no debe confundirse con el producto de adaptación a VHF [F11](06_fuentes.md#f11-strata-digitalbridge).

## 4. Equipos concretos investigados

| Equipo / familia | Función confirmada en fuente oficial | Encaje y condición |
|---|---|---|
| **Becker RNG-H** | Cabecera smartcom 150/150IS, interfaz de estación base, inyección 12 Vdc | No es por sí sola un broker ni un módem Ethernet; puertos LF de 75 Ω y Rx/Tx de 50 Ω [F05] |
| **Becker RNG-350** | Cable radiante VHF de 75 ±3 Ω | Ficha: atenuación ≤15 dB/350 m a 175 MHz y 20 °C; no aplicar ese dato a cualquier frecuencia [F06] |
| **Becker RNG-AMP** | Amplificador VHF con diagnóstico, AGC y soporte de red de datos del sistema | Alimentación indicada 5,5–36 Vdc; separación publicitada hasta 500 m, sujeta a diseño [F07] |
| **Becker RNG-SP2 / RNG-SP3** | División de ramales; selección de paso/bloqueo DC y terminación | Familia de 75 Ω; comprobar pérdidas y alimentación de cada rama [F08] |
| **Becker RNG-DPC** | Acoplador de alimentación DC sobre la red | No es PoE Ethernet; dimensionar caída de tensión y sectores [F08] |
| **Becker RNG-TER** | Terminación de ramales para evitar reflexiones | 75 Ω, familia VHF; no usar una terminación elegida solo por conector [F08] |
| **Becker RNG-CMI** | Interfaz entre red RNG-AMP y cable módem; traslación de frecuencia junto con CMTSI | Canal publicado de 6,4 MHz, 64 QAM; esto no es una tasa útil garantizada [F04] |
| **Becker SSFM-100-UHF Wireless Modem** | Radio de datos serial; RS-232/422/485, DB9; banda indicada 450–480 MHz y otras variantes | Referencia UHF, no compatible por defecto con smartcom 150 VHF; validar canales, radio base y acceso múltiple [F09] |
| **Becker SSFM-100 / SSSG-100** | Monitoreo fijo: SSFM hasta cuatro gases; SSSG admite expansión modular | Para seis gases hay que seleccionar módulos compatibles; no asumir que un SSFM solo cubre los seis [F03] |
| **Becker MCU-100** | Comunicación Modbus RTU RS-485/fibra y opciones Ethernet/Wi-Fi/LTE | Gateway del ecosistema; su presencia no demuestra enlace RF leaky feeder por sí sola [F03] |
| **Strata DigitalBRIDGE Plus+** | Ethernet y dispositivos PoE sobre infraestructura VHF leaky feeder | Solicitar ingeniería de adaptación, nodos, cabecera y capacidad útil [F10] |
| **Moxa MGate MB3170-G2 / MB3270-G2 / MB3470-G2** | Modbus serial ↔ Modbus TCP; variantes de 1/2/4 puertos; modelos `-I` con aislamiento serial | Adaptación del instrumento a una red IP; MQTT se implementa en otro servicio/gateway [F12] |
| **Moxa NPort 5150** | Servidor serial RS-232/422/485 ↔ TCP/UDP/puerto COM virtual | Útil para transportar serial/NDJSON a un servicio Python; no interpreta gases ni aporta radio RF [F13] |
| **Moxa ioLogik E1240** | Ocho entradas analógicas, 0–10 V y 0/4–20 mA, consulta por Modbus TCP | Para transmisores analógicos; el edge convierte escala y publica JSON [F14] |

Los identificadores [Fxx] se desarrollan en [06_fuentes.md](06_fuentes.md).

**Detalle de vigencia:** la página de MGate MB3170/MB3270 de primera generación marca **NRND**, no recomendado para diseños nuevos, y remite a G2. Para una nueva cotización usar la familia G2 y confirmar el SKU exacto.

La ficha E1240 especifica 12 muestras/s **por módulo**, compartidas por los canales activados: con seis canales son aproximadamente 2 muestras/s por canal. No confundirlo con doce por canal ni con el tiempo de respuesta del detector de gas.

## 5. Qué adaptador necesita cada tipo de salida

| Salida del equipo | Adaptación hasta el gateway | Conexión posterior |
|---|---|---|
| UART TTL 5 V/3,3 V del prototipo | Conversor de nivel; si el destino es RS-232 o RS-485, transceptor específico con aislamiento cuando corresponda | Módem serial compatible o servidor serial |
| USB de Arduino, laboratorio | USB directo al PC y PySerial | MQTT del PC |
| RS-232 | Cable/pinout y aislamiento adecuados | NPort o módem serial de la red |
| RS-485 con Modbus RTU | Gateway Modbus, por ejemplo MGate G2, o MCU compatible | Ethernet sobre backbone de datos |
| RS-485 con protocolo propietario | Gateway/driver que implemente ese protocolo | No asumir que MGate traduce cualquier protocolo no Modbus |
| 4–20 mA / 0–10 V | Entrada industrial compatible, por ejemplo E1240; alimentación de lazo y barreras según diseño | Modbus TCP → edge → MQTT |
| Ethernet/Modbus TCP | Switch industrial y lector Modbus del edge | Red IP, local o sobre leaky feeder de banda ancha |
| Ethernet/MQTT | Acceso IP y configuración del broker | MQTT sobre TLS según red |
| Bluetooth de detector portátil | Gateway/AP/app y API del fabricante | Red IP del gateway |
| Wi-Fi de wearable | AP industrial compatible | Ethernet/PoE del nodo de datos |

Un detector comercial puede tener Bluetooth solo para configuración o descarga. Comprobar que expone **telemetría continua**, formato, permisos de API, latencia y operación sin nube del fabricante.

Las conexiones a RS-485 requieren topología, polaridad, terminaciones y polarización según la documentación de equipos y longitud. No sustituir el acondicionamiento analógico por un simple adaptador de comunicaciones.

## 6. Capacidad: cálculo para MineSafe

Frecuencia actual del simulador:

```text
R = 1200/10 + 100/15 = 126,67 mensajes/s
```

Supuesto ilustrativo: **800 bytes de payload por mensaje**. Medir el tamaño compacto real del contrato elegido; no es un valor fijo ni incluye todas las cabeceras.

| Escenario | Mensajes/s | Solo payload |
|---|---:|---:|
| 1.200 wearables a 10 s + 100 fijos a 15 s | 126,67 | 0,811 Mbit/s |
| Proyección de 260 mensajes/s | 260 | 1,664 Mbit/s |
| 1.200 wearables a 2 s + 100 fijos a 15 s | 606,67 | 3,883 Mbit/s |
| Solo 100 fijos a 15 s | 6,67 | 42,7 kbit/s |

Hay que añadir MQTT, TCP/IP, TLS, ACK, retransmisiones, contención y ráfagas de alarmas. Un margen inicial de diseño de 2–3 veces el payload puede orientar una cotización IP, pero la aceptación debe basarse en capacidad y latencia medidas.

Incluso los 100 sensores fijos de este ejemplo exceden un canal de 9,6 kbit/s. El enlace corporativo de 100 Mbit/s no elimina un cuello de botella de radio.

Para banda estrecha:

- transmitir campos compactos/registros y reconstruir el JSON en el gateway;
- programar acceso/polling para evitar colisiones;
- enviar eventos prioritarios y agregados conservando máximos/mínimos;
- guardar detalle local y recuperar posteriormente;
- dimensionar número de estaciones y tiempo de actualización por canal.

La alarma local debe seguir funcionando al desconectar cualquier enlace.

## 7. Lista de materiales para solicitar cotización

No se encontraron precios públicos verificables de un sistema completo en las fichas revisadas. Solicitar precios por SKU, instalación, integración, pruebas, repuestos y mantenimiento.

| Partida | Cantidad a definir | Criterio |
|---|---|---|
| Detectores personales con telemetría | Por trabajador simultáneamente equipado + reserva | Gases, rango, autonomía e interfaz realmente disponible |
| Estaciones fijas multigás | Según estudio de ventilación y fuentes de emisión | No equivale a un equipo por cada gas si se elige modular |
| Gateway de adquisición | Por concentración de equipos/topología | Puertos, protocolos, buffer local y reloj |
| Cabecera RF y equipos de base | Por sistema/zona diseñada | Banda y canalización de voz/datos |
| Cabecera/nodos de banda ancha o módems seriales | Según arquitectura A o B | Capacidad útil, no mezclar opciones de forma implícita |
| Coaxial radiante y jumpers | Metraje de ruta + reserva de montaje definida | Banda, impedancia, atenuación y envolvente |
| Amplificadores | Según presupuesto RF y de potencia por tramo | Pérdidas de cable, divisores y margen |
| Divisores/acopladores | Según ramificaciones y fuentes | RF y paso de DC |
| Terminaciones | Una por extremo que lo requiera | Modelo e impedancia del sistema |
| AP/switches industriales | Según cobertura de wearables y puntos Ethernet | PoE, ambiente y movilidad |
| Adaptadores de instrumento | Según la tabla anterior | Modbus/serial/analógico; no son siempre necesarios todos |
| Fuentes, UPS y baterías | Por sector alimentado | Autonomía y corriente de arranque |
| Envolventes, soportes, prensaestopas, tierra y protección | Según emplazamiento | Agua, polvo, corrosión, impactos y requisitos del área |
| Servidor edge/almacenamiento | Dimensionado por carga y redundancia | Servicios, retención, inferencia y recuperación |
| Instrumentación de aceptación | Propia o del instalador | Analizador RF/cable, potencia, tráfico y calibración |

La página oficial de Strata lista **Almax** como distribuidor en Perú [F11]. Es una vía de contacto para confirmar oferta local, no evidencia de stock, precio o representación de cada producto concreto.

## 8. Secuencia de instalación real

### Paso 1 — Levantamiento

Reunir plano de rutas, frentes, cruces, ventilación, energía, agua/polvo, distancias, usuarios simultáneos, área de cobertura y red existente. Inventariar fabricantes, bandas, impedancias, amplificadores y frecuencias asignadas al sitio.

En Perú, la banda y habilitación del sistema se definen para ese emplazamiento. La conformidad FCC citada por una ficha estadounidense no asigna frecuencias de uso local.

### Paso 2 — Ingeniería de detalle

- Elegir una familia de red y interfaces de cada sensor.
- Calcular pérdidas por tramo: cable + conectores + divisores + acoplamiento + margen.
- Ajustar ganancia/AGC y presupuesto de subida/bajada según fabricante.
- Calcular caída de tensión y corriente disponible en cada sector.
- Dimensionar autonomía: energía útil de batería en Wh respecto a carga W, eficiencia, degradación y tiempo requerido.
- Definir cobertura de AP/radio y precisión del subsistema de ubicación.
- Especificar la aprobación del conjunto para el ambiente de instalación; IP66, marcado CE o una aprobación de cable no son equivalentes entre sí.

Ejemplo de magnitud: con el dato de RNG-350, 350 m presentan hasta 15 dB de atenuación a 175 MHz/20 °C. Un divisor y sus conexiones consumen margen adicional. La frase comercial “hasta 500 m entre amplificadores” no fija la separación universal para cualquier ramal.

### Paso 3 — Ensayo de banco

Antes del tendido, probar una cabecera, un segmento, un nodo de datos y el instrumento real. Verificar lectura, unidades, timestamp, alarmas, pérdida/reconexión e ingreso al edge. Validar el mapa Modbus o API del modelo adquirido.

### Paso 4 — Montaje

Instalar soportes, cable, empalmes, amplificadores, derivaciones y terminaciones conforme al manual del sistema. Respetar radio de curvatura, esfuerzo de tracción, separación de potencia, protección mecánica y puesta a tierra. Colocar alimentación y UPS por sectores calculados y documentar los puntos en planos.

La conexión de 50/75 Ω y cualquier inyección DC se realiza en los puertos/interfases diseñados para ello, no mediante una cadena de adaptadores genéricos.

### Paso 5 — Instrumentación

Situar sensores según fuentes de emisión, zona de respiración, mezcla y corriente de aire, no solo según densidad del gas. Verificar alimentación, rango, respuesta, diagnósticos y calibración con procedimientos y accesorios del fabricante.

Para seis gases, identificar qué tecnología y módulos se compraron realmente. Un porcentaje de combustible no es identificación química del gas.

### Paso 6 — Software de adquisición

Configurar identidad, reloj, unidades, zona, calidad, política de reglas y retransmisión. Habilitar cola persistente, autenticación del equipo, cifrado donde corresponda y servicios locales de consulta/alarma.

### Paso 7 — Aceptación en el emplazamiento

Medir cobertura en extremos, cruces y zonas con vehículos; pérdida de mensajes, tiempo de actualización y latencia bajo carga nominal y ráfaga. Probar cortes de energía, cable, red y reinicio de gateway con recuperación del histórico.

Registrar respuesta local del detector, entrega al edge y almacenamiento como tiempos diferentes. Las pruebas de enlace deben incluir la operación de voz prevista y la carga real de datos.

### Paso 8 — Operación

Mantener planos “as built”, inventario, versiones, copias de configuración, repuestos, calibraciones, revisión de baterías y comprobaciones periódicas de calidad RF. Añadir nueva galería exige recalcular potencia, pérdidas y carga, además de extender cable.

## 9. Recomendación para este proyecto

1. **Prototipo:** consolidar la ruta serial/MQTT y el contrato común con el detector práctico.
2. **Piloto físico:** seleccionar estación fija con interfaz documentada; por ejemplo, Modbus RTU → gateway Modbus TCP → edge. Obtener datos reales y compararlos con instrumento de referencia.
3. **Tramo con leaky feeder existente:** pedir al fabricante una adaptación de banda ancha si se mantiene la escala de telemetría; comparar con fibra disponible.
4. **Telemetría de banda estrecha:** usarla para un subconjunto dimensionado de estaciones/eventos, con un presupuesto de tráfico explícito.
5. **Wearables:** seleccionar dispositivo y gateway interoperables antes de comprar 1.200 unidades. El interfaz inalámbrico y su acceso al backbone son parte del diseño, no un accesorio añadido al final.
