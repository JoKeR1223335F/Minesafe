# Preguntas medias — MineSafe Cloud

**Severidad:** media. Son detalles de implementación y evidencias: interfaz, alertas, reportes, pruebas, presupuesto, backup, DNS/TLS y demo. Se preguntan para verificar que el proyecto no es solo documentación.

**Uso:** responder con el archivo, la ruta o la prueba concreta; evitar quedarse en “está implementado”.

**Total:** 52 preguntas (M01–M52).

---

## M01. ¿Cómo se arranca la demo y qué requisitos tiene?

**Por qué es probable:** es la forma más rápida de pedir una demostración reproducible.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`, líneas 3–24.

**Respuesta sugerida:** con Docker y Compose, 4 vCPU, 8 GB de RAM y 10 GB libres; `docker compose -f minesafe-infra/compose.yaml --profile demo up -d --build`. Abre `http://127.0.0.1:14211/inicio`; MQTT usa `11885` solo en loopback y PostgreSQL/FastAPI no se publican. El primer arranque entrena y guarda el modelo en un volumen; los siguientes lo reutilizan. No requiere Proteus ni cuenta Azure.

**Repregunta:** “¿Puedo cambiar el puerto?” — Sí, con `MINESAFE_WEB_PORT` y `MINESAFE_WEB_ORIGINS`; hay que ajustar CORS y el firewall de la red privada. No se deben pisar `8000`, `4200` ni `1883`.

---

## M02. ¿Qué diferencia hay entre la demo y la flota Proteus?

**Por qué es probable:** ambas usan datos sintéticos y es fácil confundirlas.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`; Word §15.12.

**Respuesta sugerida:** la **demo** es un Compose autocontenido con 24 portátiles y tres fijos `DEMO-*`, pensado para arrancar sin Proteus. La **flota Proteus VSM** usa 28 identidades (`GAS-DETECTOR-001`, 24 `PROTEUS-VSM-*` y tres `PROTEUS-FIJO-*`) y un puente que fecha los 32 minutos del circuito. Ambas son sintéticas, pero tienen IDs, puertos y evidencia distintos. No se suman sus lecturas como una sola flota.

**Repregunta:** “¿Cuál es más realista?” — Ninguna es campo; Proteus conserva el montaje didáctico y la demo prioriza reproducibilidad. La comparación válida es funcional, no de precisión.

---

## M03. ¿Cómo se selecciona una zona y por qué el pin no la asigna?

**Por qué es probable:** el mapa es llamativo y puede inducir una asociación incorrecta.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`, líneas 30–35; Word §15.12.

**Respuesta sugerida:** la zona se toma del **registro del dispositivo** o del selector de la vista; un punto en el mapa no cambia la zona. Al abrir Ambiente, Historial o Reportes de IA, la consulta conserva la zona seleccionada y el backend filtra antes de paginar. Esto evita atribuir un gas a un frente solo porque el pin cayó cerca. La posición y la zona son datos distintos.

**Repregunta:** “¿Qué pasa si un dispositivo no tiene zona?” — Se muestra sin zona o se pide asignarla; no se inventa por proximidad. La IA exige zona registrada y falla con un motivo explícito si falta.

---

## M04. ¿Cómo se genera una captura por rango?

**Por qué es probable:** es una función concreta que demuestra que el frontend no es solo un dashboard.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`, líneas 30–32; Word §15.12.

**Respuesta sugerida:** en **Historial** se elige un rango; “Capturar estado” genera un HTML que conserva la última lectura disponible de cada dispositivo y los eventos recientes. El documento queda congelado, se puede imprimir a PDF y funciona sin conexión. No es una consulta viva: es una foto del rango elegido, con la zona y la fuente.

**Repregunta:** “¿Incluye todos los datos del rango?” — Conserva la última lectura por dispositivo y eventos recientes, no toda la serie. Para el histórico completo se usa la consulta o la exportación.

---

## M05. ¿Qué contiene el HTML de captura y qué no?

**Por qué es probable:** el jurado puede abrir el archivo y comparar con la pantalla.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`; código de captura en Angular.

**Respuesta sugerida:** contiene la zona, el rango, la última lectura por dispositivo, eventos recientes, fecha/hora y la foto si se añadió. **No** contiene credenciales, series completas ni datos que no estuvieran visibles. El HTML es autocontenido y no llama al backend; por eso sirve como evidencia, pero también significa que no se actualiza.

**Repregunta:** “¿Se puede falsificar?” — Como cualquier captura, sí; por eso se contrasta con la base y el reporte firmado o exportado. La captura es evidencia de estado, no una prueba criptográfica.

---

## M06. ¿Dónde se guarda la foto del incidente?

