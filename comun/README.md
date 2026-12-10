# MineSafe — análisis común del proyecto

**Revisión: 10 de diciembre de 2026.**

[Informe Word consolidado de MineSafe Cloud](MineSafe%20Cloud%20-%20Documento%20consolidado.docx): integra la propuesta, el prototipo, las pruebas y el presupuesto. Los capítulos IX a XIX desarrollan individualmente los 122 apartados de la rúbrica, con evidencia y pendientes de validación.

[Banco de preguntas probables del docente](banco_preguntas/README.md): 168 preguntas separadas por severidad, con evidencia, respuesta sugerida y repregunta de control. Incluye una ruta mínima de repaso y una guía para no mezclar ambientes ni versiones.

[Requisitos y arranque reproducible](REQUISITOS_Y_ARRANQUE.md): Docker Compose, banco Proteus y consulta desde PC o móvil, con comprobación de reportes y capturas por zona.

[Guía de Azure AKS](../minesafe-infra/k8s/azure/DESPLIEGUE.md): redes internas, VPN, DNS, puesta en marcha y pruebas del perfil Azure en Kubernetes local.

## Conclusión

La mejor base para predecir peligro por gases es **HistGradientBoostingClassifier + HistGradientBoostingRegressor**, que ya están implementados en `servicios/minesafe-ai`. Añadiría **Isolation Forest** para anomalías y compararía contra **regresión logística y Random Forest**. Las alarmas por concentración, falta de oxígeno y exposición acumulada deben seguir calculándose localmente mediante reglas.

El principal trabajo pendiente es **integrar y normalizar los datos**: el detector de Proteus, los wearables y el modelo de IA todavía no comparten un contrato de extremo a extremo.

Se amplía la evaluación con **GPR para concentración e incertidumbre** y **K-means para perfiles gaseosos del histórico operacional**. La asociación con **hierro y minerales relacionados** requiere posiciones válidas, registros de operaciones y muestras identificadas; un patrón de gas por sí solo no identifica el mineral.

## Documentos

| Archivo | Contenido |
|---|---|
| [banco_preguntas/README.md](banco_preguntas/README.md) | Índice del banco de preguntas por severidad, leyenda y ruta de repaso |
| [01_diagnostico.md](01_diagnostico.md) | Arquitectura encontrada, evidencias, incompatibilidades y prioridades |
| [02_machine_learning.md](02_machine_learning.md) | Algoritmos recomendados, resultados existentes y metodología de validación |
| [03_revision_practica.md](03_revision_practica.md) | Qué demuestra el montaje práctico, contradicciones eléctricas y reglas de gases |
| [04_comunicacion.md](04_comunicacion.md) | Protocolos, topics, JSON actuales y propuesta de contrato común |
| [05_leaky_feeder_instalacion.md](05_leaky_feeder_instalacion.md) | Equipos investigados, adaptadores, capacidad y diseño de instalación |
| [06_fuentes.md](06_fuentes.md) | Fuentes oficiales consultadas y archivos locales de referencia |
| [07_validacion_y_ruta.md](07_validacion_y_ruta.md) | Pruebas ejecutadas y secuencia de integración |
| [08_gpr_kmeans_operaciones_materiales.md](08_gpr_kmeans_operaciones_materiales.md) | GPR, K-means, posiciones, operaciones, asociación mineralógica y piloto |
| [09_alineamiento_propuesta.md](09_alineamiento_propuesta.md) | Requisitos de la propuesta, evidencia del piloto y criterios de aceptación |
| [10_escenarios_mina_y_respuesta.md](10_escenarios_mina_y_respuesta.md) | Riesgos mineros, reacción del Edge y la nube, cobertura pendiente y ensayos de incidentes combinados |
| [11_salud_ocupacional_y_prevencion.md](11_salud_ocupacional_y_prevencion.md) | Daños agudos que el prototipo ayuda a reducir, enfermedades ocupacionales y controles aún necesarios |
| [12_equipos_servidores_y_recursos.md](12_equipos_servidores_y_recursos.md) | Hardware, software, dimensionamiento de servidores, inventario reutilizable y opciones AWS/Azure |
| [experimentos/evaluar_gpr_kmeans.py](experimentos/evaluar_gpr_kmeans.py) | Evaluación offline reproducible con histórico sintético |
| [experimentos/resultado_gpr_kmeans.json](experimentos/resultado_gpr_kmeans.json) | Resultados del piloto y trazabilidad del dataset |
| [contratos/README.md](contratos/README.md) | Ejemplos JSON actuales y esquema de telemetría propuesto |

## Hallazgos principales

1. **IA existente:** tres gases, CO, H₂S y O₂ bajo; horizonte de 15 minutos. No hay modelos entrenados para los seis gases del detector.
2. **Resultados sintéticos:** el reporte guardado indica detección por evento de 89,2 % para CO, 92,7 % para H₂S y 72,7 % para O₂. No equivale a precisión en una mina real.
3. **Integración pendiente:** Proteus publica `industrial/workers/...`; el motor cloud escucha `shp/mina/...`. Además, la IA lee `sensor_telemetry`, no `gas_measurements` ni `wearable_telemetry`.
4. **Umbrales diferentes:** por ejemplo, H₂S empieza en `>5 ppm` en Proteus y en `>=10 ppm` en el motor/IA. `%LEL` y `%vol de CH₄` tampoco son intercambiables.
5. **Problema práctico comprobado:** una lectura de CO de 80 ppm con BPM ausente produce solamente `SENSOR_FAULT`. El peligro de gas y la avería deben representarse simultáneamente.
6. **Leaky feeder:** se necesita una solución RF/datos compatible, además del cable. Un ESP32 Wi-Fi o un conversor USB–RS485 no se conecta directamente a una red VHF/UHF.
7. **Escenario real:** Shougang describe oficialmente su mina como **tajo abierto**. El documento académico debe precisar qué túneles, galerías o espacios concretos justificarían leaky feeder.
8. **Piloto GPR/K-means:** GPR produjo resultados mixtos y cobertura insuficiente cerca de algunos cruces; K-means encontró tres perfiles principalmente de intensidad de gases. No se evaluó identificación de minerales.

## Alcance de la revisión

Se contrastaron el documento Word, las guías prácticas, firmware, servicios Python, SQL, infraestructura Terraform y reportes existentes. Se ejecutaron **28 pruebas del detector, 9 del motor y 4 de IA**, todas satisfactorias, además de comprobaciones específicas que revelaron casos no cubiertos.

Esta carpeta contiene el análisis, contratos documentales y un piloto offline de GPR/K-means. El esquema `1.0.0-draft` es una **propuesta de integración**: todavía no lo consumen los servicios existentes. Las evidencias previas de Proteus se revisaron desde sus capturas; los resultados de pruebas están detallados en el documento 07 y el piloto en el documento 08.
