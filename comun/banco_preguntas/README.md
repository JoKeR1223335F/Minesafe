# Banco de preguntas probables del docente — MineSafe Cloud

**Uso:** preparación de la defensa de Servicios Cloud.  
**Fecha de revisión:** 10 de diciembre de 2026.  
**Fuentes analizadas:** el Word consolidado, los Markdown de `comun/` (incluido `REQUISITOS_Y_ARRANQUE.md`), los contratos JSON/Schema, el presupuesto y el experimento GPR/K-means. Las respuestas de referencia se apoyan además en el código y las evidencias del repositorio cuando el Word las cita.

Este banco no es un resumen del proyecto ni una lista de respuestas memorizables. Cada pregunta incluye:

- **por qué es probable** que el docente la haga;
- **qué evidencia debe poder citarse** para responder sin sobreafirmar;
- **una repregunta** que el docente podría usar para comprobar si la respuesta es propia o repetida.

## 1. Leyenda de severidad

La severidad no mide “dificultad” de la pregunta. Mide el daño que produce una respuesta incorrecta en la defensa:

| Archivo | Severidad | Criterio | Preguntas |
|---|---|---|---:|
| [01_criticas.md](01_criticas.md) | **Crítica** | Si se responde mal, se cae una afirmación central: alcance real, nube, Edge, IA, HA, RTO/RPO, costos o validez de la evidencia. Incluye las preguntas trampa sobre contradicciones del expediente. | 34 |
| [02_altas.md](02_altas.md) | **Alta** | Decisiones que un docente de Servicios Cloud pedirá justificar: arquitectura, MQTT, contratos, AKS, datos, modelos, seguridad, escalabilidad y operación. | 50 |
| [03_medias.md](03_medias.md) | **Media** | Detalle de implementación y evidencias: interfaz, alertas, reportes, pruebas, presupuesto, backup, DNS/TLS y demo. Se preguntan para verificar que el proyecto no es solo documentación. | 52 |
| [04_bajas.md](04_bajas.md) | **Baja** | Aclaraciones de alcance, alternativas, fuentes, decisiones menores y trabajo futuro. Menor probabilidad o impacto, pero sirven para cerrar la exposición con solvencia. | 32 |

**Total: 168 preguntas.**

## 2. Regla de oro: etiquetar el ambiente

La respuesta más segura casi nunca empieza por “el sistema hace…”. Empieza por **dónde** y **con qué evidencia** lo hace. El expediente mezcla, de forma deliberada, cuatro niveles:

| Etiqueta | Qué significa | Ejemplos que pertenecen aquí |
|---|---|---|
| **Sintético / demo** | Datos generados. Acredita recorrido funcional, no precisión de campo. | 777.600 filas de `history.csv`; flota `demo`; 24 portátiles y tres fijos; alternancia de `DEMO-FIJO-001`. |
| **Laboratorio** | Software ejecutado en un anfitrión o Compose, con contenedores Linux x86-64. | 27 dispositivos de la demo; 497/486 lecturas en 4 min 30 s; 28 pruebas de Proteus; 18 de backend; 11 de Angular. |
| **Piloto AKS real** | Un clúster privado de Azure, pero de **un nodo** y con alcance de aceptación limitado. | `minesafe-aks-pilot`, Brasil Sur, Kubernetes 1.36.6, AKS Free, PVC de 32 GiB, cinco pods, 33 lecturas únicas, dos alertas, un incidente, 24 ubicaciones y nueve pronósticos. |
| **Diseño / TO-BE** | Arquitectura propuesta, presupuestada o documentada, todavía no medida en producción. | 1.200 wearables y 180 fijos; 315 msg/s; 50–80 usuarios; multi-pool de siete nodos; VPN de mina; HA multi-zona; integración SAP/SCADA. |
| **Campo** | Operación real en la mina. **No ejecutado** en este proyecto. | Calibración de sensores, cobertura RF real, precisión de posicionamiento, tiempos de respuesta humana, RTO/RPO de sitio. |

**Regla de defensa:** nunca se responde “está implementado” sin decir si es sintético, laboratorio, AKS o diseño. El docente de Servicios Cloud suele detectar la sobregeneralización en la primera repregunta.

## 3. Familias de cifras que no deben mezclarse

Hay varias ejecuciones y versiones. No son necesariamente contradicciones, pero **no se pueden combinar** como si fueran el mismo experimento:

| Familia | Qué contiene | Cifras que suelen citarse |
|---|---|---|
| **Modelo anterior** | `servicios/minesafe-ai/reports/evaluation.json`, bundles previos, 15 min. | Recall por evento: CO 89,2 %, H₂S 92,7 %, O₂ 72,7 %. No equivale al bundle unificado actual. |
| **Bundle unificado** | Reporte `20261209T022252Z`; 5/10/15 min; clasificador elegido en validación; GPR e Isolation Forest integrados. | A 15 min: CO 61/75 (81,3 %), H₂S 50/54 (92,6 %), O₂ 14/22 (63,6 %); falsas alarmas 0,196 / 0,140 / 0,028 por sensor-día; GPR antes del cruce 13,8 / 40,0 / 7,1 %. |
| **Piloto offline GPR/K-means** | `comun/experimentos/resultado_gpr_kmeans.json`; otro protocolo, otro muestreo y K=3. | Cobertura GPR antes del cruce: CO 57,8 %, H₂S 100 % (bandas de ~29,5 ppm), O₂ 0 %; silhouette de test 0,866. |
| **Servicio en vivo** | Bundle desplegado; K-means del perfil integrado con K=6 y umbral de anomalía. | Los números de clúster son etiquetas del modelo, no niveles de riesgo. La tabla histórica muestra cambios de grupo y distancias. |
| **Aceptación AKS** | Transferencia puntual Edge → AKS, no sincronización continua desde mina. | 404 eventos: 33 lecturas únicas, dos alertas, un incidente, 24 ubicaciones virtuales y nueve pronósticos. “404 eventos” no significa “404 lecturas”. |
| **Continuidad local** | Pruebas de 4 min 30 s del 10/12/2026. El Word §15.12 conserva una corrida anterior de 378 lecturas en 3 min 30 s y cuatro evaluaciones por fijo. | Proteus VSM: 497 lecturas nuevas y seis evaluaciones por fijo. Demo: 486 lecturas y cinco evaluaciones por fijo; se observó `1 → 0 → 1`. |