**Por qué es probable:** hay una función de foto y el jurado preguntará por privacidad y almacenamiento.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`, línea 32.

**Respuesta sugerida:** la foto se incorpora al documento **localmente**, con un límite de 5 MB (PNG, JPEG o WebP); **no se envía al servidor**. El HTML resultante puede guardarse o imprimirse. Eso reduce el riesgo de exponer imágenes, pero también implica que no hay respaldo central automático: si el archivo se pierde, se pierde la foto.

**Repregunta:** “¿Sirve como evidencia oficial?” — Es un apoyo visual; la evidencia formal requiere cadena de custodia y el informe del incidente. La foto local no sustituye el procedimiento.

---

## M07. ¿Cómo se distingue una evaluación de IA sin hallazgos de una situación registrada?

**Por qué es probable:** un reporte vacío puede parecer un fallo o una omisión.

**Evidencia:** `servicios/minesafe-backend/minesafe_api/ml/reports.py`; `vistas/MineSafe/src/app/features/reports/algorithm-results.ts`; Word §9.9; `comun/REQUISITOS_Y_ARRANQUE.md`.

**Respuesta sugerida:** el reporte separa **evaluaciones sin hallazgos** de **situaciones registradas** (cruce de umbral, `out_of_profile`, anomalía). Una evaluación sin hallazgos no es “normal para siempre”: es una ventana evaluada sin condición detectada. El reporte conserva dispositivo, zona, versión, hora y evidencia; si no hay evaluación válida, muestra “no disponible” con el motivo, no un cero. En la página de resultados, reglas, clasificador, regresión/GPR, K-means e Isolation Forest aparecen separados con una frase de qué hace cada uno y qué produce, el badge indica el origen del dispositivo y se advierte que el entrenamiento es sintético.

**Repregunta:** “¿Por qué a veces no hay pronóstico?” — Porque faltan 31 minutos cerrados, la zona cambió, el historial está desactualizado o el sensor es portátil. La inferencia exige un fijo y una ventana válida.

---

## M08. ¿Cómo se ve el cambio de K-means en la tabla?

**Por qué es probable:** es la evidencia visual más reciente y la más fácil de malinterpretar.

**Evidencia:** Word §15.12; `GET /api/ai/profile-history`; `comun/REQUISITOS_Y_ARRANQUE.md`, línea 35.

**Respuesta sugerida:** la tabla compara las últimas 12 evaluaciones del **mismo sensor, zona y versión**; muestra el grupo, las concentraciones antes/después y si se acerca o aleja del centro. Si cambia el grupo, lo resalta; si hay un salto de tiempo, lo marca como discontinuidad. Los números de grupo son etiquetas, no gravedad. En la demo se observó `1 → 0 → 1` al alternar `DEMO-FIJO-001`.

**Repregunta:** “¿Por qué no compara sensores distintos?” — Porque los centroides y escalas no son comparables; mezclar sensor/zona/versión invalidaría la lectura. El filtro es parte del contrato de la vista.

---

## M09. ¿Cómo se comporta el tablero con SSE y reconexión?

**Por qué es probable:** una demo en vivo puede fallar si se cae la conexión.

**Evidencia:** Word §13.13 y §16.2; `vistas/MineSafe/README.md`.

**Respuesta sugerida:** la UI muestra la **hora y frescura** de la última lectura y el estado de la conexión; si el stream se atrasa, no convierte el último valor en “actual”. Al reconectar, vuelve a pedir el estado y recompone la vista. En el piloto se verificaron login y SSE por Traefik; no se probaron 50–80 clientes ni reconexión masiva.

**Repregunta:** “¿SSE o WebSocket?” — Se usan según el flujo; SSE simplifica el stream servidor→cliente y WebSocket cubre el canal bidireccional. La decisión no cambia la fuente de verdad, que es la base.

---

## M10. ¿Qué pasa si el navegador pierde conexión?

**Por qué es probable:** la captura offline se confunde con operación offline.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`; Word §12.7.

**Respuesta sugerida:** un HTML de captura previamente guardado se puede abrir sin conexión; el tablero normal necesita el backend. La operación de emergencia no depende del navegador: depende del Edge, la LAN, el broker y la alarma local. Si el navegador pierde conexión, la UI debe mostrar el estado de conexión y no fingir frescura.

**Repregunta:** “¿El HTML reemplaza el tablero?” — No; es una foto. El tablero vivo requiere API/SSE; la alarma crítica requiere el Edge.

---

## M11. ¿Cómo se probó en móvil y qué faltó?

**Por qué es probable:** el Word menciona vista móvil y el jurado puede pedir el alcance.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`; Word §15.12.

**Respuesta sugerida:** se verificó el diseño con **vista móvil** y contenedores Linux x86-64; no se probó en un teléfono físico ni en ARM. La navegación, el mapa y las capturas se ajustaron para pantalla pequeña, pero el rendimiento y la usabilidad en campo siguen pendientes. Es una validación de disposición visual, no de dispositivo.

**Repregunta:** “¿Funciona en cualquier teléfono?” — No se puede afirmar; faltan pruebas de navegador, red y hardware reales. La respuesta honesta es “probado en vista móvil, no en flota”.

---

## M12. ¿Cómo se inicializa TimescaleDB y qué tablas principales tiene?

**Por qué es probable:** la base es el centro de la evidencia y el jurado puede pedir el esquema.

**Evidencia:** `servicios/minesafe-engine/db/init.sql`; Word §15.7; `servicios/minesafe-backend/README.md`.

**Respuesta sugerida:** se inicializa con `init.sql` sobre PostgreSQL 16 + TimescaleDB 2.32.2. Conserva tablas de trabajadores, dispositivos, zonas, lecturas/telemetría, alertas, incidentes, sesiones y cola; las series usan tiempo UTC y claves de deduplicación. El piloto verificó creación desde cero, persistencia e historial. La versión administrada debe validar extensión, permisos, compresión y standby antes de asumir compatibilidad.

**Repregunta:** “¿Es el mismo esquema en AKS?” — El chart usa el StatefulSet de laboratorio; una base administrada requiere validar TimescaleDB compatible. No se probó un servicio gestionado.

---

## M13. ¿Qué topics usa el sistema y cómo se evita el caos?

**Por qué es probable:** el diagnóstico encontró topics incompatibles y el jurado puede pedir la convención.

**Evidencia:** `comun/04_comunicacion.md`, líneas 108–124; `comun/01_diagnostico.md`.

**Respuesta sugerida:** el sistema actual usa topics como `industrial/workers/<uuid>/...`, `industrial/devices/<device_id>/status` y variantes legacy `shp/mina/...`; la propuesta es `site_id/device_id/...` con segmentos sin `/`, `+` ni `#`. El problema no es solo el nombre: productor, suscriptores, bridge, ACL y reglas deben cambiar juntos. Hoy hay incompatibilidad; el contrato común es una propuesta, no un despliegue total.

**Repregunta:** “¿Por qué no se cambió el topic y listo?” — Porque rompería consumidores y permisos; la migración requiere adaptador, convivencia y pruebas. Declarar Terraform no arregla la semántica.

