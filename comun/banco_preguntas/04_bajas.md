# Preguntas bajas — MineSafe Cloud

**Severidad:** baja. Son aclaraciones de alcance, alternativas, fuentes, decisiones menores y trabajo futuro. Tienen menor probabilidad o impacto, pero sirven para cerrar la exposición con solvencia.

**Uso:** respuestas breves, sin abrir frentes que no se puedan sostener. Varias son oportunidades para explicar por qué **no** se hizo algo.

**Total:** 32 preguntas (B01–B32).

---

## B01. ¿Por qué el proyecto se llama MineSafe Cloud si la seguridad crítica está en el Edge?

**Por qué es probable:** el nombre parece contradecir la arquitectura.

**Evidencia:** Word cap. I y §13.1; `comun/README.md`.

**Respuesta sugerida:** “Cloud” describe la plataforma de consulta, histórico y analítica que complementa el Edge; no dice que la alarma dependa de la nube. El nombre comercial prioriza la solución completa, y la arquitectura híbrida es la que hace que el nombre sea defendible. Si se quisiera ser literal, sería “MineSafe Edge + Cloud”.

**Repregunta:** “¿No es marketing?” — Un poco; lo importante es que la arquitectura no confunda el nombre con el camino crítico. La seguridad se queda en el sitio.

---

## B02. ¿Qué significa exactamente “122 apartados”?

**Por qué es probable:** la cifra se repite y puede sonar a eslogan.

**Evidencia:** Word, índice y capítulos IX–XIX; `comun/README.md`.

**Respuesta sugerida:** son los **122 apartados de la rúbrica/estructura** desarrollados en los capítulos IX–XIX, con títulos exactos; no son 122 páginas ni 122 pruebas. El Word tiene 119 páginas renderizadas, 56 tablas y 22 imágenes. Cada apartado tiene distinto nivel de evidencia: implementado, simulado, diseñado o pendiente. La cifra acredita cobertura documental, no certificación de campo.

**Repregunta:** “¿Los 122 son obligatorios?” — Son la estructura de la entrega; el contenido y la evidencia son lo que se evalúa. No se debe confundir cantidad de apartados con calidad de respuesta.

---

## B03. ¿Por qué se conservan los capítulos I–VIII del PDF original?

**Por qué es probable:** el Word consolidado podría haber reemplazado todo.

**Evidencia:** Word, capítulos I–VIII; `comun/README.md`; `comun/06_fuentes.md`.

**Respuesta sugerida:** porque esos capítulos contienen el diagnóstico, la propuesta y el contexto de SHP que la rúbrica pide, y conservan la narrativa original del expediente; los capítulos IX–XIX añaden la implementación, las pruebas y los límites. Algunos datos son referenciales y se marcan como tales; no se presentan como auditoría. La comparación de versiones se detalla en B04.

**Repregunta:** “¿No hay contradicciones con lo nuevo?” — Sí, y se corrigen o se explican; por ejemplo, el alcance de campo y las cifras de IA. La versión consolidada prioriza la evidencia actual.

---

## B04. ¿Cuál es la diferencia entre el PDF de 95 páginas y el Word consolidado?

**Por qué es probable:** el jurado puede tener ambos y comparar.

**Evidencia:** Word, referencias; `comun/README.md`; `comun/09_alineamiento_propuesta.md`.

**Respuesta sugerida:** el PDF es la **propuesta académica original** con los capítulos I–VIII y el diseño; el Word consolidado integra esa base con los capítulos IX–XIX, la implementación, las pruebas, el presupuesto y los límites. El Word actualiza cifras y distingue ambientes; el PDF sigue siendo la fuente de la propuesta. No son dos proyectos distintos, sino dos etapas del mismo expediente.

**Repregunta:** “¿Cuál es la verdad?” — Para la defensa, el Word es la referencia actual; el PDF se cita como antecedente. Si una cifra difiere, se explica la versión.

---

