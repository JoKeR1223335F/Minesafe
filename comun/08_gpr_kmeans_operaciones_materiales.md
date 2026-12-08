# 08. GPR y K-means: histórico operacional, gases, ubicación y materiales

**Evaluación: 08/12/2026.** GPR significa **regresión por procesos gaussianos**, según la aclaración del usuario. Material objetivo: **hierro y minerales asociados**.

## 1. Recomendación

**Incorporar GPR como candidato para estimación de concentraciones con incertidumbre y K-means para explorar patrones gaseosos del histórico.** Relacionar sus resultados con operaciones, posiciones y muestras geológicas mediante tiempo e identificadores trazables.

La atribución de un material requiere un tercer paso: comprobar la asociación con muestras identificadas independientemente. **Una agrupación de gases no demuestra que se haya detectado hierro, hematita o magnetita.**

| Necesidad | Componente | Resultado esperado |
|---|---|---|
| Conservar operaciones y mediciones | PostgreSQL/TimescaleDB + archivo duradero | Histórico consultable, reproducible y versionado |
| Estimar concentración a +5/+10/+15 min | GPR, comparado con persistencia y boosting | Media e intervalo predictivo por gas |
| Estimar concentración entre puntos observados | GPR espacial/espaciotemporal, con posiciones válidas | Mapa estimado con incertidumbre y cobertura |
| Descubrir situaciones recurrentes | K-means; MiniBatchKMeans para volumen grande | Perfiles de gases, frecuencias, duración y transiciones |
| Analizar exposición por recorrido | Concentración + trayectoria + duración | Exposición por gas y porcentaje de recorrido observado |
| Investigar material asociado | Muestras XRD/XRF/ensayo + contexto + validación independiente | Asociación comprobada o resultado no concluyente |
| Detectar peligro inmediato | Reglas locales existentes, una vez unificadas | Alarma basada en medición válida |

**GPR y K-means analizan el histórico; la base de datos es la que lo conserva.** La recomendación inicial de HistGradientBoosting del [documento 02](02_machine_learning.md) sigue siendo el punto de comparación para anticipación de peligro.

## 2. Qué datos existen y qué falta

| Evidencia local | Utilidad actual | Limitación para esta ampliación |
|---|---|---|
| `servicios/minesafe-ai/data/history.csv` | 777.600 filas; 12 sensores; 45 días, del 01/08 al 14/09/2026; CO, H₂S, O₂, temperatura y humedad | Todo sintético; sin coordenadas, actividad operacional ni mineral identificado |
| `features.py` | Retardos, ventanas causales y agregados por zona | Los vecinos son zonales; no se conoce distancia, viento ni conectividad física |
| `generate_history.py` | Eventos graduales, abruptos y propagados | `ev_type` identifica un evento del generador, no voladura real ni material |
| `wearable_telemetry` en `db/init.sql` | Campos de trabajador, dispositivo, latitud, longitud y gases | Sin cota, precisión, método de posicionamiento ni asociación geológica |
| `sensor_telemetry` en `db/init.sql` | Telemetría fija consultada por la IA | Sin posición física del sensor ni historial de sus traslados |
| `simulator.py` y firmware Velxio | Demostración de mensajes de ubicación | Movimiento aleatorio o coordenadas constantes; no trayectorias reales validadas |
| Contrato común `1.0.0-draft` | Identidad, gases, unidades, calidad y tiempo | Todavía no incluye el contexto espacial/operacional detallado |

No se encontraron implementaciones de `GaussianProcessRegressor`, `KMeans` o `MiniBatchKMeans` en los servicios revisados. El piloto de esta ampliación está en [experimentos/evaluar_gpr_kmeans.py](experimentos/evaluar_gpr_kmeans.py).

## 3. Hierro y minerales asociados: alcance de la inferencia

### 3.1 Qué puede significar un patrón gaseoso

La hematita, Fe₂O₃, y la magnetita, Fe₃O₄, son minerales de hierro. Su extracción mecánica ordinaria no proporciona, por sí sola, una firma gaseosa exclusiva en los canales CO/H₂S/O₂ del proyecto. La medición de estos gases tampoco mide directamente la ley de Fe.