---

## M14. ¿Qué son los mensajes retained y el Last Will?

**Por qué es probable:** el estado “online/offline” depende de ellos y es fácil confundirlos con telemetría.

**Evidencia:** `comun/04_comunicacion.md`, líneas 108–124 y 194–196.

**Respuesta sugerida:** un mensaje **retained** queda en el broker y se entrega al nuevo suscriptor; se usa para estado, no para telemetría. El **Last Will** lo publica el broker si el cliente se desconecta sin aviso; ayuda a marcar offline. Ninguno garantiza que el dato llegue a la base ni que el SOS se haya atendido. La telemetría propuesta usa `retain=false` y QoS 1.

**Repregunta:** “¿Un retained viejo puede parecer actual?” — Sí; por eso el estado incluye fecha/edad y caducidad, y la UI debe mostrar frescura. Un `online` retained no prueba que el dispositivo esté vivo.

---

## M15. ¿Cómo se normalizan unidades y relojes?

**Por qué es probable:** una unidad o zona horaria mal convertida cambia la decisión de seguridad.

**Evidencia:** `comun/04_comunicacion.md`, líneas 135–150; Word §9.3.

**Respuesta sugerida:** se conserva la magnitud, la unidad y el gas de calibración; no se convierten `%LEL` y `%vol` sin política. El tiempo se normaliza a UTC, distinguiendo hora de adquisición, recepción y gateway; si el reloj no está sincronizado, se marca `unsynced` y no se usa como verdad. La ausencia se representa como `null` con calidad, no como cero. El contrato y la aplicación validan relaciones básicas.

**Repregunta:** “¿Qué pasa si el reloj del dispositivo está mal?” — Se registra la procedencia y se evita usarlo para ventanas causales; el Edge puede fechar al recibir, pero eso no reconstruye el muestreo. Es una limitación explícita.

---

## M16. ¿Qué rechaza el backend y qué registra?

**Por qué es probable:** la validación es la primera línea de defensa contra datos falsos.

**Evidencia:** `comun/01_diagnostico.md`; `inference.py`; Word §16.2.

**Respuesta sugerida:** rechaza identidad desconocida, mensajes sin campos obligatorios, unidades/calidad inválidas, tiempos duplicados o futuros, ventanas que mezclan dispositivos o zonas y datos no finitos. Registra el motivo y no convierte el rechazo en una lectura normal. En la base quedan lecturas válidas, alertas, incidentes y cola; los rechazos deben ser observables para diagnosticar el gateway.

**Repregunta:** “¿Un rechazo genera alerta?” — Puede generar una alerta de comunicación/calidad, distinta de una alerta de gas. No se debe confundir “sin datos” con “aire limpio”.

---

## M17. ¿Qué métricas expone `/metrics` y qué falta?

**Por qué es probable:** el monitoreo es un apartado de Servicios Cloud y el Word lo menciona.

**Evidencia:** Word §10.7–§10.10 y §13.10; `servicios/minesafe-backend/README.md`.

**Respuesta sugerida:** expone salud, estado MQTT, persistencia, ML, contadores y latencias de proceso; `/livez` y `/readyz` cubren proceso y dependencias. Faltan métricas internas de PostgreSQL, red, cola y negocio, y no se desplegó Prometheus Operator/Azure Monitor. El HPA actual usa CPU, no SSE/WS. La observabilidad es de laboratorio, no un NOC de producción.

**Repregunta:** “¿Un HTTP 200 significa que está sano?” — No; puede responder con datos atrasados. La disponibilidad útil exige frescura y transacciones confirmadas, como dice el Word §10.7.6.

---

## M18. ¿Qué es leaky feeder y cuándo se justifica?

**Por qué es probable:** el proyecto incluye una partida grande de cable radiante y el contexto es tajo abierto.

**Evidencia:** `comun/05_leaky_feeder_instalacion.md`; Word §14.4; `comun/README.md`.

**Respuesta sugerida:** es un cable coaxial radiante que distribuye RF en túneles o corredores confinados; no es Wi-Fi ni un simple cable al que se conecta un ESP32. Se justifica en tramos subterráneos con cobertura difícil, no en toda la mina. Requiere cabecera, amplificadores, splitters, terminaciones, nodos y radios compatibles; la partida de 1 km es condicional. En superficie se prefiere Wi-Fi/LTE/GNSS según el caso.

**Repregunta:** “¿Puedo conectar un AP Wi-Fi directo al coaxial?” — No; hay que respetar impedancia, banda y equipos compatibles. Un conversor USB–RS485 tampoco resuelve RF. Es una instalación de ingeniería, no un adaptador.

---

## M19. ¿Cómo se conecta un detector RS-485/Modbus al sistema?

**Por qué es probable:** el presupuesto incluye gateways y el jurado puede preguntar por la integración física.

**Evidencia:** `comun/12_equipos_servidores_y_recursos.md`; `comun/05_leaky_feeder_instalacion.md`; `partidas.csv`, AD01–AD04.

**Respuesta sugerida:** con un **gateway Modbus RTU RS-485 a TCP** industrial aislado, segmentos con terminación y cable apantallado; luego un adaptador MQTT si el equipo no publica. Se presupuestan cinco gateways (cuatro activos para grupos de tres estaciones y uno de repuesto). Hay que validar registros, escala, unidades, tiempo y calidad, no solo que “lea”. El detector de Proteus no es un equipo de campo certificado.

**Repregunta:** “¿Basta con un conversor USB?” — Para laboratorio puede servir; en campo se requiere aislamiento, protección, topología y puesta a tierra. La diferencia está en la instalación, no en el conector.

---

## M20. ¿Qué potencia y autonomía tienen las UPS del piloto?

**Por qué es probable:** la continuidad depende de la energía y el presupuesto usa supuestos.