**Qué debe decir el expositor:** “Son cohortes, versiones y ambientes distintos; para cada afirmación cito el reporte y la fecha. No uso el mejor número de una ejecución para presentar otra como si fuera la misma”.

## 4. Mapa de cobertura

| Bloque temático | Preguntas principales | Dónde está la evidencia |
|---|---|---|
| Problema, alcance y propuesta de valor | C01–C05, C22–C24, B01, B04, B08 | Word caps. I y IX; `01_diagnostico.md`; `09_alineamiento_propuesta.md`. |
| Nube híbrida, Edge y límites de la nube | C03–C08, C25, A01–A12, M42 | Word caps. IV, IX, XII–XV; `10_escenarios_mina_y_respuesta.md`; `12_equipos_servidores_y_recursos.md`. |
| IoT, MQTT y contrato de datos | A03–A07, A24, A49, M13–M16, M51 | `04_comunicacion.md`; `contratos/`; Word cap. VIII. |
| AKS, Kubernetes, red y seguridad | C06–C07, C25, A09–A21, M34–M38, M47–M48 | Word caps. VI, VII, XIII, XV; `minesafe-infra/k8s/azure/DESPLIEGUE.md`. |
| Datos, TimescaleDB, backup y retención | A13–A16, M12, M32, M49 | Word cap. VIII; `09_alineamiento_propuesta.md`; `12_equipos_servidores_y_recursos.md`. |
| IA: utilidad de cada modelo | C09–C17, C26–C28, C34, A26–A42, M07–M08, M44–M45 | `02_machine_learning.md`; `08_gpr_kmeans_operaciones_materiales.md`; `comun/experimentos/`; Word §9.9. |
| Escalabilidad, HA y RTO/RPO | C07–C08, C19, A18–A19, M33–M35 | Word caps. III, XI, XII, XVI; `09_alineamiento_propuesta.md`; `10_escenarios_mina_y_respuesta.md`. |
| Costos y presupuesto | C18, C31, M27–M31, B29 | Word cap. XVII; `presupuesto/`; `12_equipos_servidores_y_recursos.md`. |
| Red física, leaky feeder y hardware | C05, C20, A24, M18–M26 | `03_revision_practica.md`; `05_leaky_feeder_instalacion.md`; `12_equipos_servidores_y_recursos.md`. |
| Operación, demo, reportes y pruebas | A22–A23, M01–M11, M43–M46, B25 | `REQUISITOS_Y_ARRANQUE.md`; Word cap. XVI; `07_validacion_y_ruta.md`. |
| Documento, rúbrica y defensa | C22–C24, C32, B01–B06, B28, B30, M40–M41 | Word completo; `README.md`; anexos. |

## 5. Ruta mínima de repaso

Si solo hay tiempo para preparar diez respuestas, deben ser estas:

1. **C02** — qué es real, qué es simulado y qué es diseño.
2. **C03** — por qué híbrido y qué sigue funcionando sin WAN.
3. **C04** — qué aporta la nube si las alertas viven en Edge.
4. **C05** — tajo abierto de Marcona frente a los niveles subterráneos del piloto didáctico.
5. **C09–C11** — por qué IA, qué modelo es el principal y por qué el reporte no siempre elige boosting.
6. **C13–C15** — GPR, K-means e Isolation Forest: utilidad real y límites.
7. **C16** — explicar las familias de métricas sin mezclarlas.
8. **C07–C08** — HA y RTO/RPO: objetivos frente a evidencia.
9. **C18/C31** — CAPEX, OPEX y por qué el costo cloud no es la bolsa de USD 700/mes.
10. **C24** — tres límites que no se deben ocultar.

## 6. Cómo responder cuando no se sabe

El docente suele valorar más una limitación bien delimitada que una invención. Una plantilla segura:

1. **Reconocer el alcance:** “Eso no está medido en campo; está diseñado/presupuestado”.
2. **Citar la evidencia disponible:** “El reporte X, con fecha Y, muestra Z”.
3. **Separar la inferencia de la medición:** “No puedo concluir A; lo que sí puedo afirmar es B”.
4. **Proponer la prueba que falta:** “Para cerrarlo habría que medir … con … y criterio de aceptación …”.

## 7. Advertencia sobre el uso del banco

- No todas las preguntas se responderán en una sola exposición. El banco sirve para preparar una defensa y para detectar huecos antes de que los detecte el jurado.
- Las respuestas sugeridas no sustituyen la lectura del Word: obligan a citar la sección, la fecha y el ambiente.
- Las preguntas de las secciones “trampa” no buscan ridiculizar al proyecto; buscan que el expositor demuestre que conoce la diferencia entre **lo implementado**, **lo simulado** y **lo prometido**.
- Si una cifra del Word y una del repositorio difieren, la respuesta correcta no es elegir la más favorable: es explicar la versión, la cohorte y el protocolo.