| Observación | Hipótesis a contrastar | Evidencia adicional |
|---|---|---|
| CO y NO₂ aumentan después de una voladura | Gases de la operación | Hora y posición de voladura, condiciones de dispersión y sensores aguas arriba |
| CO/CO₂ asociados al paso o trabajo de maquinaria | Combustión y condiciones de ventilación | Actividad/equipo, viento o ventilación, medición de referencia |
| H₂S recurrente cerca de agua o material sulfurado | Fuente de H₂S que necesita identificación | Muestreo de agua/roca, química y proceso; revisión de interferencias |
| Descenso de O₂ | Consumo o desplazamiento de oxígeno | Otros gases, ventilación, actividad y calidad instrumental |
| Patrón repetido en un frente con mineral identificado | Asociación entre contexto, operación y material | Repetición en frentes independientes y controles con otras litologías |

NIOSH documenta CO y óxidos de nitrógeno como productos de voladuras; OSHA describe múltiples fuentes de H₂S. Por tanto, ninguno de estos patrones es exclusivo de un mineral [F21–F22](06_fuentes.md#f21-gases-de-voladura). **H₂S no equivale a “pirita detectada”, y ausencia de H₂S no descarta sulfuros.**

### 3.2 Etiquetas que permitirían investigarlo

1. Identificar muestras mediante `sample_id`, lugar/volumen representado, fecha, frente y lote.
2. Obtener **XRD** para fases minerales y, según el objetivo, **XRF o ensayo químico** para composición elemental/ley de Fe. XRF elemental por sí sola no distingue hematita de magnetita.
3. Registrar mezclas y abundancias: un frente puede contener varias fases; no forzar una única clase mineral si la referencia es una mezcla.
4. Vincular episodios de gas con esas muestras mediante operación, distancia, transporte del aire y desfase temporal. Conservar método e incertidumbre de la asociación.
5. Repetir observaciones del mismo material bajo distintas operaciones y de distintos materiales bajo operaciones comparables.
6. Comparar modelos **solo operación**, **solo ubicación/geología** y **operación + ubicación + gases**. Los gases deben aportar información adicional en frentes retenidos.

USGS describe XRD, XRF y refinamiento Rietveld para caracterización mineralógica [F23–F24](06_fuentes.md#f23-identificación-mineralógica). La precisión de un sensor de gases no sustituye esa referencia.

Con suficientes etiquetas, se puede evaluar un **clasificador supervisado** de material o un regresor de ley/abundancia, con incertidumbre y posibilidad de resultado no concluyente. Es una investigación posterior: hoy no existe un dataset local para entrenarlo ni para calcular su precisión.

## 4. Uso propuesto de GPR

### 4.1 Dos problemas diferentes

**Pronóstico temporal:** con información disponible hasta `t`, estimar `concentración(t+h)` para un horizonte definido. Se puede conservar el objetivo actual `delta = gas(t+h) − gas(t)`.

**Estimación espaciotemporal:** estimar `concentración(x,y,z,t)` en posiciones no instrumentadas, condicionada a observaciones válidas y a la física del escenario. La posición del trabajador sirve para consultar el campo estimado; si porta un detector, aporta además una observación localizada.

Para replay operativo se usan únicamente observaciones recibidas hasta el momento de emisión. Una reconstrucción retrospectiva puede incorporar información posterior, pero debe guardar `analysis_mode=retrospective` y su fecha de cálculo.

### 4.2 Entradas y kernel

- Por gas: concentración, pendientes y ventanas de 5/15/30 min; calidad y edad del dato.
- Contexto: temperatura, humedad, tiempo desde calibración y actividad conocida.
- Espacio: coordenadas métricas, cota, frente/sector y método/precisión de posicionamiento.
- Transporte: componentes del viento en tajo abierto; velocidad/dirección de aire, ventiladores y conectividad de galerías si corresponde.
- Operaciones: actividad en curso, equipos, voladuras ya realizadas y planes que realmente se conocían en `t`; no usar retrospectivamente la hora real de una operación futura.

Comenzar con `StandardScaler` y `ConstantKernel × Matern(nu=1.5) + WhiteKernel`, comparando RBF. Ajustar el escalador y los hiperparámetros dentro del bloque de entrenamiento. Para modelos espaciales posteriores, usar escalas diferenciadas de espacio, tiempo y contexto, y evaluar kernels compuestos [F19](06_fuentes.md#f19-regresión-por-procesos-gaussianos).

Una codificación `zona=0,1,2` no define una distancia física. En galerías, dos puntos cercanos en línea recta pueden estar separados por roca: comenzar por componentes de ventilación y covariables físicas. Sustituir directamente distancia euclídea por distancia de grafo en cualquier kernel no garantiza una matriz de covarianza válida.

### 4.3 Incertidumbre

- Obtener media y desviación predictiva con `predict(..., return_std=True)`.
- Un intervalo nominal del 95 % no garantiza cobertura del 95 % en campo: medir cobertura y anchura por gas, sector, régimen y proximidad al umbral.
- Distinguir incertidumbre de la función latente y de una nueva medición. En scikit-learn, `alpha` regulariza/representa ruido de entrenamiento; no añade automáticamente todo el ruido futuro al intervalo. Un `WhiteKernel` modela ruido de observación bajo sus supuestos.
- La posición incierta, la deriva y la incertidumbre de hiperparámetros no quedan completamente representadas en el GP estándar con entradas exactas y parámetros optimizados.
- La probabilidad marginal de superar un umbral **en `t+15`** no es la probabilidad de cruzarlo **en cualquier instante de los próximos 15 minutos**. Para esta última hacen falta una distribución temporal conjunta o un clasificador específico.
- Para concentraciones no negativas se pueden evaluar transformaciones apropiadas. Recortar una predicción o intervalo cambia su interpretación y debe validarse.

GPR puede regresar hacia su media previa fuera de datos conocidos; una banda estrecha calculada por un modelo mal especificado no demuestra un ambiente seguro. Registrar cobertura espacial/temporal, distancia a observaciones y estado de disponibilidad de la predicción.

### 4.4 Coste y despliegue

El GP exacto cuesta aproximadamente **O(n³)** al entrenar y **O(n²)** en memoria. Para 777.600 filas, una sola matriz densa `float64` ocuparía aproximadamente **4,84 TB decimales**, antes de factorización y copias.

Propuesta: comenzar con ventanas o conjuntos locales limitados, por gas y dominio físico; comparar presupuestos de 500/1.000/2.000 observaciones representativas. Evitar perder todos los incidentes raros al reducir datos. Si aporta mejoras, estudiar GP disperso/variacional con puntos inductores; el `GaussianProcessRegressor` de scikit-learn es exacto, no implementa por sí mismo esa aproximación.

Entrenar en cloud. Medir RAM, tiempo de actualización y latencia de inferencia antes de decidir qué modelo se distribuye al edge.

## 5. Uso propuesto de K-means

### 5.1 Unidad de análisis

Usar inicialmente **ventana de observación × dispositivo/posición**, y resumir después por episodio, operación y frente. Mantener el vector de gases con unidades originales y su representación transformada.

Para firmas gaseosas:

1. Validar sensores, unidades, tiempo y cobertura. No reemplazar una lectura faltante por cero.
2. Crear niveles, cambios y estadísticos de ventanas **pasadas**; incluir otros gases solo cuando realmente se midan.
3. Evaluar `log1p` para gases positivos y escalado Standard/Robust según distribución; para O₂ representar su nivel o déficit de forma explícita.
4. Ajustar transformación y centroides solo con entrenamiento.
5. Comparar `K=2…8` como rango exploratorio, múltiples inicializaciones y periodos independientes.
6. Examinar silhouette, estabilidad entre semillas y bloques temporales, tamaños y perfiles de cada grupo.
7. Interpretar los grupos con operaciones y muestras etiquetadas **después** del ajuste.

Para que ubicación no domine por sus unidades, comenzar agrupando gases y **cruzar después** los grupos con el mapa y las operaciones. Si se desea un clustering espaciotemporal conjunto, definir y validar pesos de cada bloque de variables. No usar `worker_id` como distancia ni como indicador de composición mineral.

### 5.2 Interpretación operacional

Un resultado útil sería un perfil descriptivo como “CO alto con pendiente ascendente”, acompañado de duración, gas, frente, condiciones del aire y contexto conocido. Nombres como “post-voladura” solo se asignan cuando el registro operacional respalda esa interpretación.

- `cluster_id=3` es una etiqueta arbitraria; no significa gravedad 3 ni material 3.
- Distancia al centroide no es probabilidad de material.
- K-means asigna todos los puntos a algún grupo. Añadir un estado de patrón no representado mediante distancias/criterios validados; no considerarlo automáticamente una fuga.
- K-means favorece grupos compactos en la métrica elegida; puede separar intensidad de un mismo proceso en vez de fuentes distintas.
- Un grupo muy pequeño puede ser un fallo, un incidente o ruido. Revisar lecturas y contexto.
- Para muchos datos, comparar MiniBatchKMeans y un muestreo por episodios/días que no deje dominar a los periodos largos de fondo.
- Versionar escalador y centroides; los IDs pueden cambiar al reentrenar. Conservar versión y correspondencia de perfiles en los informes históricos.

Ver [F20](06_fuentes.md#f20-k-means) para implementación, inicializaciones y evaluación.

## 6. Cómo integrarlos

```text
Sensores fijos + detectores portátiles + posicionamiento
                  + operaciones + aire + muestras geológicas
                                  |
            Validación, relojes, calidad y normalización
                                  |
                 Histórico trazable + vistas causales
                    /                  |                \
       Reglas / boosting          GPR por gas          K-means
       peligro y anticipación     media/intervalo      perfiles
                    \                  |                /
                Unión por tiempo, lugar, operación y versión
                                  |
       Mapa / resumen operacional / exposición / asociación revisada
```

### Orden de integración

1. **En paralelo:** GPR y K-means analizan las mismas observaciones válidas y publican resultados independientes. Es la primera integración recomendada.
2. **Ablación posterior:** comparar GPR base frente a GPR con distancias a centroides. Los centroides se ajustan dentro de cada partición de entrenamiento; no codificar el ID como variable ordinal.
3. **Especialización posterior:** evaluar un GP por régimen solo si cada grupo tiene suficientes episodios independientes. Requiere gestionar cambios de grupo e incertidumbre de asignación.
4. **Residuos:** si se agrupan errores del pronóstico, usar predicciones emitidas antes de observar el resultado o residuos fuera de muestra. Los residuos de ajuste del propio entrenamiento darían una imagen demasiado favorable.

Interpolar muchos puntos con GPR y tratarlos como nuevas mediciones independientes para K-means inflaría artificialmente la evidencia. Conservar origen `measured/estimated`, incertidumbre y soporte de cada punto; preferir observaciones reales para aprender perfiles.

## 7. Histórico y contexto espacial propuestos

Diseño documental para ampliar la persistencia; requiere migraciones y consumidores.

| Entidad | Campos principales | Vinculación |
|---|---|---|
| Mediciones normalizadas | `message_id`, adquisición/recepción UTC, `device_id`, gas, valor, unidad, calidad, calibración | Contrato común y payload original |
| Instalaciones/asignaciones | Dispositivo, posición fija o trabajador asignado, `valid_from`, `valid_to` | Evita atribuir retrospectivamente una posición o persona nueva a lecturas antiguas |
| Observaciones de posición | `location_id`, dispositivo, tiempo, `x_m/y_m/z_m`, `crs_id`, sector/frente/nivel, método, error y calidad | Localización del detector en el momento de medir |
| Operaciones | `operation_id`, tipo, inicio/fin, `recorded_at`, geometría/frente, equipos, plan/ejecución y versión | Permite distinguir datos conocidos en vivo de anotaciones posteriores |
| Aire/ventilación | Tiempo/lugar, componentes de velocidad, ventilador/puerta, fuente/calidad | Contexto para transporte y dispersión |
| Muestras de material | `sample_id`, posición/volumen/lote, tiempo, XRD/XRF/ensayo, fases/abundancias, ley Fe, resultado y fecha disponible | Referencia independiente |
| Asociaciones de muestra | Episodio/operación, `sample_id`, método, distancia, desfase y confianza de asociación | Relación potencialmente muchos-a-muchos |
| Predicciones GPR | Emisión, instante objetivo, gas, media, desviación/límites, unidad, modelo, modo y soporte | Conservar lo pronosticado entonces, sin reemplazarlo con un cálculo posterior |
| Asignaciones K-means | Ventana/observación, grupo, distancia, patrón no representado, modelo/transformación | Perfiles históricos comparables por versión |
| Resumen operacional | Operación/frente/turno, cobertura, picos, exposición por gas, duración de perfiles, muestras relacionadas | Vista derivada reconstruible |

### Localización y uniones temporales

- En tajo abierto: GNSS u otra solución validada, elevación, precisión y sistema de referencia transformable a coordenadas métricas.
- En zonas interiores/subterráneas: solución de posicionamiento independiente, por ejemplo UWB con anclas o identificadores de zona. El cable leaky feeder transporta comunicaciones; por sí solo no entrega coordenadas.
- Si solo se conoce un sector, conservar resolución de sector. No inventar coordenadas precisas a partir de su centro.
- Unir cada lectura con una localización válida del mismo dispositivo y su asignación vigente, mediante unión temporal causal (`as-of` hacia atrás) con tolerancia de edad.
- Ajustar tolerancia según frecuencia, velocidad de desplazamiento y error admisible. Una ubicación de un minuto atrás puede no representar al trabajador actual.
- Considerar tiempo de respuesta del sensor y, si existe, retardo de la línea de muestreo: un detector móvil puede responder a gas encontrado antes.
- Sin ubicación válida, el gas sigue siendo una medición; su representación espacial pasa a no disponible.

**El lugar donde el trabajador mide gas no es necesariamente el lugar donde se originó.** La localización de una fuente requiere varias observaciones, transporte del aire y verificación; la proximidad a una muestra no demuestra causalidad.

Para exposición, integrar por gas `Σ concentración_i × duración_i` y conservar cobertura y huecos. Un valor estimado por mapa debe identificarse como estimado. No sumar directamente ppm de gases diferentes con `%vol` de O₂.

### Comunicación

El contrato `1.0.0-draft` usa `additionalProperties=false`: no acepta añadir silenciosamente `location` u `operation_id`. La ampliación requiere una versión nueva o mensajes de contexto separados con su propio esquema.

Propuesta inicial: eventos de posición y operaciones vinculados por dispositivo, tiempo e identificadores; el almacén realiza la asociación. Los resultados ML necesitan modelo/versión, emisión, instante objetivo, unidad y estado de calidad. **Un resultado de material no evaluado debe ser `null/not_evaluated`, no una clase inventada a partir del cluster.**

Ver [04_comunicacion.md](04_comunicacion.md) para la normalización previa.

## 8. Piloto reproducible con los datos actuales

Script: [evaluar_gpr_kmeans.py](experimentos/evaluar_gpr_kmeans.py). Reporte: [resultado_gpr_kmeans.json](experimentos/resultado_gpr_kmeans.json).

Desde la raíz, con las dependencias de `minesafe-ai` disponibles:

```powershell
python -B comun/experimentos/evaluar_gpr_kmeans.py
```

### Protocolo

- Dataset existente, sin generar etiquetas de materiales ni posiciones ficticias.
- División **global por timestamp 60/20/20**, anterior al muestreo; purga de 60 min de orígenes antes de las dos fronteras.
- Continuidad de un minuto, ausencia de duplicados y valores finitos comprobados; sin imputación.
- GPR: sensor fijo `S01`, tres gases, 1.000 filas de entrenamiento muestreadas uniformemente, hasta 2.000 de validación y todas las filas elegibles del test.
- Diez features del módulo existente: nivel, `d5/d15`, media15, máximo/media de vecinos zonales, temperatura/humedad y hora cíclica.
- Objetivo a +15 min; candidatos Matérn 1,5 y RBF con ruido blanco. Selección por MAE de validación; sin reajustar con el test.
- Comparadores nuevos: persistencia, HistGradientBoosting con la misma muestra y con todo el entrenamiento de `S01`. Ambos usan las mismas diez features y `early_stopping=False`.
- K-means: todos los sensores; CO/H₂S/O₂ y cambios a 5 min, escalados con 30.000 filas de entrenamiento. `K=2…6`, diez inicializaciones; selección por silhouette en 2.000 filas de validación.
- Se guardan perfiles, estabilidad entre semillas, métricas del test, versiones, semilla y SHA-256 del CSV. Las etiquetas sintéticas se usan únicamente para describir perfiles a posteriori.

### Alcance de esta prueba

Es una evaluación preliminar de los componentes. El modelo espacial, el híbrido GPR + distancias a centroides y la atribución de hierro/minerales necesitan los datos y experimentos descritos arriba.

El muestreo uniforme limita el coste del GP, pero puede dejar pocos incidentes raros. El test temporal incluye los mismos sensores; no mide generalización a un frente nuevo. El criterio de MAE/silhouette global puede favorecer el fondo normal, por lo que se examinan también ventanas previas al cruce y tamaños de grupos.

### Resultados ejecutados

Test de GPR: **12.945 minutos de `S01` por gas**, del 06/09/2026 al 14/09/2026, con origen de pronóstico hasta las 23:44 UTC. Entrenamiento disponible: 38.805 filas; GPR utiliza la muestra de 1.000.

| MAE a +15 min, todo el test | CO, ppm | H₂S, ppm | O₂, puntos porcentuales |
|---|---:|---:|---:|
| Persistencia | 0,796 | 0,216 | 0,0619 |
| GPR, 1.000 filas | 0,738 | 0,420 | 0,0535 |
| Boosting, mismas 1.000 filas | 0,935 | 0,338 | 0,0628 |
| Boosting, 38.805 filas | 0,702 | 0,163 | 0,0560 |

GPR mejoró el MAE global frente a persistencia en CO/O₂ y empeoró en H₂S. Frente a boosting con todo el entrenamiento, obtuvo menor MAE global solo en O₂. Se seleccionó Matérn para CO/H₂S y RBF para O₂; la diferencia de validación entre kernels para O₂ fue mínima.

**El resultado cambia cerca del peligro:**

| Intervalo nominal del 95 % de GPR | CO | H₂S | O₂ bajo |
|---|---:|---:|---:|
| Cobertura en todo el test | 99,1 % | 96,6 % | 98,8 % |
| Minutos seguros con cruce en los siguientes 15 min | 45 | 60 | 15 |
| Cobertura en esos minutos | 57,8 % | 100 % | **0 %** |
| Anchura media en esos minutos | 22,29 ppm | 29,51 ppm | 0,464 puntos porcentuales |
| MAE GPR en esos minutos | 11,31 ppm | 7,43 ppm | 1,601 puntos porcentuales |
| MAE persistencia en esos minutos | 23,75 ppm | 7,73 ppm | 1,107 puntos porcentuales |
| MAE boosting, entrenamiento completo, en esos minutos | 14,12 ppm | 4,33 ppm | 0,680 puntos porcentuales |

Son **minutos correlacionados, no cantidades de incidentes independientes**. La cobertura se refiere a la concentración observada en `t+15`, condicionada a que hubo un cruce en la ventana futura. No mide probabilidad de accidente ni detección por evento.

La cobertura global elevada oculta fallos en ventanas relevantes. El 100 % de H₂S coincide con bandas de casi 30 ppm de anchura: cobertura alta no implica precisión útil. Este GP necesita mejor representación de incidentes y evaluación/calibración por régimen antes de apoyar decisiones operacionales.

**K-means:** seleccionado `K=3`; silhouette de validación **0,897** y de test **0,866**, ambas sobre muestras de 2.000 filas. ARI entre dos semillas alternativas y la principal: **1,0** en validación.

| Grupo de esta versión | Filas del test | Porcentaje | Medianas CO / H₂S / O₂ en test | Descripción |
|---|---:|---:|---|---|
| 0 | 152.785 | 98,24 % | 3,79 ppm / 0,499 ppm / 20,846 %vol | Fondo predominante; también contiene eventos |
| 1 | 1.596 | 1,03 % | 36,31 ppm / 0,502 ppm / 20,205 %vol | CO elevado predominante |
| 2 | 1.139 | 0,73 % | 4,03 ppm / 13,132 ppm / 20,809 %vol | H₂S elevado predominante |

El grupo 0 contiene **8.556 filas etiquetadas como algún evento sintético**, además de fondo. No debe llamarse “seguro”. El ajuste tampoco obtuvo un grupo exclusivo de O₂ bajo. Silhouette alto y estabilidad entre semillas describen la geometría de estos datos; no demuestran clases operacionales o minerales.

La relación CO/O₂ del generador, cuestionada en el documento 02, también influye en los patrones. `ev_type` puede sobrescribirse al superponerse eventos: sus recuentos son descriptivos del archivo.

**Decisión a partir del piloto:** conservar boosting como referencia; continuar GPR como candidato local condicionado a mejorar comportamiento cerca del umbral, y K-means como herramienta exploratoria. La identificación de materiales y el beneficio del modelo híbrido permanecen sin evaluar.

El JSON es la evidencia numérica reproducible. Estas cifras no son directamente comparables con el reporte histórico del servicio: cambian cohortes, features y presupuesto de entrenamiento.

## 9. Evaluación necesaria para la integración de campo

| Pregunta | Experimento | Métricas/criterio |
|---|---|---|
| ¿GPR aporta al pronóstico? | Persistencia, tendencia, boosting y GPR en los mismos cortes | MAE/RMSE por gas, régimen y proximidad al umbral; coste |
| ¿La incertidumbre es útil? | Intervalos sobre periodos futuros y sectores retenidos | Cobertura nominal/observada, anchura, score probabilístico y disponibilidad |
| ¿El mapa generaliza? | Retener sensores/sectores completos con separación espacial | Error por distancia, precisión de posición y estado de ventilación |
| ¿Los grupos son persistentes? | Ajuste en pasado, evaluación en nuevos turnos/meses | Silhouette, estabilidad temporal, tamaño, duración y revisión operacional |
| ¿Combinar algoritmos ayuda? | GPR base vs. GPR + distancias a centroides vs. GP por régimen | Mismas particiones, episodios y presupuesto; mejora respecto a base |
| ¿Los gases aportan información mineralógica? | Baselines de operación/ubicación vs. modelo con gases | Incremento en frentes y campañas independientes con material confirmado |
| ¿Se puede clasificar material? | Referencias de laboratorio separadas por frente/lote | Macro-F1, precisión/recall por material, matriz de confusión, calibración y abstención |
| ¿Se estima ley de Fe/abundancia? | Comparar con ensayo/XRD independiente | MAE/RMSE en unidades de ley/abundancia y cobertura del intervalo |
| ¿La exposición estimada es fiable? | Contrastar mapa/recorrido con detector personal de referencia | Error por gas, cobertura temporal y efecto de incertidumbre de posición |

Mantener un incidente y su propagación, una muestra/lote y ventanas superpuestas en la misma partición. Usar separación temporal compatible con lookback, horizonte y duración del evento; 60 min del piloto no es una regla universal. Para intervalos de las métricas, remuestrear días, operaciones o incidentes completos, no filas altamente correlacionadas.

Antes del test final, fijar criterios operacionales: mejora mínima frente a baseline, cobertura de datos, anchura útil del intervalo y límites de falsas alarmas. La evaluación de anticipación debe reproducir la máquina de estados de alertas del servicio.

## 10. Decisión y secuencia

1. **Ahora:** incorporar los dos algoritmos como líneas de evaluación; usar el piloto para documentar viabilidad y límites con datos sintéticos.
2. **Adquisición:** incorporar posiciones con calidad, operaciones, aire y muestras identificadas al histórico normalizado.
3. **Piloto de campo:** comparar GPR y boosting, construir perfiles K-means e informes por operación/frente con cobertura explícita.
4. **Investigación de materiales:** medir si los gases añaden señal sobre operación y ubicación en frentes independientes.
5. **Integración operacional:** promover únicamente componentes que demuestren utilidad, con modelo, datos y resultados versionados.

**Conclusión:** GPR y K-means son candidatos coherentes para pronóstico, mapas estimados y patrones operacionales. La identificación de hierro o minerales asociados sigue siendo una hipótesis a validar con geología y muestras; los datos actuales no permiten afirmarla.
