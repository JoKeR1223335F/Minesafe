# 06. Fuentes y trazabilidad

**Consulta: 08/12/2026.** Se consultaron directamente páginas oficiales de fabricantes y documentación técnica. Las prestaciones comerciales indicadas corresponden a las familias/variantes descritas; la selección final requiere una lista de materiales y condiciones del emplazamiento.

## Fuentes externas

### F01. Shougang

- [Shougang Hierro Perú — Nuestra empresa](https://www.shougang.com.pe/empresa.htm).
- Evidencia: explotación por **tajo abierto**, áreas Mina, San Nicolás y San Juan.
- Uso: corregir el escenario físico del documento académico antes de dimensionar infraestructura subterránea.

### F02. Becker smartcom

- [smartcom Overview](https://www.becker-mining.com/en/smartcomr-overview).
- Evidencia: familias VHF/UHF/LTE y posibilidad de módems narrowband a **9.600 bit/s**.
- Uso: distinguir distribución RF, acceso de datos y capacidad del canal.

### F03. Becker smartsense

- [Atmospheric and Environmental Monitoring](https://www.becker-mining.com/en/smartsense).
- Evidencia: SSFM-100 hasta cuatro gases; SSSG modular; MCU-100 con Modbus RTU/RS-485, fibra y opciones IP; interfaces de integración y registros de calibración.
- Uso: referencias de instrumentos/gateways reales. Verificar módulos y gases concretos en cotización.

### F04. Becker RNG-CMI

- [RNG-CMI VHF Cable Modem Interface](https://www.becker-mining.com/en/products/rng-cmi-vhf-cable-modem-interface).
- [Ficha RNG-CMI Rev G](https://www.becker-mining.com/sites/default/files/2024-01/RNG-CMI%20Rev%20G.pdf).
- Evidencia leída en la página: interfaz con RNG-AMP/RNG-AMPS; funcionamiento conjunto con CMTSI; traslación de canal de 6,4 MHz/64 QAM; alimentación 12 Vdc.
- Uso: explicar por qué no basta conectar un cable módem genérico a cualquier red leaky feeder. El PDF se ofrece como referencia descargable del fabricante.

### F05. Becker RNG-H

- [RNG-H 8-Channel Head End](https://www.becker-mining.com/en/products/rng-h-8-channel-head-end).
- Evidencia: cabecera para smartcom 150/150IS; inyección 12 Vdc; LF 75 Ω y puertos Rx/Tx 50 Ω.

### F06. Becker RNG-350

- [RNG-350 VHF Leaky Feeder Cable](https://www.becker-mining.com/en/products/rng-350-vhf-leaky-feeder-cable).
- Evidencia: 75 ±3 Ω; atenuación ≤15 dB/350 m a 175 MHz y 20 °C; cobertura y separación de amplificadores expresadas como máximos del sistema.
- Uso: presupuesto RF ilustrativo, no regla universal de separación.

### F07. Becker RNG-AMP

- [RNG-AMP VHF Diagnostic Line Amplifier](https://www.becker-mining.com/en/products/rng-amp-vhf-diagnostic-line-amplifier).
- Evidencia: compensación de pérdidas, AGC/diagnóstico, alimentación 5,5–36 Vdc y separación publicitada hasta 500 m.

### F08. Ramificación y alimentación

- [RNG-SP2 VHF Two-Way Splitter](https://www.becker-mining.com/en/products/rng-sp2-vhf-two-way-splitter).
- [RNG-DPC VHF Power Coupler](https://www.becker-mining.com/en/products/rng-dpc-vhf-power-coupler).
- [RNG-TER VHF Termination](https://www.becker-mining.com/en/products/rng-ter-vhf-termination).
- El [resumen smartcom](https://www.becker-mining.com/en/smartcomr-overview) también presenta RNG-SP3.
- Evidencia: división RF, selección de paso/bloqueo DC y terminación de 75 Ω.

### F09. Módem de datos UHF

- [SSFM-100-UHF Wireless Modem](https://www.becker-mining.com/en/products/ssfm-100-uhf-wireless-modem).
- Evidencia: familia smartcom 450, banda indicada 450–480 MHz y variantes; interfaces RS-232/422/485, DB9, opción USB.
- Uso: ejemplo de módem real para telemetría serial. La distancia comercial descrita en la página no se ha usado como garantía de alcance dentro de túneles.

### F10. Strata DigitalBRIDGE Plus

- [DigitalBRIDGE Plus+ VHF Leaky Feeder](https://www.strataworldwide.com/mining/strata-connect-mining/digitalbridge-plus-mining).
- [Folleto oficial enlazado por el fabricante](https://www.strataworldwide.com/web/productsheets/Strata_DigitalBridgePlus-US-25_Web.pdf).
- Evidencia leída en la página: incorporación de Ethernet/PoE a una red VHF, Wi-Fi mediante AP y telemetría de sensores/PLC.
- Uso: candidato de modernización de una red existente. No se atribuye una tasa útil numérica que no se haya verificado para la configuración.

### F11. Strata DigitalBRIDGE

- [DigitalBRIDGE Communications & Power-over-Ethernet](https://www.strataworldwide.com/mining/strata-connect-mining/digitalbridge-mining).
- [Strata Worldwide — presencia global](https://www.strataworldwide.com/).
- Evidencia: extensión de fibra mediante coaxial Ethernet/PoE; presencia de **Almax** como distribuidor en Perú en la página principal.
- Uso: distinguir DigitalBRIDGE de DigitalBRIDGE Plus+ y localizar un canal comercial de consulta.

### F12. Moxa MGate

- [MGate MB3170-G2/MB3270-G2/MB3470-G2](https://www.moxa.com/en/products/industrial-edge-connectivity/protocol-gateways/modbus-tcp-gateways/mgate-mb3170-g2-mb3270-g2-mb3470-g2-series).
- [MGate MB3170/MB3270, primera generación](https://www.moxa.com/en/products/industrial-edge-connectivity/protocol-gateways/modbus-tcp-gateways/mgate-mb3170-mb3270-series).
- Evidencia: conversión Modbus RTU/ASCII/TCP, 1/2/4 puertos en G2, aislamiento en variantes `-I`; primera generación marcada NRND con reemplazo G2.
- Uso: adaptación Modbus de instrumento a red IP; no se presenta como radio ni publicador MQTT incorporado.

### F13. Moxa NPort

- [NPort 5100 Series](https://www.moxa.com/en/products/industrial-edge-connectivity/serial-device-servers/general-device-servers/nport-5100-series).
- Evidencia: NPort 5150 admite RS-232/422/485 y modos TCP/UDP/Real COM.
- Uso: transporte serial a software de adquisición. No realiza por sí solo interpretación de gases.

### F14. Moxa ioLogik

- [ioLogik E1200 Series](https://www.moxa.com/en/products/industrial-edge-connectivity/controllers-and-ios/universal-controllers-and-i-os/iologik-e1200-series).
- Evidencia: E1240 con ocho entradas analógicas, rangos de corriente/tensión, Modbus TCP y muestreo compartido de 12 muestras/s por módulo.
- Uso: adquisición de transmisores analógicos y dimensionamiento por canal.

### F15. Machine learning

- [HistGradientBoostingClassifier](https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.HistGradientBoostingClassifier.html).
- [HistGradientBoostingRegressor](https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.HistGradientBoostingRegressor.html).
- [IsolationForest](https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.IsolationForest.html).
- Uso: capacidades, parámetros, manejo de datos faltantes, regresión y puntuación de anomalías. Que el algoritmo admita NaN no sustituye el control de calidad del instrumento.

### F16. Validación temporal

- [TimeSeriesSplit](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html).
- Uso: separación temporal y `gap`. Para un panel de múltiples sensores, aplicar cortes por timestamp global; no usar ciegamente índices ordenados primero por sensor.

### F17. Calibración probabilística

- [Probability calibration](https://scikit-learn.org/stable/modules/calibration.html).
- Uso: curvas de calibración, separación de datos para el calibrador y métricas probabilísticas. Brier score combina calibración y capacidad discriminativa; debe acompañarse de curvas.

### F18. MQTT

- [OASIS MQTT 3.1.1](https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/os/mqtt-v3.1.1-os.html).
- Uso: QoS 0/1, PUBACK, retained, sesiones y entrega. La confirmación del protocolo no es confirmación de una transacción SQL.

### F19. Regresión por procesos gaussianos

- [scikit-learn — Gaussian Processes](https://scikit-learn.org/stable/modules/gaussian_process.html).
- Uso: `GaussianProcessRegressor`, media/desviación predictiva, Matérn/RBF, `alpha`, `WhiteKernel`, optimización y limitaciones de la implementación exacta.
- La guía remite a Rasmussen y Williams, *Gaussian Processes for Machine Learning*, para la formulación y el coste de la inferencia exacta. El cálculo de memoria para 777.600 filas es una estimación propia `8 × n²`, no un benchmark.

### F20. K-means

- [scikit-learn — KMeans](https://scikit-learn.org/stable/modules/generated/sklearn.cluster.KMeans.html).
- Uso: centroides, distancias, inicializaciones, mínimos locales y alternativa MiniBatchKMeans para volumen grande.
- La página enlaza demostraciones de sus supuestos y selección por silhouette. Ninguna de esas métricas acredita identificación mineralógica.

### F21. Gases de voladura

- [NIOSH — Mining Topic: Blasting and Explosives, archivo oficial](https://archive.cdc.gov/www_cdc_gov/niosh/mining/topics/Explosives.html).
- Evidencia: CO y óxidos de nitrógeno producidos por detonación; transporte y efectos de las condiciones de la operación.
- Uso: evitar atribuir automáticamente los gases a la roca. Página archivada, revisada en 2017; no se usa como norma vigente. La ruta actual consultada devolvió 404.

### F22. Múltiples fuentes de H₂S

- [OSHA — Hydrogen Sulfide](https://www.osha.gov/hydrogen-sulfide).
- Evidencia: presencia en minería y otras industrias, aguas, pozos y otros ambientes.
- Uso: H₂S no es una etiqueta exclusiva de mineral; esta fuente no establece una relación específica con hierro o pirita.

### F23. Identificación mineralógica

- [USGS — Research Mineralogy: X-ray Diffraction Lab](https://www.usgs.gov/centers/geology-energy-and-minerals-science-center/science/research-mineralogy-x-ray-diffraction).
- Evidencia: XRD, XRF, técnicas complementarias y mineralogía cuantitativa mediante refinamiento Rietveld.
- Uso: diseñar referencias independientes de fase mineral y composición para evaluar asociaciones con gases.

### F24. Hematita y minerales de hierro

- [USGS — Hematite](https://pubs.usgs.gov/sir/2017/5118/elements/Hematite/Hmtt_txt.html).
- Evidencia: hematita como óxido de hierro Fe₂O₃ y explotación como mineral de Fe junto con magnetita.
- Uso: precisar el material objetivo. No aporta una firma gaseosa para identificarlo; la falta de especificidad de los canales del proyecto es una conclusión de esta evaluación.

## Fuentes locales principales

Rutas relativas a la raíz del proyecto:

| Archivo | Evidencia utilizada |
|---|---|
| `PROYECTO CLOUD (3).docx` | Alcance, red propuesta, carga y tablas; se extrajo el texto XML del documento |
| `README.md:70-147` | Resumen histórico del desarrollo; contrastado con el código y reporte |
| `servicios/minesafe-ai/train.py:139-203,227-236` | Modelos, evaluación, particiones y parámetros |
| `servicios/minesafe-ai/features.py:36-47,86-140` | Regularización, variables y objetivos |
| `servicios/minesafe-ai/config.py:11-22` | Gases, umbrales, zonas y topic |
| `servicios/minesafe-ai/predictor.py:60-121,180-248` | Inferencia, confirmación, eventos y lectura SQL |
| `servicios/minesafe-ai/generate_history.py:119-135` | Correlaciones sintéticas, propagación y etiquetas |
| `servicios/minesafe-ai/reports/evaluation.json` | Métricas exactas de la copia revisada |
| `servicios/minesafe-engine/rules_engine.py:34-59,96-169` | Topics, umbrales, IDs, SQL y ciclo de alertas |
| `servicios/minesafe-sim/simulator.py:100-175,178-195` | Payloads, intervalos y QoS configurable |
| `Proteus/Practico/Detector-Gases-MQTT/models/telemetry.py` | Unidades, validación y prioridad SENSOR_FAULT |
| `Proteus/Practico/Detector-Gases-MQTT/services/serial_service.py` | NDJSON, ID de mensaje y timeout |
| `Proteus/Practico/Detector-Gases-MQTT/services/mqtt_publisher.py` | QoS 1, PUBACK, alertas y Last Will |
| `Proteus/Practico/Detector-Gases-MQTT/database/{schema.sql,connection.py}` | Tabla práctica y deduplicación condicionada a tiempo/ID |
| `Proteus/Practico/Detector-Gases-MQTT/firmware/proteus_mqtt/detector_proteus.ino` | Muestras sintéticas, MQTT nativo y periodo |
| `Proteus/Practico/Detector-Gases-MQTT/docs/REVISION.md` | Alcance de la prueba anterior y montaje pendiente |
| `Proteus/Practico/Detector-Gases-MQTT/logs/{proteus_verified_report.json,serial_validation.json}` | Evidencias previas de MQTT y serial |
| `Proteus/Practico/Construccion de Detectopr de Gases/Construccion Fisica/{Componentes.md,Tabla de conexiones.md}` | Componentes, pines y umbrales documentados |
| `Proteus/Practico/Construccion de Detectopr de Gases/Construccion Logica/{Formato de Mensaje.md,programa/Programa.md}` | Contrato original y selección contradictoria de CO₂ |
| `Simulacion-Arduino(velxio)/ia/minesafe-wearable.ino` | Contrato ampliado, límites y conectividad |
| `minesafe-infra/stacks/50-iot/main.tf:56-104` | Topics admitidos en IoT Core/Kinesis y permisos |
| `servicios/minesafe-ai/data/history.csv` | Dataset sintético de 777.600 filas, 12 sensores y 45 días |
| `servicios/minesafe-engine/db/init.sql` | Ubicación actual de wearables y ausencia de contexto geológico/operacional detallado |
| `comun/experimentos/evaluar_gpr_kmeans.py` | Protocolo ejecutable del piloto GPR y K-means |
| `comun/experimentos/resultado_gpr_kmeans.json` | Resultados, semilla, particiones, versiones y huella del dataset del piloto |

## Cómo interpretar la evidencia

- **Código/SQL:** acredita una implementación o intención ejecutable, no su despliegue.
- **Reporte guardado:** resultado de una ejecución previa conservada en el proyecto.
- **Prueba ejecutada en esta revisión:** se identifica en el documento 07.
- **Ficha oficial:** prestación declarada para el producto; no medición del emplazamiento.
- **Propuesta:** diseño de esta carpeta que todavía requiere implementación.