**Evidencia:** `comun/presupuesto/partidas.csv`, RE12/IT03; Word §14.5–§14.7.

**Respuesta sugerida:** se presupuestan **cuatro conjuntos UPS DC de campo** con objetivo de **4 h a 200 W por sector**, y una UPS Edge con el mismo objetivo; son supuestos de compra, no mediciones. Hay que levantar carga real, curva de batería, temperatura, degradación y tiempo de generador/transferencia. La partida de 1 kW medio no es potencia medida. La arquitectura de laboratorio no certifica autonomía de SHP.

**Repregunta:** “¿4 h alcanza?” — Depende del plan de evacuación y del generador; el objetivo debe validarse con Operaciones/SST. Un número de presupuesto no es una garantía.

---

## M21. ¿Cómo se dimensiona la cobertura Wi-Fi?

**Por qué es probable:** el mapa y los wearables dependen de radio, y el Word advierte que no se midió.

**Evidencia:** `comun/12_equipos_servidores_y_recursos.md`; Word §14.4.

**Respuesta sugerida:** se presupuestan **9 AP industriales** y **9 switches PoE** (8 activos + 1 repuesto), pero la cobertura se ajusta con levantamiento RF: materiales, bancos, equipos, altura, roaming, interferencia y densidad. No se mide en el piloto. Para posiciones se proponen BLE/UWB/GNSS según el caso, no un solo sistema. La cantidad de AP no garantiza cobertura.

**Repregunta:** “¿Wi-Fi funciona bajo tierra?” — Puede funcionar en tramos con infraestructura, pero no es universal; el leaky feeder o UWB pueden ser necesarios. La decisión es por sector y requiere prueba.

---

## M22. ¿Qué significa N+1 en energía y qué se probó?

**Por qué es probable:** el término se usa en el diseño y puede sonar a redundancia certificada.

**Evidencia:** Word §14.6–§14.7; `comun/12_equipos_servidores_y_recursos.md`.

**Respuesta sugerida:** N+1 significa tolerar la pérdida de una unidad o ruta sin perder el servicio; en energía implica circuitos A/B, PDU y UPS dimensionadas. El diseño lo propone, pero **no se midió** en SHP ni en el laboratorio. Un espejo de discos o dos equipos no acreditan conmutación automática. Hay que probar pérdida de una fuente, autonomía y apagado controlado.

**Repregunta:** “¿El gabinete FM800 ya lo garantiza?” — Es un activo referencial; hay que verificar potencia, autonomía, rutas y mantenimiento. El documento no acredita capacidad libre.

---

## M23. ¿Cómo se prueba el cable radiante y la RF?

**Por qué es probable:** una partida de 1 km sin prueba es solo un supuesto.

**Evidencia:** `partidas.csv`, IM18/IM19; `comun/05_leaky_feeder_instalacion.md`.

**Respuesta sugerida:** con analizador RF, return loss, potencia, espectro y prueba del sistema; OTDR para fibra y medidor de tierra. El presupuesto incluye alquiler de analizador y certificador. Se debe medir cobertura y tasa en el tramo real, no solo continuidad del cable. No se ejecutó en el piloto.

**Repregunta:** “¿Qué criterio de aceptación usaría?” — Potencia/cobertura y tasa de error en los puntos críticos, con margen y documentación as-built. El criterio debe acordarse antes de comprar.

---

## M24. ¿Qué sensores complementarios se presupuestan y para qué?

**Por qué es probable:** el proyecto habla de polvo, ruido, temperatura y posición, pero el alcance es de gases.

**Evidencia:** `comun/12_equipos_servidores_y_recursos.md`, líneas 18–24; Word tabla 48.

**Respuesta sugerida:** 12 transmisores de temperatura/humedad, 4 monitores de polvo PM, 4 de ruido y 2 de flujo de aire; 2 celdas UWB opcionales y 14 balizas BLE. Son **complementos** para contexto y covariables, no detección directa de todos los riesgos. PM₂.₅ no mide sílice, un sonómetro fijo no da dosis y temperatura/humedad no equivalen a estrés térmico. Se ajustan con Higiene Ocupacional.

**Repregunta:** “¿El sistema detecta silicosis?” — No; mide o contextualiza exposiciones, no diagnostica enfermedades. La prevención requiere muestreo y controles específicos.

---

## M25. ¿Cómo se evita duplicar compras de hardware?

**Por qué es probable:** el presupuesto incluye servidores, edge y nube, y el jurado puede detectar sobrecompra.

**Evidencia:** `comun/12_equipos_servidores_y_recursos.md`; Word §17.2 y tabla 52.

**Respuesta sugerida:** se descuentan partidas solo si el activo existente es utilizable y aprobado por TI/OT; se separa lo condicional (tercer host, ampliación de backup, cable radiante) de lo base. Los R740 y el NAS se reutilizan si hay capacidad, bahías y restore; el Edge industrial se compra si no hay un host adecuado. No se suma la ampliación del DC y el Edge cuando cumplen la misma función. La validación es documental, no una auditoría de activos.

**Repregunta:** “¿Ya está aprobado?” — No; el titular debe validar SKU, holgura, soporte y seguridad. El presupuesto es un escenario, no una orden de compra.

---

## M26. ¿Qué pasa con polvo, ruido y sílice?

**Por qué es probable:** son riesgos mineros importantes y el proyecto no debe insinuar que los resuelve.

**Evidencia:** `comun/11_salud_ocupacional_y_prevencion.md`; Word §18.9; tabla 48.

**Respuesta sugerida:** el prototipo no mide sílice respirable ni dosis de ruido; PM₂.₅ es un indicador de partículas, no una identificación de sílice, y un dB instantáneo no es dosimetría. Se presupuestan monitores como contexto, pero la evaluación de exposición requiere instrumentos y campañas específicas. La IA de gases no diagnostica neumoconiosis ni hipoacusia. Es un límite de alcance, no un detalle.

