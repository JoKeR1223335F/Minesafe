# Preguntas críticas — MineSafe Cloud

**Severidad:** crítica. Si se responde mal, se cae una afirmación central del proyecto: alcance, nube, Edge, IA, alta disponibilidad, RTO/RPO, costos o validez de la evidencia.

**Uso:** cada pregunta incluye por qué es probable, qué evidencia conviene citar, una respuesta sugerida y una repregunta de control. Las cifras deben acompañarse siempre de su ambiente y su versión.

**Total:** 34 preguntas (C01–C34).

---

## C01. ¿Cuál es el alcance real: prototipo, piloto o solución en producción?

**Por qué es probable:** es la primera pregunta de cualquier jurado de Servicios Cloud y define el valor de todo lo demás.

**Evidencia:** Word §15.1, §18.2 y §19.1; `comun/README.md`; `comun/REQUISITOS_Y_ARRANQUE.md`.

**Respuesta sugerida:** es un **prototipo ejecutable de laboratorio** con un **piloto privado real en Azure AKS de un nodo**. No es una solución en operación en la mina. Lo implementado incluye MQTT en Edge, reglas, SOS, TimescaleDB, Angular, réplica HTTPS y modelos sobre datos sintéticos. Lo simulado incluye la flota Proteus VSM —24 portátiles y tres fijos— y la demo de 27 dispositivos. Lo diseñado incluye 1.200 wearables, 180 fijos, siete nodos, VPN de mina, HA multi-zona, integración SAP/SCADA e instrumentación de campo. La operación real en mina no se ejecutó.

**Repregunta:** “Entonces, ¿el título ‘Cloud’ es honesto?” — Sí: hay un clúster AKS real, pero es un piloto de evaluación y la nube es solo una parte de una arquitectura híbrida; las alertas y el SOS siguen en Edge.

---

## C02. ¿Qué está implementado, qué está simulado y qué solo está diseñado?

**Por qué es probable:** el expediente mezcla evidencias de cuatro ambientes y el jurado querrá saber si se está vendiendo una cosa por otra.

**Evidencia:** Word §16.12, tabla 51; `comun/README.md`, leyenda del banco; `comun/01_diagnostico.md`.

**Respuesta sugerida:** **Implementado y probado en laboratorio:** backend con TimescaleDB, Angular, reglas, alertas, SOS, contratos, deduplicación, WebSocket/SSE, cola de réplica, exportación con manifiesto y modelos. **Implementado en AKS real:** cinco pods, Traefik, PVC, DNS/TLS privado, 401 sin clave y 403 de comandos operativos. **Simulado:** banco Proteus, 24 posiciones de Marcona, 27 dispositivos demo y datos de entrenamiento. **Diseñado:** escala de 1.200/180, multi-pool, HA, VPN minera, instrumentación física y costos de producción. **No ejecutado:** campo, calibración, cobertura RF y restauración de sitio.

**Repregunta:** “Los 404 eventos de AKS, ¿son 404 lecturas?” — No. Fueron 404 eventos de aceptación; dentro había 33 lecturas únicas, dos alertas, un incidente, 24 ubicaciones virtuales y nueve pronósticos. La distinción está en el Word §16.3.

---

## C03. ¿Por qué una arquitectura híbrida y no todo en la nube?

**Por qué es probable:** es la decisión arquitectónica central y el docente evaluará si se entendió el problema de conectividad minera.

**Evidencia:** Word cap. IV, §9.1, §12.11 y §13.1; `comun/10_escenarios_mina_y_respuesta.md`.

**Respuesta sugerida:** porque la mina no puede depender de la WAN para decidir una emergencia. El Edge recibe MQTT, valida, persiste, evalúa reglas y muestra alertas/SOS en la LAN; la nube centraliza histórico, reportes, analítica y consulta remota. Si la WAN cae, el bucle crítico sigue local y la cola replica al reconectar. Todo en nube habría acoplado el SOS a Internet; todo on-premise habría perdido la escala y el histórico centralizado.

**Repregunta:** “¿Qué pasa si se cae Azure?” — El Edge mantiene la operación local con sus dependencias sanas; la vista cloud queda atrasada y la cola drena al volver el enlace. Lo que no se garantiza es la operación si falla la energía o la base local.

---

## C04. Si las alertas y el SOS viven en Edge, ¿para qué sirve la nube?

**Por qué es probable:** busca detectar si la nube es un adorno o si tiene una función verificable.

**Evidencia:** Word §9.3, §13.2, §15.2 y §17; `comun/09_alineamiento_propuesta.md`.

**Respuesta sugerida:** la nube no es la ruta de emergencia; es la capa de **histórico, consulta, reportes, analítica y continuidad entre sitios**. Permite que un supervisor consulte varias zonas sin entrar a cada Edge, conserva series para auditoría y reentrenamiento, recibe la réplica idempotente y publica resultados de IA. Su valor se mide en retención, reportes y análisis; no en sustituir el lazo local de alarma.