## B05. ¿Por qué las tablas llegan a 56 y algunas no tienen número visible?

**Por qué es probable:** la numeración es un detalle de forma que puede distraer.

**Evidencia:** Word, tablas 1–56; índice.

**Respuesta sugerida:** las tablas principales están numeradas para citarlas; no todas las tablas de apoyo llevan número. La versión revisada tiene 56 tablas y 22 imágenes. Lo importante es que las tablas citadas en la defensa —42, 45, 51, 52, 53— tengan contenido verificable. Si el jurado pide una tabla sin número, se ubica por sección.

**Repregunta:** “¿La numeración es automática?” — No necesariamente; se revisa al editar. Una tabla mal numerada no cambia la evidencia, pero sí la presentación.

---

## B06. ¿Cómo se citan las fuentes externas?

**Por qué es probable:** el proyecto usa datos de SHP, NIOSH, NIST, Azure y Kubernetes.

**Evidencia:** Word, referencias y anexos; `comun/06_fuentes.md`.

**Respuesta sugerida:** se citan fuentes oficiales y documentos del titular cuando existen; los datos referenciales se marcan como tales y las afirmaciones de campo se condicionan a verificación. Las referencias incluyen NIST, NIOSH, MINEM, Azure/AKS, AWS/EKS y páginas de SHP. No se inventan páginas ni se presentan folletos como auditoría. La trazabilidad completa está en el documento 06 y en los anexos.

**Repregunta:** “¿Una fuente web es suficiente?” — Para contexto; para una decisión de seguridad se necesita norma, medición o aceptación del titular. La jerarquía de evidencia importa.

---

## B07. ¿Por qué se eligió Shougang y no otra mina?

**Por qué es probable:** el caso de negocio depende del contexto.

**Evidencia:** Word cap. I–II; `comun/01_diagnostico.md`; `comun/06_fuentes.md`.

**Respuesta sugerida:** porque hay información pública y un escenario de operación en Marcona que permite plantear el problema; el proyecto es académico y no tiene un convenio de despliegue. Shougang se usa como **caso de referencia**, no como cliente que haya aceptado el piloto. Los datos de inventario son referenciales y deben validarse con TI/OT.

**Repregunta:** “¿La empresa pidió esto?” — No consta; es un proyecto académico. Presentarlo como implementación de Shougang sería falso.

---

## B08. ¿El proyecto resuelve un problema real o es solo académico?

**Por qué es probable:** es una pregunta de valor, no de tecnología.

**Evidencia:** Word cap. I, §18.9 y §19.1; `comun/10_escenarios_mina_y_respuesta.md`.

**Respuesta sugerida:** aborda un problema real —advertir gases y hacer visible un SOS en un entorno con conectividad limitada—, pero la solución está en etapa de **prototipo/piloto académico**. No hay evidencia de campo ni aceptación de Shougang. El valor demostrado es el recorrido funcional y la arquitectura; el valor operacional requiere instrumentación, calibración, cobertura y respuesta humana.

**Repregunta:** “¿Entonces sirve para algo?” — Sirve para reducir la incertidumbre de diseño y para probar que el Edge puede sostener la alerta sin nube; no para afirmar que ya salva vidas.

---

## B09. ¿Por qué no se usó IoT Hub o AWS IoT Core?

**Por qué es probable:** son servicios administrados obvios para IoT en la nube.

**Evidencia:** `comun/12_equipos_servidores_y_recursos.md`, línea 75; Word §13.14.

**Respuesta sugerida:** porque el piloto prioriza un camino **local y reproducible**: Mosquitto en Edge, MQTT y réplica HTTPS. IoT Hub/Kinesis serían alternativas de integración futura, con costo, identidad y dependencia de proveedor; no son requisitos de la ruta implementada. Además, la nube no debe ser el camino crítico de la alarma. Se pueden evaluar si la escala y la operación lo justifican.