**Repregunta:** “¿Entonces para qué incluirlos?” — Para correlacionar condiciones y priorizar estudios, no para certificar cumplimiento. La decisión de incluirlos depende de Higiene Ocupacional.

---

## M27. ¿Cómo se calculó el CAPEX base?

**Por qué es probable:** es la cifra más grande del proyecto y debe poder reconstruirse.

**Evidencia:** `comun/presupuesto/partidas.csv`; `supuestos.json`; `calcular_presupuesto.py`; Word §17.8.

**Respuesta sugerida:** el modelo valida **104 partidas**: 57 de suministro, 22 de implementación, 14 de OPEX externo, 6 de personal interno y 5 condicionales. El CAPEX base suma las 57 de suministro y las 22 de implementación, aplica **logística 12 %** a las marcadas, **contingencia 20 %** e **IGV 18 %**. El base da **USD 1.144.723,20 sin IGV** y **USD 1.350.773,38 con IGV**. Los condicionales quedan fuera del total y los escenarios bajo/alto son rangos de precios unitarios, no cotizaciones. El cálculo es reproducible con el script y los CSV.

**Repregunta:** “¿Por qué 20 % de contingencia?” — Es un supuesto de planificación por incertidumbre de precios y alcance; no es un porcentaje técnico obligatorio. Debe revisarse con cotizaciones.

---

## M28. ¿Qué incluye el OPEX externo del año 1?

**Por qué es probable:** el CAPEX se lleva la atención y el OPEX determina la sostenibilidad.

**Evidencia:** Word §17.9; `partidas.csv`, OP01–OP14; `comun/12_equipos_servidores_y_recursos.md`.

**Respuesta sugerida:** **USD 96.340** externos en el año 1: nube (bolsa), LTE, licencias, mantenimiento, gases patrón, calibración, consumibles, energía, muestras, técnico de instrumentación y custodia de bump test. A eso se suman **USD 58.320** de personal interno imputado, para **USD 154.660** económico. Los años 2–3 suben a **USD 133.920** externos y **USD 192.240** económico por año. Son promedios y supuestos, no facturas.

**Repregunta:** “¿La nube está incluida?” — Solo como bolsa OP01 de USD 700/mes; no es el costo de siete nodos más base. Hay que reemplazarla por una cotización desglosada.

---

## M29. ¿Por qué el TCO a tres años no incluye IGV?

**Por qué es probable:** es una decisión contable que puede confundir la comparación.

**Evidencia:** Word §17.2 y §17.8; `supuestos.json`.

**Respuesta sugerida:** el TCO se presenta **sin IGV** para comparar costos económicos y evitar mezclar impuesto recuperable con inversión; el CAPEX también se muestra con IGV para el desembolso. El supuesto es USD, tipo de cambio S/3,80, sin inflación ni crecimiento, y no aplica IGV indiscriminadamente al OPEX. No es una cotización fiscal; es un modelo de planificación.

**Repregunta:** “¿Cuál cifra se lleva a la diapositiva?” — Ambas, con etiqueta: inversión con IGV para caja; TCO sin IGV para comparación. Lo que no se hace es sumar una con otra.

---

## M30. ¿Qué partidas son condicionales y cuándo se retiran?

**Por qué es probable:** el presupuesto puede parecer inflado si todo se trata como obligatorio.

**Evidencia:** `partidas.csv`, CO01–CO05; Word §17.2 y §17.13.

**Respuesta sugerida:** son condicionales el tercer host de DC, la ampliación de backup, la migración de hipervisor, los adaptadores alternativos y el cable radiante si el sector no lo necesita. Se retiran si el activo existente es utilizable o si el tramo es abierto. La decisión requiere levantamiento y aprobación de TI/OT. El escenario base no es una lista de compras obligatoria.

**Repregunta:** “¿Se puede empezar sin ellas?” — Sí, con un sector y los activos disponibles; el propio Word propone hitos de inversión. Lo que no se puede es prometer cobertura o continuidad sin probarlas.

---

## M31. ¿Cómo cambia el costo si se reutilizan los R740 y el NAS?

**Por qué es probable:** la reutilización es la palanca más citada para reducir CAPEX.

**Evidencia:** Word §17.2 y §17.10; `comun/12_equipos_servidores_y_recursos.md`.

**Respuesta sugerida:** se descuentan las partidas de servidores o almacenamiento solo si hay capacidad libre, bahías, soporte, seguridad y restore probado; el costo se vuelve imputado, no gratuito. La reutilización no elimina el OPEX de mantenimiento, energía ni personal. Tampoco resuelve la HA si los equipos comparten el mismo dominio de falla. El ahorro neto no está calculado porque falta la línea base AS-IS.

**Repregunta:** “¿Cuánto se ahorra?” — No se declara un número sin inventario validado y cotizaciones; el Word evita afirmar ahorro neto o ROI.

---

## M32. ¿Cómo se exporta y restaura un backup?

**Por qué es probable:** el proyecto menciona exportador y manifiesto, pero no restore completo.

**Evidencia:** Word §13.11 y §15.11; `servicios/minesafe-backend/README.md`; Word §16.5.

**Respuesta sugerida:** el exportador produce **JSONL/gzip** con manifiesto SHA-256 y se probó con cuatro lecturas. Para la base se proponen copias consistentes, WAL/PITR, segundo destino y pruebas de restore. Lo que está probado es la integridad de una muestra exportada, **no** una restauración completa ni la recuperación de un nodo. El NAS es un destino propuesto, no un backup verificado.

**Repregunta:** “¿Un manifiesto garantiza que puedo restaurar?” — No; verifica integridad de lo exportado. La restauración requiere probar el destino, permisos, último evento y RTO/RPO.

---

## M33. ¿Cómo se calcula el drenaje de una cola?

**Por qué es probable:** la reconexión puede generar un atraso acumulado que nadie dimensionó.