**Repregunta:** “¿No es un dashboard caro?” — Puede serlo si no se usa; por eso el piloto mide volumen, frescura y costo, y el presupuesto separa CAPEX/OPEX. La nube no se justifica por el SOS, sino por la operación distribuida y el histórico.

---

## C05. Shougang es una mina de tajo abierto; ¿por qué se habla de leaky feeder y túneles?

**Por qué es probable:** es una contradicción visible entre el contexto real y el piloto didáctico; el jurado puede usarla para probar si se investigó.

**Evidencia:** `comun/README.md`, hallazgo 7; `comun/05_leaky_feeder_instalacion.md`; Word §14.4 y tabla 48.

**Respuesta sugerida:** Shougang describe su operación como **tajo abierto**. El leaky feeder solo se justifica en tramos subterráneos, galerías o corredores con RF confinada; no se propone como cobertura universal. En superficie se usan Wi-Fi industrial, LTE o GNSS según el caso. La partida de 1 km es **condicional** y está marcada como sujeta a ingeniería RF; en un sector abierto puede retirarse. El piloto Proteus es un banco académico, no una instalación minera.

**Repregunta:** “¿Entonces por qué está en el presupuesto?” — Porque el escenario base contempla un tramo que podría necesitarlo; la tabla 48 y el documento 05 explican que se ajusta al levantamiento y que no es un requisito de todo el proyecto.

---

## C06. ¿Qué se desplegó realmente en Azure AKS y qué no?

**Por qué es probable:** el jurado de Servicios Cloud pedirá separar “ARM/Helm escrito” de “clúster funcionando”.

**Evidencia:** Word §15.2–§15.9; `minesafe-infra/k8s/azure/DESPLIEGUE.md`.

**Respuesta sugerida:** se desplegó **`minesafe-aks-pilot`** en Azure for Students, Brasil Sur: AKS privado, Kubernetes 1.36.6, AKS Free, un nodo `Standard_D4s_v4` de 4 vCPU/16 GiB, ACR Basic, Azure CNI Overlay/Cilium, Entra con Azure RBAC, cinco pods, Traefik con balanceador interno `10.224.0.6`, PVC de 32 GiB con `managed-csi`, DNS privado `minesafe-aks-pilot.internal` y TLS. Se verificaron login, SSE, `/api/state`, `/api/sync`, 401 sin clave y 403 de comandos operativos. **No** se desplegó multi-pool, HA multi-zona, VPN de mina, base administrada, Azure Monitor ni integración SAP/SCADA.

**Repregunta:** “¿AKS Free es gratis?” — El plano de control no se cobra en ese modo, pero los nodos, discos, ACR, red y transferencia sí. El piloto es de evaluación, no una tarifa de producción.

---

## C07. ¿El piloto AKS demuestra alta disponibilidad o tolerancia a fallos?

**Por qué es probable:** “Kubernetes” no equivale a HA; el docente puede confundir réplicas con tolerancia de zona.

**Evidencia:** Word §12.4, §16.11, §18.5 y tabla 51; `minesafe-infra/k8s/azure/DESPLIEGUE.md`.

**Respuesta sugerida:** no. El piloto tiene **un nodo, un escritor, una base y un broker por circuito Edge**. Kubernetes reinicia pods y mantiene réplicas de lectura, pero no se probó perder un nodo, una zona, el disco o la base. Las dos réplicas de dashboard en kind corrían en un solo nodo, lo que no acredita tolerancia. La HA multi-zona y el standby de base son **diseño**, no evidencia. Lo que sí se probó fue el corte de WAN y la reconexión sin duplicados; el diseño multi-zona se detalla en A19, no se presenta como evidencia.

**Repregunta:** “¿Entonces cómo cumplen disponibilidad?” — No se declara un SLA de campo; se declaran objetivos y evidencia parcial. La brecha está en la tabla 45 y en las pruebas pendientes del capítulo XVI.

---

## C08. ¿Qué RTO y RPO puede cumplir hoy y cuáles son solo objetivos?

**Por qué es probable:** es la métrica que separa una promesa de continuidad de una prueba real.

**Evidencia:** Word §12.8 y tabla 45; `comun/09_alineamiento_propuesta.md`, líneas 39–47.

**Respuesta sugerida:** los **objetivos** del PDF son: alertas/eventos RPO ≤1 min y motor RTO ≤5 min; ubicaciones RPO ≤5 min; sensores ≤15 min; administrativos ≤24 h; ingesta RTO ≤10 min, tablero ≤15 min, reportes ≤4 h y DR ≤1 h. Lo **medido** es más limitado: el Edge siguió alertando durante el corte, la cola drenó y AKS recibió 33 lecturas únicas, dos alertas y un incidente. No se midió restauración de BD, pérdida de host, zona o región. Los rangos de la tabla 45 —por ejemplo, 30 min–2 h para restaurar BD— exceden algunos objetivos; por eso no se declara cumplimiento.