**Repregunta:** “¿No sería más fácil?” — Puede serlo para ingesta administrada, pero añade costo y acoplamiento; el problema principal es la operación local y la calidad del dato, no solo el broker.

---

## B10. ¿Por qué la demo no corre en Kubernetes?

**Por qué es probable:** el proyecto usa Helm/AKS y la demo usa Compose.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`; `minesafe-infra/k8s/README.md`.

**Respuesta sugerida:** para que cualquiera pueda reproducirla con Docker sin clúster ni credenciales. Compose es más simple para un anfitrión único; kind/AKS se usan para probar el chart, el ingress, el PVC y la seguridad. La demo no prueba Kubernetes, y el piloto no prueba la experiencia de demo. Son dos caminos deliberados.

**Repregunta:** “¿Compose es producción?” — No; es laboratorio. La diferencia está en HA, backups, red y operación, no en el logo de la herramienta.

---

## B11. ¿Por qué Mosquitto y no EMQX o HiveMQ?

**Por qué es probable:** hay brokers más escalables y con más funciones.

**Evidencia:** `comun/04_comunicacion.md`; Word §9.8.

**Respuesta sugerida:** Mosquitto es ligero, maduro y suficiente para el piloto y el Edge; reduce dependencias y se ejecuta en el host. EMQX/HiveMQ podrían aportar clustering, reglas o soporte, pero añaden complejidad y costo que el piloto no necesita. La elección no cierra la puerta a un broker administrado si la escala lo exige; el contrato y la idempotencia son más importantes que la marca.

**Repregunta:** “¿Mosquitto aguanta 315 msg/s?” — Es una pregunta de prueba, no de folleto; el piloto no lo midió a esa carga. Habría que benchmarkear con el broker y el Edge reales.

---

## B12. ¿Por qué Angular y no React o Vue?

**Por qué es probable:** es una decisión de frontend que el jurado puede considerar arbitraria.

**Evidencia:** `vistas/MineSafe/README.md`; Word §13.14.

**Respuesta sugerida:** Angular ya estaba en el proyecto y ofrece estructura, tipado, routing y pruebas; el equipo lo conocía. React/Vue son alternativas válidas. La decisión no afecta la arquitectura de seguridad ni el contrato; lo importante es que la UI consuma la API/SSE y muestre frescura. Migrar no aportaría evidencia nueva al piloto.

**Repregunta:** “¿Angular es más pesado?” — Puede serlo; el compromiso es estructura frente a familiaridad. Para un prototipo, la mantenibilidad del equipo pesa más que una comparación teórica.

---

## B13. ¿Por qué FastAPI y no Django o Flask?

**Por qué es probable:** es la capa donde viven reglas, sync y ML.

**Evidencia:** Word §9.8 y §13.4; `servicios/minesafe-backend/README.md`.

**Respuesta sugerida:** FastAPI ofrece tipado, validación, asincronía y documentación OpenAPI con poco código; encaja con el backend de APIs y el flujo MQTT/SSE. Django trae más marco y administración; Flask es más mínimo pero exige más estructura. La elección es pragmática y no cambia el contrato. El rendimiento real depende del diseño y la base, no solo del marco de trabajo.

**Repregunta:** “¿FastAPI aguanta 80 clientes SSE?” — No se probó; el límite está en el servidor, el event loop y la infraestructura. Hay que medirlo.

---

## B14. ¿Por qué PostgreSQL 16 y no 17?

**Por qué es probable:** la versión parece un detalle, pero afecta compatibilidad.

**Evidencia:** Word §15.7; `servicios/minesafe-engine/db/init.sql`.

**Respuesta sugerida:** porque TimescaleDB 2.32.2 y el esquema del piloto se validaron sobre PostgreSQL 16; cambiar de versión mayor exige probar extensión, planes y respaldo. No se afirma que 17 sea incompatible, solo que no se validó. La versión se fija para reproducibilidad y se actualiza con una ventana de prueba.

**Repregunta:** “¿No es viejo?” — Es una versión estable y soportada; la novedad no es un criterio de seguridad por sí sola. La decisión se revisa con el ciclo de soporte.

---

## B15. ¿Por qué Helm y no Kustomize o Terraform?

**Por qué es probable:** son herramientas de infraestructura y el jurado puede preguntar por el estándar.

**Evidencia:** Word §13.14 y §15.5; `minesafe-infra/k8s/chart`.

**Respuesta sugerida:** Helm empaqueta el chart con valores por perfil (Edge, cloud, Azure) y permite `helm test`; es suficiente para el piloto y portable entre kind/AKS/EKS. Kustomize es una alternativa de superposición; Terraform sirve para aprovisionar la nube, no para empaquetar la aplicación. El proyecto usa scripts/CLI para Azure y Helm para el despliegue. No se acreditó un Terraform completo de producción.

**Repregunta:** “¿Helm no es imperativo?” — Es declarativo para los recursos, pero el orden y las dependencias externas (ACR, DNS, VNet) se gestionan aparte. La herramienta no resuelve sola la infraestructura.

---

## B16. ¿Por qué Traefik y no NGINX Ingress?

**Por qué es probable:** NGINX es el ingress más común.

**Evidencia:** Word §7.14 y §15.8; `minesafe-infra/k8s/chart`.

**Respuesta sugerida:** Traefik se integró con el balanceador interno y las rutas `/`, `/api` y `/api/sync`, y funcionó en kind/AKS. NGINX Ingress es una alternativa madura; la elección no es una afirmación de superioridad. Lo importante es la separación de rutas, TLS y permisos. Cambiar de ingress exigiría revalidar annotations, health y TLS.

**Repregunta:** “¿Traefik es más seguro?” — No por sí mismo; la seguridad depende de configuración, TLS, auth y red. La marca no sustituye el control.

---

## B17. ¿Por qué SSE y no WebSocket para todo?

**Por qué es probable:** ambos se mencionan y el jurado puede pedir la diferencia.

**Evidencia:** Word §13.13; `vistas/MineSafe/README.md`.

**Respuesta sugerida:** SSE es simple para flujo servidor→cliente (estado, alertas) y funciona sobre HTTP; WebSocket se usa para el canal bidireccional cuando hace falta. No se fuerza uno para todo. La fuente de verdad sigue siendo la base; el canal solo notifica. Para 50–80 clientes habría que medir reconexión y carga, que no se hizo.

**Repregunta:** “¿SSE escala?” — Es una conexión larga por cliente; el límite depende del servidor y del proxy. No se validó a esa escala, así que no se promete.

---

## B18. ¿Por qué no se usó una LSTM o un Transformer?

**Por qué es probable:** son modelos de moda para series temporales.

**Evidencia:** `comun/02_machine_learning.md`, línea 38.

**Respuesta sugerida:** porque el histórico es sintético, los predictores son tabulares con ventanas y todavía hay problemas de integración; un modelo más complejo no resuelve esos problemas y añade coste, opacidad y datos. Primero hay que consolidar el contrato, la calidad y la validación temporal. Una LSTM/Transformer podría evaluarse cuando haya datos de campo y una línea base sólida.

**Repregunta:** “¿No serían más precisos?” — No se sabe sin prueba; la complejidad no garantiza mejor generalización. La línea base y la calidad del dato mandan.

---

## B19. ¿Por qué no XGBoost o LightGBM?

**Por qué es probable:** son las variantes de boosting más populares.

**Evidencia:** `comun/02_machine_learning.md`, línea 40.

**Respuesta sugerida:** son candidatos dentro de la misma familia, pero no hay resultados locales que los declaren superiores. HistGradientBoosting reduce dependencias, ya está integrado y comparte entrenamiento/inferencia. Se pueden probar cuando el pipeline y los datos estén estables; cambiar de librería no sustituye la validación.

**Repregunta:** “¿No son más rápidos?” — Pueden serlo; el cuello del piloto es la integración y la calidad, no solo el tiempo de entrenamiento. Se decide con benchmark.

---

## B20. ¿Por qué GPR y no regresión cuantílica?

**Por qué es probable:** ambas dan incertidumbre y el jurado puede compararlas.

**Evidencia:** `comun/02_machine_learning.md`; `comun/08_gpr_kmeans_operaciones_materiales.md`.

**Respuesta sugerida:** GPR da una distribución predictiva y una banda, con kernels interpretables, pero es costoso y supone Gaussianidad; la regresión cuantílica con boosting es una alternativa escalable que da percentiles sin ese supuesto. El proyecto usa GPR como candidato y comparación; no declara que sea el único camino. Una comparación justa requiere el mismo protocolo y las mismas ventanas.

**Repregunta:** “¿Cuál es mejor?” — Depende de la calibración, el coste y el régimen; no hay una respuesta universal. El Word propone evaluar, no coronar.

---

## B21. ¿Por qué K-means y no DBSCAN o HDBSCAN?

**Por qué es probable:** DBSCAN maneja ruido y formas arbitrarias.

**Evidencia:** `comun/08_gpr_kmeans_operaciones_materiales.md`; `models.report.json`.

**Respuesta sugerida:** K-means es simple, rápido y produce centroides/distancia interpretables para perfiles operativos; se eligió para el piloto. DBSCAN/HDBSCAN pueden ser mejores con densidad variable y ruido, pero requieren ajustar eps/min_samples y no dan centroides del mismo modo. No se evaluaron; sería una comparación futura, no una verdad establecida.

**Repregunta:** “¿K-means no asume esférico?” — Sí, y es una limitación; por eso los resultados son descriptivos y se revisan con silhouette y estabilidad. No se usan para decidir riesgo.

---

## B22. ¿Por qué Isolation Forest y no un autoencoder?

**Por qué es probable:** el autoencoder es una alternativa popular de anomalías.

**Evidencia:** `comun/02_machine_learning.md`; `models.report.json`.

**Respuesta sugerida:** Isolation Forest es rápido, no supervisado y funciona con tablas; el autoencoder requiere más datos, ajuste y una arquitectura, y su reconstrucción no es trivial de interpretar. Para el piloto, Isolation Forest da una puntuación y un umbral. Ninguno de los dos identifica la causa; la diferencia es de coste y supuestos, no de magia.

**Repregunta:** “¿El autoencoder detectaría mejor una fuga?” — No se sabe sin datos etiquetados; una fuga y un sensor averiado pueden ser anómalos. La causa requiere contexto y diagnóstico.

---

## B23. ¿Por qué no se usa el BPM como signo vital?

**Por qué es probable:** el detector o el hub pueden incluir pulso y el proyecto habla de salud.

**Evidencia:** `comun/01_diagnostico.md`; `comun/11_salud_ocupacional_y_prevencion.md`; `partidas.csv`, PE03.

**Respuesta sugerida:** porque un PPG experimental no es un dispositivo médico validado y el proyecto no diagnostica. El BPM puede ser una señal de contexto, pero no reemplaza la evaluación médica ni la alarma de gases. El presupuesto lo marca como canal experimental. Usarlo para inferir salud sería sobredimensionar el alcance.

**Repregunta:** “¿Entonces para qué incluirlo?” — Como variable de investigación si hay interfaz documentada y consentimiento; no como criterio de emergencia. La prioridad es la instrumentación de gases y el SOS.

---

## B24. ¿Por qué el sistema no detecta derrumbes o caídas?

**Por qué es probable:** el SOS y los accidentes mineros sugieren esa expectativa.

**Evidencia:** Word §18.2 y tabla 53; `comun/10_escenarios_mina_y_respuesta.md`.

**Respuesta sugerida:** porque no hay sensores de geotecnia, acelerómetros validados ni lógica de detección de caída. El sistema procesa un **SOS reportado** y muestras atmosféricas; no infiere la causa ni cuenta evacuados. Integrar geotecnia/SCADA es un trabajo futuro con especialistas. Prometer detección de derrumbe sería peligroso.

**Repregunta:** “¿Un acelerómetro no bastaría?” — No; requiere calibración, falsos positivos y un protocolo de respuesta. La detección de caída es un producto distinto, no una línea de código.

---

## B25. ¿MineSafe reemplaza al sistema de gestión de seguridad o al reporte legal de incidentes?

**Por qué es probable:** el sistema genera alertas e informes y puede confundirse con el SGI corporativo.

**Evidencia:** Word §18.2 y §19.2; `comun/10_escenarios_mina_y_respuesta.md`; `servicios/minesafe-backend/README.md`.

**Respuesta sugerida:** no. MineSafe **registra y muestra** alertas, reconocimiento, cierre y un informe de incidente; el **SGI**, la investigación formal, la notificación legal y la custodia documental siguen en los procedimientos de la empresa. El sistema es una fuente de evidencia, no el sustituto del proceso. Integrar el informe con el SGI sería una interfaz futura, con permisos y auditoría.

**Repregunta:** “¿El cierre de la alerta equivale a cerrar el incidente?” — No; el cierre operativo de la alerta es un paso. La investigación, las acciones correctivas y el reporte legal tienen otro flujo y otro responsable.

---

## B26. ¿Por qué no hay una app móvil nativa?

**Por qué es probable:** los wearables y el SOS sugieren una app.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`; Word §15.12.

