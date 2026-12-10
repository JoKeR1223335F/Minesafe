# 02. Machine learning para peligro por gases

## Integración implementada

El backend [minesafe-backend](../servicios/minesafe-backend/README.md) implementa
el pipeline causal, los horizontes 5/10/15 min, GPR, K-means e Isolation Forest.
Compara boosting, regresión logística y Random Forest; selecciona el clasificador
por validación temporal y conserva boosting como regresor y referencia.
Expone inferencia y métricas a Angular mediante HTTP y SSE/WebSocket.
Persiste las situaciones detectadas automáticamente en TimescaleDB y las muestra
en Inicio y en la vista **Reportes de IA** con su evidencia.
Reporte reproducible: `servicios/minesafe-backend/artifacts/models.report.json`.
Las secciones siguientes documentan el servicio anterior y el diseño que motivó
la evolución. La inferencia nueva requiere sensores fijos, continuidad y calidad;
los detectores portátiles Proteus reciben reglas y estado explícito de ML no aplicable.

## 1. Recomendación concreta

Mantener **HistGradientBoosting** como modelo principal y añadir una capa independiente de **Isolation Forest** para anomalías. Comparar el primero con regresión logística y Random Forest usando los mismos datos y periodos.

Ampliar la evaluación con **GPR (regresión por procesos gaussianos)** para concentración e incertidumbre y **K-means** para perfiles gaseosos relacionados con operaciones y ubicaciones. El diseño y piloto para **hierro y minerales asociados** están en [08_gpr_kmeans_operaciones_materiales.md](08_gpr_kmeans_operaciones_materiales.md).

| Necesidad                                           | Algoritmo recomendado                                     | Aplicación en MineSafe                                                            |
| --------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Concentración peligrosa ahora                       | Reglas deterministas con histéresis                       | Alarma inmediata en el dispositivo/edge                                           |
| Probabilidad de cruce en 5/10/15 min                | `HistGradientBoostingClassifier`                          | Modelo principal; ya existe para 15 min                                           |
| Concentración futura                                | `HistGradientBoostingRegressor`                           | Ya predice el cambio y lo suma a la concentración actual                          |
| Comportamiento extraño o deriva                     | `IsolationForest`                                         | Apoyo para detectar patrones inusuales; no identifica por sí solo su causa        |
| Comparador interpretable                            | Regresión logística                                       | Establecer cuánto aporta la no linealidad del boosting                            |
| Comparador no lineal                                | Random Forest                                             | Contrastar robustez y coste frente al modelo existente                            |
| Banda de incertidumbre                              | Regresión por cuantiles con boosting                      | Añadir percentiles e intervalos cuya cobertura se evalúe                          |
| Concentración e incertidumbre con conjuntos locales | `GaussianProcessRegressor`                                | Comparar pronóstico con boosting; evaluar mapas cuando existan posiciones válidas |
| Perfiles recurrentes de gases                       | `KMeans` / `MiniBatchKMeans`                              | Agrupar ventanas y contrastarlas con operaciones, localización y muestras         |
| Asociación con hierro/minerales                     | Referencias geológicas + evaluación supervisada posterior | Un cluster de gases no identifica un mineral ni su ley                            |
| Cambios sostenidos rápidos                          | EWMA/CUSUM                                                | Baseline estadístico ligero para edge; no es aprendizaje supervisado              |
| Secuencias complejas con datos abundantes           | GRU/LSTM o TCN                                            | Investigación posterior, condicionada a mejoras demostradas                       |

**No comenzaría sustituyendo todo por una LSTM.** El histórico disponible es sintético, los predictores actuales son tabulares con ventanas temporales y todavía existen errores de integración. Un modelo más complejo no resuelve esas limitaciones.