**Repregunta:** “¿Cuál es el RTO del SOS?” — El SOS local no depende de la nube; su RTO es el de la LAN, la energía y el broker. El tiempo de **respuesta humana** es otro dominio y no está medido.

---

## C09. Si las reglas ya alertan, ¿por qué usar IA?

**Por qué es probable:** es la pregunta que separa “IA por moda” de “IA con función”.

**Evidencia:** Word §9.9; `comun/02_machine_learning.md`; `servicios/minesafe-backend/README.md`, sección Machine learning.

**Respuesta sugerida:** las reglas son deterministas, inmediatas y soberanas: cruzan un umbral y alertan aunque el modelo no esté disponible. La IA añade **anticipación** —pronóstico a 5/10/15 min—, **perfil multivariado** de gases y **detección de patrones atípicos**. No sustituye la alarma reglamentaria ni decide evacuaciones. Su salida es un apoyo con probabilidad, intervalo y versión; si el modelo falla, las reglas siguen.

**Repregunta:** “¿Qué pasa si la IA se equivoca?” — Una falsa alarma consume atención y una omisión retrasa el aviso; por eso se miden falsas alarmas por sensor-día, se exige confirmación y la regla local permanece. No hay automatización de evacuación.

---

## C10. ¿Cuál es el modelo principal y por qué el reporte no siempre elige boosting?

**Por qué es probable:** el Word y `comun/02` nombran boosting como referencia, pero el bundle selecciona otro clasificador en varios casos.

**Evidencia:** `servicios/minesafe-backend/artifacts/models.report.json`; Word §9.9; `comun/02_machine_learning.md`.

**Respuesta sugerida:** **HistGradientBoosting** es la referencia y el regresor de concentración, pero el clasificador se elige **por average precision en validación**, no por nombre. En el bundle `20261209T022252Z`, a 15 min: CO usa Random Forest, H₂S regresión logística y O₂ Random Forest. A 5 min, CO y O₂ usan regresión logística y H₂S Random Forest. Eso es selección empírica; el boosting compite y no siempre gana. La respuesta correcta es mostrar la tabla de selección, no defender un algoritmo por preferencia.

**Repregunta:** “¿Entonces boosting no sirve?” — Sí sirve: es el regresor y una referencia no lineal; lo que no se puede afirmar es que sea el mejor clasificador para todos los gases y horizontes.

---

## C11. ¿Qué aporta la regresión logística y por qué ganó en varios horizontes?

**Por qué es probable:** un jurado puede verla como “modelo demasiado simple” frente a boosting.

**Evidencia:** `models.report.json`, secciones `validation_classifiers` y `selected_classifier`; `comun/02_machine_learning.md`.

**Respuesta sugerida:** aporta una **línea base interpretable y estable**: dice si la no linealidad de boosting o Random Forest agrega valor real. En el bundle ganó en CO 5 min, H₂S 5/10/15 min y O₂ 5 min, con buena calibración y menor coste. No se eligió por simplicidad, sino por average precision y Brier en validación. Es además una referencia útil para explicar qué variables empujan la probabilidad.

**Repregunta:** “¿Una logística puede capturar interacciones?” — Con las features causales y transformaciones del pipeline puede capturar parte; si no alcanza, la comparación con modelos no lineales lo muestra. No se afirma superioridad universal.

---

## C12. ¿Qué aporta Random Forest y cuándo se prefiere?

**Por qué es probable:** aparece como seleccionado en CO y O₂ a 15 min; el jurado preguntará por qué.

**Evidencia:** `models.report.json`; `comun/02_machine_learning.md`.

**Respuesta sugerida:** aporta un comparador **no lineal y robusto**, útil cuando hay interacciones y relaciones de umbral que la logística no captura. Ganó en CO 10/15 min y O₂ 10/15 min por average precision de validación. Su coste es mayor y su interpretabilidad menor; por eso no se impone por defecto. La selección se hace con los mismos datos y periodos, y se calibra aparte.

**Repregunta:** “¿No es más fácil explicar un árbol?” — Un bosque no es un árbol único; se puede resumir importancia, pero la explicación fina requiere herramientas adicionales. Para defensa, lo importante es que la selección sea reproducible y no arbitraria.

---

## C13. GPR: ¿qué pronostica y por qué su cobertura global engaña?

**Por qué es probable:** el GPR tiene números atractivos y peligrosos; el jurado puede pedir interpretarlos.

**Evidencia:** `models.report.json`; Word §9.9 y tabla 42; `comun/08_gpr_kmeans_operaciones_materiales.md`.