**Respuesta sugerida:** porque la web adaptativa cubre la consulta y el piloto se probó en vista móvil, no en una app nativa. Una app añadiría distribución, permisos, notificaciones y ciclos de tienda; no es necesaria para validar el recorrido. Para campo, la elección depende de conectividad, seguridad y dispositivos. No se probó en teléfono físico.

**Repregunta:** “¿El SOS funciona sin app?” — El SOS del detector es local; la app no es el canal crítico. Si se quisiera SOS desde el teléfono, habría que diseñarlo y probarlo aparte.

---

## B27. ¿Por qué no se usa GNSS bajo tierra?

**Por qué es probable:** el mapa y la posición parecen simples, pero bajo tierra no hay satélites.

**Evidencia:** `comun/12_equipos_servidores_y_recursos.md`; `comun/08_gpr_kmeans_operaciones_materiales.md`.

**Respuesta sugerida:** porque GNSS no penetra el macizo; en superficie puede usarse, y bajo tierra se proponen BLE para zona o UWB para mayor precisión, con ingeniería y pruebas. El piloto usa coordenadas simuladas y no mide exactitud. La zona operativa se toma del registro, no del pin, precisamente para no depender de una posición no validada.

**Repregunta:** “¿UWB cubre 1 km?” — Dos celdas no cubren automáticamente 1 km; el presupuesto lo dice. La cobertura requiere anclas, estudio y prueba.