**Evidencia:** Word §11.11; `comun/09_alineamiento_propuesta.md`.

**Respuesta sugerida:** se compara la tasa de entrada con la de confirmación. Ejemplo del Word: 20 min a 126 msg/s dejan **151.200 mensajes**; si el receptor confirma 220/s mientras entran 126/s, el drenaje neto es 94/s y tarda ~**27 min**. Si la tasa de confirmación cae o el lote es grande, se alarga. Hay que medir, no suponer; la ráfaga del piloto no acreditó carga sostenida.

**Repregunta:** “¿Qué pasa si el drenaje no baja?” — Se degrada histórico, se priorizan alertas y se alerta por edad/espacio; si el disco se llena, se pierde la garantía local. Es un riesgo operativo.

---

## M34. ¿Qué hace el HPA y qué no?

**Por qué es probable:** el autoescalado se menciona como solución y puede exagerarse.

**Evidencia:** Word §11.5 y §18.6; `comun/12_equipos_servidores_y_recursos.md`.

**Respuesta sugerida:** el HPA actual usa **CPU** y escala web/API de consulta (2–8 y 3–12 pods, objetivo 60 %). Esa métrica no representa conexiones SSE/WS largas, latencia percibida ni edad de cola; para eso hace falta un adaptador de métricas personalizadas. El HPA no debe escalar el escritor, el receptor ni la base. En kind no se validó bajo carga; la regla es de diseño.

**Repregunta:** “¿Por qué no escalar el receptor?” — Porque la idempotencia y el orden por partición requieren un diseño de particionamiento; replicarlo sin más puede duplicar o desordenar. Es una decisión de arquitectura, no un flag.

---

## M35. ¿Cómo se distribuyen los pods en zonas?

**Por qué es probable:** “spread multi-zona” suena a HA, pero el piloto tiene un nodo.

**Evidencia:** Word §11.9 y §13.8; `comun/12_equipos_servidores_y_recursos.md`.

**Respuesta sugerida:** se usarían `topologySpreadConstraints` o afinidad por zona, pools etiquetados y requests para que el scheduler no concentre réplicas; el PVC de Azure Disk queda **atado a una zona**, así que mover el pod no mueve el disco. En el piloto hay un nodo y no se probó dispersión. La base y el almacenamiento requieren un diseño de zona propio; una réplica reprogramable de analítica no es HA activa.

**Repregunta:** “¿Por qué no se puso multi-zona?” — Por costo/cuota y alcance del piloto; el diseño queda como referencia. Decir que está probado sería falso.

---

## M36. ¿Cómo se vinculó el PVC de TimescaleDB?

**Por qué es probable:** la persistencia es la diferencia entre demo y estado real.

**Evidencia:** Word §15.6; `minesafe-infra/k8s/azure/DESPLIEGUE.md`.

**Respuesta sugerida:** se usó un PVC de **32 GiB** con StorageClass `managed-csi` (Azure Disk) y se verificó el vínculo y la persistencia. Es un **único primario**, no una base HA. Kind usó un PVC standard, que no representa Azure Disk ni EBS. Para producción hay que dimensionar IOPS, retención, standby y restore; el disco del piloto no es una prueba de capacidad.

**Repregunta:** “¿Si borro el pod, pierdo los datos?” — El PVC debería persistir, pero no se probó una pérdida de nodo ni un restore completo. La persistencia del volumen no sustituye el backup.

---

## M37. ¿Cómo está organizado el chart de Helm?

**Por qué es probable:** el jurado puede pedir la diferencia entre “chart” y “despliegue real”.

**Evidencia:** `minesafe-infra/k8s/chart`; `minesafe-infra/k8s/README.md`; Word §15.5.

**Respuesta sugerida:** el chart empaqueta Angular, API de consulta, receptor de sync, analítica, TimescaleDB, Services, Ingress/Traefik, sondas, Secrets y valores por perfil (Edge, cloud, Azure). Los perfiles ajustan réplicas y recursos; ACR, DNS, VNet y base administrada son dependencias externas. `helm lint` y `helm test` se ejecutaron; el chart no crea la nube por sí solo.

**Repregunta:** “¿Helm es IaC?” — Es empaquetado/parametrización; el aprovisionamiento de Azure se hace con CLI/scripts. Terraform se menciona, pero no se acreditó un despliegue completo con él.

---

## M38. ¿Qué hacen `preflight.sh` y `smoke-kind.sh`?

**Por qué es probable:** son la evidencia de que el despliegue se puede repetir.

**Evidencia:** `minesafe-infra/k8s/preflight.sh`; `smoke-kind.sh`; Word §15.5.

**Respuesta sugerida:** `preflight.sh` es **pre-instalación**: contexto, herramientas, imágenes, StorageClass, Secrets, TLS, DNS y conectividad. `helm test` es **post-instalación**: pods/servicios y recorrido HTTP. `smoke-kind.sh` levanta kind y prueba el perfil cloud o Edge. Ninguno aprovisiona AKS ni mide carga/HA; son controles de despliegue.

**Repregunta:** “¿Ya probaron AKS con ese script?” — El perfil Azure se desplegó con guía/CLI y Helm; el smoke de kind fue el ensayo previo. Son caminos relacionados, no idénticos.

---

## M39. ¿Qué sondas usa el chart y para qué?

**Por qué es probable:** liveness/readiness mal configuradas pueden reiniciar un servicio sano o enviar tráfico a uno roto.

**Evidencia:** Word §10.4 y §13.10; `minesafe-infra/k8s/chart`.

**Respuesta sugerida:** `/livez` indica que el proceso vive; `/readyz` indica que las dependencias están listas; `/api/health` resume estado para operación. Liveness no debe depender de la base si un fallo de base no se arregla reiniciando el pod; readiness sí puede sacar el pod del balanceo. El chart usa sondas y `helm test`; no se validó caos ni latencia de sonda bajo carga.