**Respuesta sugerida:** GPR pronostica el **cambio de concentración** a 15 min y devuelve una banda de incertidumbre. En el bundle, la cobertura global es 93,7–95,5 %, pero en las ventanas **previas al cruce** cae a 13,8 % (CO), 40,0 % (H₂S) y 7,1 % (O₂). Es decir: la banda parece buena en régimen normal y falla justo cuando más importa. Además es una banda gaussiana no calibrada y supone entradas exactas. Por eso se usa como candidato y comparación, no como garantía.

**Repregunta:** “¿Un intervalo del 95 % no significa 95 % de probabilidad?” — Significa cobertura frecuentista bajo el modelo y el protocolo; no es una probabilidad de peligro ni una garantía por lectura. La cobertura empírica global no se traslada a los minutos de cruce.

---

## C14. K-means: ¿qué significa un grupo y por qué no es un nivel de riesgo?

**Por qué es probable:** la interfaz muestra “perfil 1 → 0” y alguien podría leerlo como gravedad.

**Evidencia:** Word §15.12; `servicios/minesafe-backend/README.md`; `models.report.json`; `comun/08_gpr_kmeans_operaciones_materiales.md`.

**Respuesta sugerida:** K-means agrupa **ventanas de gases y sus cambios** en perfiles similares. El número de grupo es una **etiqueta arbitraria del modelo**, no una escala de peligro ni un mineral. El servicio usa K=6 y muestra distancia al centro, `outOfProfile` y el historial por sensor/zona/versión. El experimento offline usó K=3 y obtuvo silhouette 0,897 en validación y 0,866 en test; sus grupos son fondo, CO alto y H₂S alto. Un cambio de grupo indica un cambio de patrón, no un cambio de severidad.

**Repregunta:** “¿Por qué en la demo se ve 1 → 0 → 1?” — Porque el escenario alterna la condición del sensor y el modelo reasigna el perfil; el número cambió, no la escala de riesgo. La tabla muestra concentraciones antes/después y si se acerca o aleja del centro.

---

## C15. Isolation Forest: ¿qué detecta y por qué no identifica la causa?

**Por qué es probable:** es el modelo más fácil de sobreinterpretar: “anomalía” no es “peligro”.

**Evidencia:** `models.report.json` (`profiles.isolation_threshold`: 0,6268; `profiles.anomaly_labels`: unavailable); `comun/02_machine_learning.md`, línea 180.

**Respuesta sugerida:** detecta **patrones multivariados atípicos** frente al histórico, con una puntuación y un umbral de calibración. No dice si la causa es una fuga, un sensor averiado o una operación distinta; tampoco tiene etiquetas supervisadas para afirmar precisión. Por eso se usa como señal de investigación y se acompaña de diagnóstico determinista —ausencia, saturación, fallo declarado—. Una anomalía no dispara una evacuación por sí sola.

**Repregunta:** “¿Cuál es su precisión?” — No se declara: el reporte dice `profiles.anomaly_labels: unavailable`. Se puede medir tasa de alertas y revisión humana, pero no accuracy sin etiquetas.

---

## C16. Las cifras de IA no coinciden: 89,2/92,7/72,7 frente a 81,3/92,6/63,6. ¿Cuál es válida?

**Por qué es probable:** es la trampa más probable del expediente; mezclar cohortes haría perder credibilidad.

**Evidencia:** `comun/02_machine_learning.md` (modelo anterior, 74/55/22 eventos, división 60/20/20); Word §9.9 y tabla 42 (bundle `20261209T022252Z`, 61/75, 50/54 y 14/22); `models.report.json`.

**Respuesta sugerida:** ambas son válidas **para su protocolo**, pero no son intercambiables. La primera familia viene del modelo anterior y su división 60/20/20; la segunda es el bundle unificado actual, con división 60/10/10/20, purga de 60 min y otra selección de clasificador. El Word adopta la segunda. No se debe usar 89,2 % para presentar el bundle actual ni 81,3 % para describir el modelo anterior. La respuesta correcta es citar versión, fecha, número de eventos y partición.

**Repregunta:** “¿Por qué cambió tanto O₂?” — Porque cambiaron los eventos, la partición y el modelo; no porque el gas haya cambiado. La comparación honesta es contra persistencia y con el mismo protocolo, no entre ejecuciones distintas.

---

## C17. ¿La IA está entrenada con datos de mina o con datos sintéticos?

**Por qué es probable:** define si las métricas son evidencia de campo o solo de laboratorio.

**Evidencia:** `models.report.json` (`synthetic: true`, `dataset_sha256`, 777.600 filas); `comun/02_machine_learning.md`; Word §9.9.

**Respuesta sugerida:** con **datos sintéticos**. El dataset tiene 777.600 filas, 12 sensores, del 1 de agosto al 14 de septiembre de 2026, y el reporte declara `synthetic: true`. Eso acredita el pipeline, la metodología y la reproducibilidad, no la precisión en Marcona. No hay calibración de sensores, eventos etiquetados de campo ni cohortes por frente. Presentar las métricas como desempeño real sería un error grave.