---

## B28. ¿Qué trabajo futuro tiene más valor?

**Por qué es probable:** cierra la exposición con una hoja de ruta realista.

**Evidencia:** Word §19.2, tabla 56; `comun/10_escenarios_mina_y_respuesta.md`.

**Respuesta sugerida:** (1) delimitar y aprobar un sector con IPERC; (2) inventariar y probar instrumentos, calibración y cobertura; (3) robustecer Edge y ensayar recuperación; (4) validar caudal y cotizar la nube; (5) validar IA con cohortes reales. El orden importa: sin instrumentación y aceptación, la IA y la escala son prematuras. La tabla 56 asigna responsables y evidencia de cierre.

**Repregunta:** “¿Qué dejaría para después?” — La identificación de minerales y la integración SAP/SCADA; son investigaciones que requieren datos y acuerdos, no un ajuste de modelo.

---

## B29. ¿Qué no se puede recortar aunque se reduzca el alcance?

**Por qué es probable:** el CAPEX es alto y el jurado querrá ver criterio de recorte sin sacrificar seguridad.

**Evidencia:** `partidas.csv`; Word §17.13; `comun/12_equipos_servidores_y_recursos.md`.

**Respuesta sugerida:** no se recorta **detección, alarma local, calibración, UPS/energía de respaldo, repuestos y canal de respuesta**. Tampoco la integridad del dato: identidad, tiempo, unidades y persistencia. Se pueden fases: cable radiante solo si el sector es abierto, tercer host si hay capacidad, ampliación de backup si el NAS tiene cuota, UWB si basta BLE/GNSS. Cada retiro exige un activo validado o un riesgo aceptado por SST/OT; el ahorro no puede comprar una promesa de seguridad.