**Repregunta:** “¿Quién monitorea las sondas?” — Kubernetes para reinicio/balanceo; un NOC necesita además métricas y alertas. No hay Prometheus/Azure Monitor desplegado en producción.

---

## M40. ¿Cómo se mantiene la trazabilidad entre el Word y el código?

**Por qué es probable:** un documento de 122 apartados se desactualiza si no hay un mapa.

**Evidencia:** Word, anexos y tabla 49; `comun/README.md`; `comun/09_alineamiento_propuesta.md`.

**Respuesta sugerida:** el Word cita rutas de reproducción por componente y los documentos de `comun` enlazan archivos, pruebas y experimentos. La matriz de alineamiento conecta requisitos del PDF con evidencia y pendientes. No es una trazabilidad automática: es documental y requiere revisión. Si cambia el código, hay que actualizar el Word y el banco; si no, la cita se vuelve vieja.

**Repregunta:** “¿Quién garantiza que no mientan?” — Nadie por sí solo; la defensa es mostrar el archivo, la prueba y la fecha. La revisión cruzada es parte del trabajo.

---

## M41. ¿Cómo se actualiza el Word sin romper los 122 apartados?

**Por qué es probable:** el documento es la entrega principal y su estructura es verificable.

**Evidencia:** Word, índice; `comun/README.md`.

**Respuesta sugerida:** se conserva la estructura de capítulos y los títulos exactos de IX–XIX, se agregan tablas/figuras sin cambiar la numeración de los apartados y se comprueba el índice. La versión revisada tiene 119 páginas, 56 tablas, 22 imágenes y 23 destinos de índice comprobados. Los cambios de cifras deben reflejarse en el texto, la tabla y el anexo; no se deja una cifra vieja en un capítulo.

**Repregunta:** “¿Por qué no regenerar todo?” — Porque se perdería la narrativa y la trazabilidad; se edita con control y se verifica. La estructura es parte del contrato con la rúbrica.

---

## M42. ¿Qué diferencia hay entre el perfil Edge y el perfil cloud del chart?

**Por qué es probable:** la misma aplicación se despliega en dos lugares con permisos distintos.

**Evidencia:** `minesafe-infra/k8s/chart`; Word §13.4 y §15.5.

**Respuesta sugerida:** el perfil **Edge** levanta MQTT, reglas, alertas, SOS, base local y visor; el perfil **cloud** levanta receptor, réplica de consulta, analítica y dashboard, sin broker operativo ni comandos. Los valores cambian réplicas, recursos, ingress y secrets. El cloud bloquea comandos operativos con 403 y remite al Edge. La lógica de seguridad no cambia con el perfil; cambia dónde corre.

**Repregunta:** “¿Puedo usar el perfil cloud en la mina?” — No; perdería el lazo local y la respuesta a SOS. Los perfiles existen para separar responsabilidades, no para intercambiarse sin análisis.

---

## M43. ¿Cómo se reconoce y cierra una alerta?

**Por qué es probable:** el ciclo de vida es la diferencia entre un aviso y un incidente gestionado.

**Evidencia:** Word §16.2 y §18.2; `comun/10_escenarios_mina_y_respuesta.md`; `servicios/minesafe-backend/README.md`.

**Respuesta sugerida:** la alerta se crea con identidad, zona, gas/valor, umbral, hora y estado; el supervisor la reconoce y, al cerrar, puede registrar una nota que genera un **informe de incidente**. El cierre es humano. La respuesta del sistema acredita publicación/registro, no recepción humana ni atención. En el piloto se probó SOS, reconocimiento y cierre; no se midió el tiempo de respuesta de una brigada real.

**Repregunta:** “¿Una alerta se cierra sola?” — No; el sistema puede dejar de evaluar o marcar estado, pero el cierre operativo es una decisión humana. Automatizarlo sin protocolo sería peligroso.

---

## M44. ¿Cómo se descarga el reporte de IA?

**Por qué es probable:** el reporte es una evidencia tangible y el jurado puede pedir el JSON.

**Evidencia:** Word §9.9 y §15.12; `GET /api/ai/...`; Angular Reportes de IA.

**Respuesta sugerida:** desde Reportes de IA se consulta por zona/dispositivo y se descarga el resultado en **JSON**, con dispositivo, zona, versión, hora, gas, probabilidad, umbral, pronóstico, intervalo y perfil. El reporte conserva la evidencia y no se recalcula al abrirlo. Si la ventana no es válida, muestra el motivo en lugar de un resultado inventado.

**Repregunta:** “¿El JSON es firmado?” — No; es un artefacto de aplicación. Para evidencia formal haría falta hash/firma y control de acceso, que no están implementados.

---

## M45. ¿Cómo se mide la latencia de una alerta?

**Por qué es probable:** el Word propone <5 s y hay que saber qué se midió.

**Evidencia:** Word §10.7.5 y §13.13; `comun/09_alineamiento_propuesta.md`.

**Respuesta sugerida:** se separan **adquisición → recepción → persistencia → tablero** y, aparte, el **reconocimiento humano**. Se reportan p50/p95/p99 por tipo de evento y ambiente. El objetivo de procesamiento es <5 s, pero las ráfagas registradas no acreditan ese objetivo bajo carga sostenida. La latencia de la nube no es la latencia de la alarma local; son caminos distintos.

**Repregunta:** “¿Cuál es el p95?” — No se debe inventar; el piloto no reportó p95/p99 bajo carga. Se puede decir qué se midió y qué falta.

---

## M46. ¿Por qué la demo alterna el sensor cada dos minutos?