**Repregunta:** “¿Entonces la IA no sirve?” — Sirve como prototipo y como hipótesis; para operar necesita validación prospectiva con datos de campo, calibración y seguimiento de deriva.

---

## C18. CAPEX/OPEX: ¿de dónde salen USD 1,14 millones y el USD 700/mes?

**Por qué es probable:** son las cifras más citables y más fáciles de confundir con una cotización.

**Evidencia:** Word §17.2–§17.9 y tabla 52; `comun/presupuesto/partidas.csv`; `comun/presupuesto/supuestos.json`.

**Respuesta sugerida:** el CAPEX base es **USD 1.144.723,20 sin IGV** y **USD 1.350.773,38 con IGV**, para un modelo de 104 partidas (79 de inversión), 50 personas, 12 estaciones y 1 km de ruta condicional. Los valores bajo/alto son escenarios, no ofertas. El OPEX externo del año 1 es **USD 96.340** y el económico **USD 154.660** con personal interno imputado. La partida **OP01 de USD 700/mes es una bolsa referencial**, no el costo de siete nodos AKS/EKS más base; el piloto usó una VM de USD 0,306/h y AKS Free, sin discos, ACR ni red en esa cifra. El cálculo y los supuestos están en M27–M29; aquí importa no confundir inversión con cotización.

**Repregunta:** “¿Cuánto cuesta la nube real?” — No está cotizado para producción; hay que sumar región, base administrada, VPN, almacenamiento, egreso y monitoreo. El Word lo dice y no declara ahorro neto ni ROI.

---

## C19. Escalabilidad: ¿cómo se sostienen 126/315 msg/s y 50–80 clientes?

**Por qué es probable:** es la prueba que separa un demo de una plataforma de servicios.

**Evidencia:** Word §11.1, §11.11 y §16.7; `comun/09_alineamiento_propuesta.md`; `comun/12_equipos_servidores_y_recursos.md`.

**Respuesta sugerida:** el diseño parte de 1.200 wearables y 180 fijos: **126 msg/s base** y **315 msg/s pico**, con 50–80 usuarios. El piloto de 50/12 genera 5,4 msg/s. Se observaron ráfagas de 1.268 muestras en 17,9 s y 3.120 en 37,2 s, con cola transitoria, pero **no** se sostuvieron 126/315 msg/s ni 50–80 clientes SSE/WS. El HPA escala web/API de consulta, no el escritor MQTT ni el receptor; para ingesta se propone particionar por sitio y un escritor por partición. La evidencia es indicio, no caudal sostenido.

**Repregunta:** “¿Más réplicas web aumentan el caudal MQTT?” — No. El cuello está en el escritor, el broker y la base; las réplicas web solo atienden consulta. La prueba pendiente es un benchmark con generadores separados y percentiles p95/p99.

---

## C20. ¿La instrumentación física está comprada, calibrada o certificada?

**Por qué es probable:** el presupuesto incluye detectores y estaciones, pero el prototipo usa simulación.

**Evidencia:** Word §14.10, tabla 48; `comun/12_equipos_servidores_y_recursos.md`; `comun/03_revision_practica.md`.

**Respuesta sugerida:** no. Se presupuestan **55 detectores personales** (50 + 5 reserva) y **14 estaciones fijas** (12 + 2), pero no están comprados, instalados ni calibrados en campo. El banco Proteus es una simulación académica y no acredita precisión, firmware ni certificación. Para un piloto real faltan selección por IPERC, canales según riesgo, calibración, autonomía, clasificación de área, cobertura RF y aceptación de SST/OT.

**Repregunta:** “¿El SOS del detector está probado?” — Solo en el circuito y en el software; la tabla 48 condiciona el SOS a que esté integrado y probado. No se debe afirmar que un detector comercial lo tiene por el hecho de estar en el presupuesto.

---

## C21. ¿Cómo se evita que un dato inválido o tardío se trate como normal?

**Por qué es probable:** es un riesgo de seguridad clásico y el diagnóstico ya documentó un caso NaN.

**Evidencia:** `servicios/minesafe-backend/minesafe_api/ml/inference.py`, líneas 50–82; `comun/01_diagnostico.md`, hallazgos P0/P1; Word §16.2.

**Respuesta sugerida:** el diseño separa **calidad** de **valor**: identidad, unidad, reloj, zona y calidad se validan antes de persistir; un dato inválido o faltante no se convierte en medición normal. La inferencia exige 31 minutos cerrados, misma zona, sin duplicados, sin futuro, con frescura no mayor a 180 s y gases finitos; un minuto inválido rompe la continuidad. El diagnóstico previo encontró que un `NaN` podía pasar las reglas y que un BPM ausente podía ocultar un CO alto; esos son riesgos a cubrir con pruebas de regresión, no a minimizar.

**Repregunta:** “¿Dónde está la prueba de que ya está corregido?” — En el banco hay pruebas de datos tardíos, deduplicación y contratos; si no hay una prueba específica de NaN en el despliegue, hay que reconocerlo y agregarla antes de campo.