**Repregunta:** “¿Se puede empezar con menos de 50 personas?” — Sí, con un sector y un canal de respuesta; lo que no se puede es reducir la instrumentación mínima y seguir afirmando que hay alerta confiable.

---

## B30. Si empezara de nuevo, ¿qué cambiaría?

**Por qué es probable:** es una invitación a mostrar criterio, no a lamentarse.

**Evidencia:** `comun/07_validacion_y_ruta.md`; Word §19.2; `comun/10_escenarios_mina_y_respuesta.md`.

**Respuesta sugerida:** empezaría por **un sector instrumentado y aprobado**, con contrato de datos y calibración antes de ampliar la flota; probaría restore, caída de nodo y carga sostenida desde el inicio; y dejaría la IA avanzada para cuando hubiera etiquetas reales. También separaría antes los ambientes demo/piloto/campo en la UI y en los reportes. No cambiaría la decisión híbrida: el Edge debe seguir siendo el camino crítico.

**Repregunta:** “¿Qué error costó más?” — Haber avanzado en modelos y dashboard antes de cerrar instrumentación, contratos y validación de campo; el prototipo lo demuestra, pero ese orden invirtió esfuerzo.

---

## B31. ¿Cuál sería una pregunta injusta y cómo la respondería?

**Por qué es probable:** el jurado puede hacer una pregunta fuera de alcance; la respuesta debe mantener el marco.