**Por qué es probable:** parece un fallo o un dato errático si no se explica.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`, línea 35; Word §15.12.

**Respuesta sugerida:** es un **escenario didáctico** para mostrar que la tabla de K-means detecta cambio de grupo y comparar concentraciones antes/después. `DEMO-FIJO-001` alterna la condición y se observó `1 → 0 → 1`; no es una medición de campo ni una alarma real. El cambio se marca con hora y versión, y los números de grupo no son gravedad.

**Repregunta:** “¿Por qué no lo dejan fijo?” — Porque entonces no se vería la funcionalidad de evolución; el costo es que parece artificial, y por eso se etiqueta como demo. En campo se usaría un escenario validado, no una alternancia.

---

## M47. ¿Cómo se verificaron el 401 y el 403?

**Por qué es probable:** son pruebas de seguridad concretas y fáciles de repetir.

**Evidencia:** Word §15.9 y §16.4.

**Respuesta sugerida:** el receptor privado devolvió **401** sin la clave de réplica; el tablero cloud rechazó con **403** una orden operativa, remitiendo a la instancia local. Se verificaron TLS privado y cookie `Secure`. No se probó revocación de claves, rotación ni acceso malicioso avanzado. Son controles básicos, no una auditoría de seguridad.

**Repregunta:** “¿Un 403 es suficiente?” — No; hay que probar autorización por rol, IDOR, replay y auditoría. El 403 del comando operativo es una capa, no toda la seguridad.

---

## M48. ¿Por qué se retiró el acceso externo temporal a AKS?

**Por qué es probable:** el piloto se probó desde fuera y luego se cerró; el jurado querrá saber por qué.

**Evidencia:** Word §15.8 y §16.4; `minesafe-infra/k8s/azure/DESPLIEGUE.md`.

**Respuesta sugerida:** se abrió un acceso HTTPS temporal limitado a la IP del Edge para probar el corte y la reconexión; al terminar se retiró y quedó el balanceador interno. Eso redujo la superficie y dejó el clúster como estaba diseñado: privado. La consecuencia es que la sincronización continua desde mina requiere VPN, DNS y CA, que no están configurados.

**Repregunta:** “¿Cómo se reproduce ahora?” — Con acceso autorizado a la VNet o una VPN; no por Internet. La guía describe el procedimiento y los requisitos.

---

## M49. ¿Qué pasa con la retención de 12 meses Hot?

**Por qué es probable:** es una promesa de costo y operación que no está probada.

**Evidencia:** Word §13.9 y §17.4; `comun/09_alineamiento_propuesta.md`.

**Respuesta sugerida:** **12 meses Hot es un objetivo**, no una configuración validada. Con 11,2 GB/día, 12 meses superan 4 TB crudos antes de índices, WAL y backups, mientras el dimensionamiento Hot es 500 GB–1 TB: solo cierra con compresión, agregados o archivo. La política debe separar series de alta frecuencia, alertas e incidentes. La decisión depende del patrón de consulta, la auditoría y el costo de restore; no se validó en el piloto.

**Repregunta:** “¿Se puede bajar a 90 días?” — Es una decisión de negocio y regulación; la propuesta original lo menciona en capacidad, pero la política por tipo y el Word consolidado usan 12 meses. Si el costo no cierra, se ajusta con evidencia, no por conveniencia.

---

## M50. ¿Cómo se gestionan cuentas y roles?

**Por qué es probable:** hay login, roles y acciones limitadas; el jurado puede probar permisos.

**Evidencia:** Word §15.5 y §15.9; `servicios/minesafe-backend/README.md`.

**Respuesta sugerida:** se crean cuentas con `manage_accounts`; los roles son **Administrador**, **Supervisor** y **Trabajador**. El trabajador solo registra su SOS; el supervisor atiende alertas; el administrador configura. Las credenciales y sesiones no se replican por sync. No hay integración con directorio corporativo ni MFA; para campo habría que añadirla.

**Repregunta:** “¿Un supervisor puede ver todas las zonas?” — Depende de la configuración; el piloto no implementa un modelo multizona fino. Es una brecha a definir con la operación.

---

## M51. ¿Qué pasa con un mensaje sin timestamp o sin `device_id`?

**Por qué es probable:** el banco nativo publica sin reloj y el contrato lo permite opcional en algunos casos.

**Evidencia:** `comun/04_comunicacion.md`, líneas 55–104; `comun/01_diagnostico.md`.

**Respuesta sugerida:** se rechaza o se marca con la mejor procedencia disponible; el Edge puede fechar la recepción, pero no reconstruye el muestreo. Sin `device_id` estable no hay identidad ni deduplicación; el mensaje no debe entrar como una lectura normal. El banco Proteus usa un puente que fecha los 32 minutos sintéticos y distingue ese histórico. La limitación debe quedar visible, no silenciarse.

**Repregunta:** “¿Por qué no usar el timestamp del broker?” — Porque es hora de recepción, no de adquisición; para ventanas causales importa la diferencia. Se registra, pero no se hace pasar por origen.

---

## M52. ¿Qué pruebas de regresión se ejecutan y qué cubren?

**Por qué es probable:** un proyecto con demo necesita evitar que un cambio rompa lo ya probado.

**Evidencia:** `servicios/minesafe-backend`; `vistas/MineSafe`; Word §16.2 y tabla 51.

**Respuesta sugerida:** las suites cubren contratos, datos tardíos, deduplicación, comandos, WebSocket, ML, persistencia, navegación, mapa y migración; el banco Proteus tiene 28 pruebas. Pero no hay una regresión específica que pruebe el P0 de `NaN`/BPM ausente ni la continuidad con huecos; agregaría casos de frontera con datos no finitos, timestamps duplicados y ventanas incompletas. Las pruebas de carga, HA y restore son de aceptación, no unitarias.

**Repregunta:** “¿Por qué 18 y el Word dice 17?” — Porque el Word registra 17 y la última ejecución añadió una; se cita la versión. No se debe “corregir” el Word sin dejar la fecha.

---

**Cierre:** las preguntas medias se responden mejor con una ruta y una prueba que con una explicación larga. Si no hay archivo o escenario, es preferible decir “no está implementado” antes que inventar un detalle.