---

## C22. ¿Cómo se demuestra que el proyecto cumple los 122 apartados?

**Por qué es probable:** la rúbrica es el contrato del curso; el jurado pedirá trazabilidad, no una lista de temas.

**Evidencia:** Word, índice y capítulos IX–XIX; `comun/README.md`; anexos del Word.

**Respuesta sugerida:** el Word consolidado desarrolla los **122 apartados** de IX–XIX con títulos exactos y los vincula a evidencia, tablas y anexos. La versión revisada tiene 119 páginas renderizadas, 56 tablas, 22 imágenes y 23 destinos de índice comprobados. Pero “desarrollado” no significa “aprobado en campo”: cada apartado distingue implementado, simulado, diseñado o pendiente. La defensa debe recorrer esa trazabilidad, no afirmar que los 122 están certificados.

**Repregunta:** “¿Todos los apartados tienen la misma profundidad?” — No; los de implementación y pruebas tienen más evidencia que los de campo, HA y costos, que son diseño. Esa diferencia está declarada y es parte de la honestidad del documento.

---

## C23. ¿Qué contradicciones hay entre el Word y los documentos de `comun`?

**Por qué es probable:** el docente puede haber leído ambos y buscar incoherencias.

**Evidencia:** Word §9.9; `comun/02_machine_learning.md`; `comun/08_gpr_kmeans_operaciones_materiales.md`; Word §16.12.

**Respuesta sugerida:** hay varias y conviene nombrarlas antes de que las encuentren. (1) División **60/10/10/20** y purga de 60 min en el Word frente a **60/20/20** y 15 min en `02_machine_learning.md`; son versiones distintas. (2) Métricas **81,3/92,6/63,6** del bundle actual frente a **89,2/92,7/72,7** del modelo anterior. (3) K-means **K=3** en el experimento offline frente a **K=6** en el servicio. (4) Umbral de H₂S **>5 ppm** en Proteus frente a **≥10 ppm** en el motor/IA. (5) 17 pruebas backend en el Word frente a 18 en la última ejecución. (6) la demo registra **378 lecturas en 3 min 30 s y cuatro evaluaciones por fijo** en el Word §15.12, frente a **486 en 4 min 30 s y cinco** en `REQUISITOS_Y_ARRANQUE.md` del 10/12/2026; la segunda es la corrida más reciente y la primera queda como histórica. No se elige la cifra más favorable: se explica la versión y el protocolo.

**Repregunta:** “¿Cuál es la verdad?” — La versión desplegada y la evidencia más reciente son la referencia para las cifras; el Word es la referencia documental y se actualiza cuando se detecta un desfase. Los documentos anteriores son históricos y se citan como tales. Lo que no se puede hacer es mezclar cohortes.

---

## C24. ¿Cuáles son los tres límites que impiden llamarlo solución operativa de mina?

**Por qué es probable:** el jurado quiere ver autocrítica; ocultar límites es peor que reconocerlos.

**Evidencia:** Word §15.1, §18.9 y §19.2; `comun/10_escenarios_mina_y_respuesta.md`.

**Respuesta sugerida:** (1) **Instrumentación y campo:** no hay sensores calibrados, cobertura RF medida ni aceptación de SST/OT; el banco es simulado. (2) **Continuidad:** no hay HA multi-zona, standby de base ni restauración de sitio probada; los RTO/RPO son objetivos. (3) **Escala y costo:** no se sostuvo 126/315 msg/s con 50–80 clientes ni se cotizó la nube de producción. A eso se suma que la identificación de minerales no se evaluó y que SAP/SCADA no está integrado.

**Repregunta:** “¿Qué haría primero?” — Delimitar y aprobar un sector, inventariar/probar instrumentos y ensayar recuperación; después carga sostenida y cotización. Ese es el orden de la tabla 56.

---

## C25. ¿La nube es privada de verdad? ¿Cómo entran los usuarios y cómo se protege?

**Por qué es probable:** “privado” se usa mucho y se verifica poco.

**Evidencia:** Word §7.14, §15.8–§15.9 y §16.4; `minesafe-infra/k8s/azure/DESPLIEGUE.md`.

**Respuesta sugerida:** el piloto tiene **API privada**, nodos en VNet, balanceador interno de Traefik en `10.224.0.6`, DNS privado y TLS; la base y MQTT no se exponen a Internet. El receptor devuelve **401** sin clave de réplica y el tablero **403** ante comandos operativos. Se usó un acceso externo temporal limitado a una IP y se retiró al terminar. “Privado” significa que el camino es VNet/VPN, no que esté aislado de todo: falta la VPN de mina, la resolución DNS desde el origen y la confianza de CA en campo.

**Repregunta:** “¿Un supervisor puede entrar desde su casa?” — No por Internet abierto; necesita VPN o red autorizada. Esa es una decisión de seguridad, no una limitación accidental.