XGBoost, LightGBM y CatBoost son candidatos posteriores dentro de la misma familia de boosting; no hay resultados locales que permitan declararlos superiores. La opción actual reduce dependencias y ya tiene entrenamiento e inferencia compartiendo funciones [F15–F17](06_fuentes.md#f15-machine-learning).

## 2. Qué modelo ya está implementado

Archivos: `servicios/minesafe-ai/{config.py,features.py,train.py,predictor.py}`.

Por cada gas, se entrenan dos modelos:

1. **Clasificador:** estima si se cruzará el umbral en algún minuto de `(t, t+15 min]`, evaluando anticipación únicamente cuando la lectura actual todavía es segura.
2. **Regresor:** aprende `gas(t+15) − gas(t)`. El pronóstico final es `gas(t) + delta_predicho`.

Umbrales objetivo actuales:

| Gas | Cruce usado para construir etiquetas |
|---|---|
| CO | `>=25 ppm` |
| H₂S | `>=10 ppm` |
| O₂ | `<19,5 %vol` |

Estos valores describen el código. No constituyen una selección normativa definitiva.

### Variables utilizadas

- Concentración actual.
- Diferencias respecto a 1, 5, 10, 15 y 30 minutos atrás.
- Medias móviles de 5/15/30 minutos.
- Desviación de 15 minutos y extremos de 30 minutos.
- Aceleración de la tendencia.
- Máximo y media de otros sensores de la misma zona; variaciones a 5 minutos.
- Otros gases, temperatura y humedad.
- Hora local de Lima codificada cíclicamente y zona.

El entrenamiento usa división temporal **60/20/20** con separación de 15 minutos antes de las fronteras para evitar que las etiquetas del bloque anterior dependan del siguiente. El umbral probabilístico se elige en validación; `--beta` vale **1** por defecto.

La inferencia procesa minutos cerrados, consulta aproximadamente una hora de historial y necesita información suficiente para el retardo de 30 minutos. La afirmación “31 minutos continuos” requiere reforzar el control de huecos, como se explica abajo.

## 3. Resultados que existen en esta copia

Fuente: `servicios/minesafe-ai/reports/evaluation.json`. **Resultados guardados; no se reentrenaron los bundles originales.** El piloto nuevo de GPR/K-means tiene su propio reporte y protocolo en el documento 08.

| Métrica | CO | H₂S | O₂ bajo |
|---|---:|---:|---:|
| Eventos en prueba | 74 | 55 | 22 |
| Recall por evento, total | 89,2 % | 92,7 % | 72,7 % |
| Anticipación mediana de eventos detectados | 10 min | 13 min | 7 min |
| Falsas alarmas / sensor-día | 0,120 | 0,130 | 0,065 |
| Recall de eventos graduales | 100 % | 100 % | 100 % |
| Recall de eventos propagados | 100 % | 100 % | 90,9 % |
| Recall de eventos abruptos | 0 % | 0 % | 0 % |
| Precisión por muestra | 81,2 % | 75,2 % | 74,2 % |
| Recall por muestra | 62,2 % | 75,4 % | 40,9 % |
| Average precision, curva PR | 0,685 | 0,711 | 0,441 |

| Pronóstico a +15 min | CO, ppm | H₂S, ppm | O₂, puntos porcentuales |
|---|---:|---:|---:|
| MAE modelo, total | 0,816 | 0,172 | 0,056 |
| MAE persistencia, total | 1,177 | 0,272 | 0,069 |
| MAE modelo antes del cruce | 17,808 | 5,591 | 1,551 |
| MAE persistencia antes del cruce | 30,176 | 9,965 | 1,979 |

Interpretación:

- **Horizonte de 15 minutos no significa aviso garantizado 15 minutos antes.** El modelo pregunta por una ventana futura; la anticipación observada varía.
- El 100 % en graduales corresponde a 26 eventos de CO, 20 de H₂S y solo 6 de O₂. No demuestra una tasa universal.
- Las medianas de anticipación excluyen eventos no detectados. Deben presentarse junto con recall.
- Los picos sin señales precursoras no se anticiparon en esta evaluación. Variables externas, como ventilación o actividad, podrían aportar precursores en otros escenarios; estos archivos no lo demuestran.
- El README raíz cita otras tasas de falsas alarmas. Para exponer esta versión, usar la tabla anterior y conservar el reporte original.
- Una probabilidad de cruce no es una probabilidad de accidente, intoxicación o fallecimiento.

## 4. Revisión crítica del entrenamiento y la inferencia

### 4.1 Datos sintéticos con relaciones demasiado favorables

`generate_history.py` introduce subidas suaves, propagación y cambios de temperatura/humedad relacionados con el tipo de evento. El modelo puede aprender las reglas del generador.

Además, los comentarios “el CO desplaza O₂” y la reducción artificial `min(0.02*amp, 0.9)` no deben presentarse como un modelo físico de dilución. Decenas de ppm de CO no desplazan por sí solas décimas de punto porcentual de O₂. En una combustión pueden coexistir CO alto y consumo de oxígeno, pero hace falta modelar proceso y ventilación.

Las etiquetas `ev_gas`/`ev_type` se sobrescriben si coinciden eventos: revisar el etiquetado por gas antes de interpretar rigurosamente el desglose por tipo.

### 4.2 Continuidad y datos faltantes

Se comprobó que:

- `regularize(...).interpolate(limit=5)` puede rellenar los primeros cinco minutos de un hueco mayor.
- La comprobación de `d30`, `std15` y `acc` puede aceptar una ventana con solo **23 minutos finales continuos** después de un hueco de ocho minutos.
- `WarningTracker` confirma dos observaciones con alta probabilidad aunque estén separadas diez minutos.

La interpolación lineal de un punto pasado también usa el extremo posterior del hueco. Es admisible como reconstrucción histórica identificada, pero no puede presentarse como dato que ya se conocía durante el corte.

Acciones: excluir ventanas inválidas según timestamps; registrar calidad y edad; reiniciar confirmación ante discontinuidad; evaluar entrenamiento y replay con la misma política causal de imputación. La serie de alarmas inmediatas debe conservar lecturas sin promediarlas ni interpolarlas.

### 4.3 Evaluación y configuración

- `evaluate_events()` confirma y agrupa episodios con una lógica distinta de `WarningTracker`, que incorpora histéresis. Reproducir la misma máquina de estados al evaluar el comportamiento operacional.
- Los bundles guardan `horizon` y `confirm`, pero el predictor utiliza constantes globales para el horizonte publicado y la confirmación. Entrenar con opciones distintas puede producir una descripción incorrecta.
- El `early_stopping='auto'` de HistGradientBoosting puede reservar internamente una fracción aleatoria del bloque de entrenamiento. El test externo sigue siendo temporal, pero conviene desactivar esa partición interna o proporcionar validación temporal compatible con la versión elegida.
- `predict_proba` no garantiza calibración. Incorporar Brier score, curvas de calibración y calibración sigmoid/isotónica sobre un bloque temporal separado si los datos lo permiten.
- Guardar versiones de librerías, huella del dataset, configuración de reglas, features, zona y fecha de entrenamiento. `requirements.txt` solo fija mínimos.

### 4.4 Sensores fijos frente a wearables

El modelo se entrena con sensores que permanecen en una zona. Un wearable cambia de posición y puede observar saltos al entrar en otro ambiente.

No convertir automáticamente cada wearable en un sensor fijo. Para exposición personal hacen falta segmentos de trayectoria, cambios de zona, identidad estable del dispositivo y un modelo validado para ese uso. Los promedios zonales actuales tampoco representan distancias ni dirección de ventilación.

## 5. Extender a los gases del detector

| Variable | Situación | Trabajo necesario |
|---|---|---|
| CO, H₂S | Modelos existentes | Unificar umbrales y revalidar con mediciones reales |
| O₂ bajo | Modelo existente | Mantener dirección de riesgo descendente; añadir mínimo de vecinos |
| O₂ alto | Sin modelo | Alarma explícita por enriquecimiento; modelo separado si hay datos |
| Combustibles `%LEL` | Sin modelo | Gas de calibración, respuesta del sensor y datos reales de combustibles |
| CH₄ `%vol` | Solo regla para sensores | Modelo propio si se mide CH₄ específicamente |
| CO₂ | Sin modelo | Rango de sensor adecuado, ventilación y etiquetas futuras específicas |
| NO₂ | Sin modelo; ni siquiera regla definida en Proteus | Resolver primero criterio de alarma y adquisición válida |
| Temperaturas/humedad | Variables auxiliares | Registrar origen y calidad; faltan datos de humedad en el detector práctico |
| BPM | Fuera del modelo actual | Tratar por separado; el BPM sintético de Velxio depende de la alarma y produciría circularidad |

## 6. Datos y método propuestos

1. **Unidad:** sensor fijo × minuto, manteniendo el histórico original de mayor frecuencia.
2. **Etiquetas:** cruce futuro de una regla versionada; un modelo por gas y horizonte. Para O₂ alto y bajo, objetivos diferentes.
3. **Features adicionales:** máximos/mínimos por minuto, cobertura de muestras, tiempo desde calibración, estado del sensor, velocidad/dirección del aire, ventiladores, puertas, equipos diésel, voladuras y sensores aguas arriba.
4. **Ventanas:** comenzar con 30–60 minutos; comparar horizontes 5/10/15 mediante los mismos eventos.
5. **Particiones:** tiempo primero, separación al menos igual al horizonte; además retener sectores/sensores completos para medir generalización espacial. Mantener un mismo incidente y su propagación en una partición.
6. **Comparadores:** persistencia, extrapolación de pendiente y regresión logística; después Random Forest y boosting. Seleccionar el modelo por resultados, no por nombre.
7. **Desbalance:** ponderación y selección de umbral dentro del entrenamiento/validación; no generar muestras mezclando ventanas del test.
8. **Selección operacional:** fijar un límite de falsas alarmas por sensor-día y maximizar detección con anticipación útil. F₂ puede orientar, pero no sustituye esa evaluación.
9. **Métricas:** recall por evento, PR-AUC/AP, precisión, falsas alarmas/sensor-día, anticipación, MAE cerca del cruce, cobertura de intervalos y porcentaje de tiempo sin predicción.
10. **Incertidumbre:** intervalos por bootstrap de días/incidentes, no por filas correlacionadas.

### Despliegue recomendado

```text
Dispositivo: medición + autodiagnóstico + alarma local
Edge: validación + reglas + almacenamiento duradero + inferencia ligera
Cloud: histórico + entrenamiento + evaluación + distribución versionada de modelos
```

Isolation Forest debe producir una **puntuación de anomalía**, acompañada de contexto; una fuga auténtica y un sensor averiado pueden verse anómalos de la misma manera. Las averías inequívocas —ausencia, saturación, fallo declarado— se detectan primero con diagnósticos deterministas.

TWA/STEL y exposición acumulada se calculan con concentración y duración bajo la política aplicable. No requieren ML; tampoco se obtiene una medida global de peligro sumando ppm, porcentaje de oxígeno y `%LEL`.

## 7. Ampliación: GPR, K-means y materiales

- **GPR:** estimar concentración futura y su incertidumbre; para interpolación espacial hacen falta coordenadas, calidad de posición y contexto del aire. Evaluar cobertura de intervalos, no solo MAE.
- **K-means:** descubrir perfiles de niveles/tendencias multigás; ajustar escalado y centroides solo con entrenamiento y validar estabilidad en periodos nuevos.
- **Histórico operacional:** unir mediciones, posiciones, actividades y resultados ML por tiempo e identificadores; conservar emisiones y versiones de cada predicción.
- **Hierro/minerales asociados:** CO, H₂S y O₂ no constituyen una firma exclusiva de hematita o magnetita. Contrastar con XRD, XRF/ensayos y operaciones; comprobar que los gases aportan información más allá de la ubicación.

La primera integración propuesta ejecuta GPR y K-means en paralelo sobre datos normalizados. Después se evalúa si las distancias a centroides mejoran el GP. El [documento 08](08_gpr_kmeans_operaciones_materiales.md) detalla datos, arquitectura, coste, piloto reproducible y validación.