**Evidencia:** Word §18.9 y §19.2; `comun/10_escenarios_mina_y_respuesta.md`.

**Respuesta sugerida:** “¿Cuántas vidas salva?” sería injusta sin un estudio de campo. La respuesta correcta es: no se puede afirmar; el proyecto mide tiempo hasta el aviso, duración de exposición y fiabilidad, no casos clínicos evitados. Otra sería “¿detecta derrumbes?”: no, y decirlo es parte de la seguridad. Reconocer el límite es mejor que inventar un resultado.

**Repregunta:** “¿Entonces el proyecto no sirve?” — Sirve para probar la arquitectura y reducir incertidumbre; la utilidad clínica/operacional se demuestra con un piloto de campo, no con una diapositiva.

---

## B32. Resuma el proyecto en 30 segundos.

**Por qué es probable:** es el cierre típico de una exposición y deja la última impresión.

**Evidencia:** Word §19.1; `comun/README.md`.

**Respuesta sugerida:** “MineSafe Cloud es un prototipo híbrido que mantiene la alerta de gases y el SOS en el Edge, donde no depende de la WAN, y usa Azure AKS para histórico, consulta y analítica. Probamos el recorrido con datos sintéticos, un piloto AKS de un nodo y una cola idempotente; también identificamos los límites: falta instrumentación de campo, HA, carga sostenida y validación de la IA. La IA complementa las reglas con pronóstico y perfiles, no las reemplaza. El siguiente paso es un sector instrumentado y aprobado, con recuperación y métricas medidas.”

**Repregunta:** “¿Una frase?” — “La seguridad se queda en la mina; la nube ayuda a entenderla, no a decidir la emergencia.”

---

**Cierre:** las preguntas bajas no son relleno: permiten mostrar criterio de alcance, alternativas y prioridades. La mejor respuesta suele ser breve y termina en una condición verificable.