---

## C26. El detector tiene seis gases; ¿por qué la IA solo modela tres?

**Por qué es probable:** el contraste entre el hardware y el modelo es visible.

**Evidencia:** `comun/02_machine_learning.md`, tabla de alcance; `comun/01_diagnostico.md`; Word §9.9.

**Respuesta sugerida:** porque el histórico etiquetado y la calibración disponibles son de **CO, H₂S y O₂**. CH₄/%LEL, CO₂ y NO₂ no tienen modelo entrenado; sus reglas y unidades existen, pero no se extrapola el mismo modelo. Cada gas tiene respuesta, umbral y unidad distintas; `%LEL` y `%vol` no son intercambiables. Añadir modelos exige datos, calibración y validación por gas, no solo cambiar una columna.

**Repregunta:** “¿No basta con usar más árboles?” — No; el problema es de datos y semántica, no de capacidad del algoritmo. Un modelo sin eventos representativos no se valida.

---

## C27. ¿La IA puede identificar hierro, hematita o magnetita?

**Por qué es probable:** el documento 08 explora la hipótesis y alguien podría convertirlo en afirmación.

**Evidencia:** `comun/08_gpr_kmeans_operaciones_materiales.md`; `comun/experimentos/resultado_gpr_kmeans.json` (`material_identification: Not evaluated`); Word §9.9.

**Respuesta sugerida:** no con la evidencia actual. K-means agrupa **gases**, no minerales; una agrupación de CO/H₂S/O₂ no demuestra hierro, hematita ni magnetita. La atribución requiere posiciones válidas, registros de operación, muestras etiquetadas con XRD/XRF o química, y validación en frentes independientes. El resultado del servicio es `materialIdentification: null`; el experimento declara “Not evaluated”.

**Repregunta:** “¿Y si un grupo coincide con una zona mineralizada?” — Una coincidencia es una hipótesis, no una validación. Sin controles en otras litologías y muestras independientes, no se puede separar gas de operación, ventilación o sensor.

---

## C28. ¿Cómo se evalúa el beneficio de la IA si no hay casos reales?

**Por qué es probable:** el jurado pedirá no monetizar enfermedades evitadas ni vender humo.

**Evidencia:** Word §18.9; `comun/11_salud_ocupacional_y_prevencion.md`; `comun/02_machine_learning.md`.

**Respuesta sugerida:** con métricas operativas: **tiempo hasta el aviso**, **tiempo hasta la intervención**, **duración de exposición**, proporción de monitoreo fiable y falsas alarmas por sensor-día. No se afirma reducción de casos clínicos ni ahorro sanitario. El beneficio más directo es advertir situaciones instrumentadas y hacer visible un SOS; la IA puede añadir anticipación, pero su efecto depende de cobertura, calidad y respuesta humana. Sin línea base de campo no hay ROI demostrado.

**Repregunta:** “¿Entonces cuál es el KPI del piloto?” — Aviso/intervención y exposición, no “vidas salvadas”. Y debe medirse antes/después con el mismo sector y protocolo.

---

## C29. ¿Qué pasa si en el mismo evento fallan la WAN, la base y la energía?

**Por qué es probable:** es el escenario límite que un jurado de continuidad pondrá sobre la mesa.

**Evidencia:** Word §12.11 y tabla 53; `comun/10_escenarios_mina_y_respuesta.md`.

**Respuesta sugerida:** hay que separar fallas. Con **solo WAN caída**, el Edge sigue alertando y encolando si LAN, energía, broker y base están sanos. Si falla la **base o la energía del sitio**, no se garantiza registro ni aviso; el canal alterno es radio, alarma autónoma del detector, UPS y procedimiento humano. El sistema no infiere derrumbes ni cuenta evacuados. La respuesta honesta es: “no hay garantía de todo; hay controles por dominio y un protocolo que debe probarse”.

**Repregunta:** “¿Qué prueba haría?” — Corte de WAN con CO crítico y SOS, luego fallo de BD por separado, y medir último ID confirmado, servicio útil y recuperación. El capítulo XII lo propone; no está ejecutado en campo.

---

## C30. Si el curso es de procesamiento distribuido, ¿por qué no se usó Hadoop o Spark?

**Por qué es probable:** el docente puede evaluar si se eligió tecnología por moda o por necesidad.

**Evidencia:** Word §9.4–§9.8; `comun/README.md`.

**Respuesta sugerida:** porque el problema no es un batch masivo de archivos, sino un flujo operativo con latencia y un histórico SQL. Mosquitto, FastAPI, TimescaleDB y Python resuelven el prototipo; Hadoop/Spark añadirían nodos, seguridad y operación sin mejorar el SOS. MapReduce se explica como ejercicio conceptual y HDFS no se instala. La distribución real está en Edge/nube, la cola, la partición por sitio y la separación de roles. Spark sería candidato para reprocesamiento si un benchmark demuestra beneficio.

**Repregunta:** “¿Entonces no hay procesamiento distribuido?” — Sí: hay responsabilidades separadas, réplica asíncrona, cola durable, idempotencia y escalado de lectura. “Distribuido” no significa obligatoriamente Hadoop.

---

## C31. ¿El presupuesto incluye la nube real o solo una bolsa referencial?

**Por qué es probable:** la partida de USD 700/mes se cita como si fuera el costo total.

**Evidencia:** Word §17.9; `comun/presupuesto/partidas.csv`, OP01; Word §17.3.

**Respuesta sugerida:** solo una **bolsa referencial**. OP01 cubre “AWS EKS workers, almacenamiento, red, IoT, logs y soporte” con base USD 700/mes, pero el propio Word aclara que no es el costo de siete nodos más base. La referencia del piloto es una VM `Standard_D4s_v4` a USD 0,306/h (USD 7,34/día), sin discos, ACR ni red. Para producción hay que cotizar clúster, base administrada, VPN, almacenamiento, egreso, backups y monitoreo en la región elegida.

**Repregunta:** “¿Cuál es el número final?” — No existe uno defendible sin cotización; dar un número inventado sería peor que explicar el método y los supuestos.

---

## C32. ¿Cómo se reproduce el proyecto sin Proteus ni Azure?

**Por qué es probable:** la reproducibilidad es un criterio típico de ingeniería y el jurado puede pedir una demo.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`; `servicios/minesafe-backend/README.md`; `vistas/MineSafe/README.md`.

**Respuesta sugerida:** con el perfil **`demo`** de Docker Compose: 4 vCPU, 8 GB de RAM y 10 GB libres; Angular en `http://127.0.0.1:14211/inicio`, MQTT en `11885` solo loopback, 24 portátiles y tres fijos sintéticos. Sin Docker, se puede levantar TimescaleDB, el backend con Python 3.12 y `run.ps1`, y Angular con `npm ci`. Para AKS se necesita Azure CLI, kubectl, Helm, credenciales y red autorizada; el piloto no es reproducible solo con el repositorio.

**Repregunta:** “¿La demo prueba la nube?” — No; prueba el recorrido funcional. La evidencia AKS es independiente y está en el capítulo XV y en la guía de despliegue.

---

## C33. ¿Qué evidencia hay de que el sistema funciona sin intervención manual?

**Por qué es probable:** “funciona” puede significar que alguien apretó botones o que el flujo es automático.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`, resultado del 10/12/2026; Word §15.12 y §16.12.

**Respuesta sugerida:** en la prueba más reciente de `REQUISITOS_Y_ARRANQUE.md`, la flota Proteus produjo **497 lecturas nuevas en 4 min 30 s** y **seis evaluaciones consecutivas por fijo**; la demo, **486** y **cinco**, sin rechazos nuevos. La tabla de K-means avanzó sin recargar y se observó `1 → 0 → 1`. `helm test` pasó en AKS. El Word §15.12 conserva una corrida anterior de **378 lecturas en 3 min 30 s y cuatro evaluaciones**; no se mezcla con la más reciente. Siguen siendo manuales el arranque, la creación de cuentas, la aprobación de un sector, la calibración y el reconocimiento/cierre de alertas. La automatización es del flujo de datos y evaluación, no de la respuesta humana.

**Repregunta:** “¿El sistema alerta y cierra solo?” — Alerta; el cierre es humano y genera incidente. Eso es deliberado: no se automatiza una decisión de seguridad.

---

## C34. ¿Qué haría falta para que la IA pase de demostración a apoyo operacional?

**Por qué es probable:** es la pregunta de cierre; permite mostrar criterio y no solo resultados.

**Evidencia:** `comun/02_machine_learning.md`; `comun/08_gpr_kmeans_operaciones_materiales.md`; Word §19.2, tabla 56.

**Respuesta sugerida:** datos de campo por sector y turno, calibración de sensores, etiquetas de eventos, validación **prospectiva** con separación por frente, métricas de recall por evento, anticipación y falsas alarmas por sensor-día con intervalos de confianza, monitoreo de deriva y un presupuesto de alertas aceptado por operaciones. También explicabilidad, control de versiones y protección de datos. Hoy hay evidencia sintética y un pipeline reproducible; eso es el punto de partida, no la validación final.

**Repregunta:** “¿Qué métrica lo haría aceptable?” — No una sola: recall de eventos, anticipación, falsas alarmas y cobertura en los minutos previos al cruce, medidas en campo y con el mismo protocolo. Un número global alto puede ocultar fallos justo donde importa.

---

**Cierre:** si una respuesta crítica no se puede sostener con una sección, un reporte o una prueba, la respuesta correcta es reconocer el límite y decir qué evidencia falta. En este proyecto, la credibilidad depende más de no mezclar ambientes que de tener la cifra más alta.
