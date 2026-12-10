# 07. Validación y ruta de integración

## 1. Comprobaciones ejecutadas el 08/12/2026

| Comprobación | Resultado |
|---|---|
| Detector: `pytest -q -p no:cacheprovider` | **28 pruebas pasaron** |
| Motor: `test_rules.py` | **9 pruebas pasaron** |
| IA: `test_ai.py` | **4 pruebas pasaron** |
| CO=80 ppm y BPM ausente en `alarm_level()` | Devuelve `SENSOR_FAULT`; confirma el problema de prioridad |
| `classify(regla_CO, NaN)` | Devuelve `(None, None)`; dato inválido no se distingue de normal |
| Ventana de 51 min con hueco de ocho minutos | Historia final de 23 min y features requeridas aceptadas |
| Dos probabilidades altas separadas diez minutos | `WarningTracker` produce `early_warning` |

Las últimas cuatro son comprobaciones de diagnóstico: sus resultados identifican problemas, no criterios de aceptación satisfechos.

### Comprobación de los documentos entregados

- Los **9 archivos JSON de la entrega inicial** son sintácticamente válidos.
- El JSON Schema 2020-12 es válido; acepta los dos ejemplos propuestos.
- Se comprobó que rechaza unidad incorrecta de CO, lectura `valid` con valor `null` y trabajador asignado a un sensor fijo.
- Los ejemplos actuales de Proteus/serial pasan las funciones de validación existentes; los ejemplos wearable/sensor son aceptados por el motor existente.
- Los enlaces locales y anclas de los documentos Markdown se comprobaron correctamente.
- Entrega inicial: **18 archivos** en `comun/`, incluidos documentos, ejemplos y esquema.

### Entorno

- Python 3.12.
- Detector: entorno `.venv` ya existente en su carpeta.
- IA: entorno temporal independiente en `%LOCALAPPDATA%\Temp\opencode\minesafe-audit-20261208`.
- Dependencias de esa comprobación de IA: NumPy 2.5.5, pandas 3.1.2, scikit-learn 1.9.1 y joblib 1.6.0.
- En la revisión inicial no se reentrenaron los modelos ni se cargaron los `.joblib`; esas métricas proceden del JSON conservado. La ampliación GPR/K-means entrena comparadores offline, descritos en la sección 4.

No se volvió a ejecutar Proteus, un broker, TimescaleDB, AWS ni hardware RF. Las capturas MQTT/serial existentes se revisaron como evidencia previa.

### Comandos de pruebas existentes

Desde `Proteus/Practico/Detector-Gases-MQTT`:

```powershell
.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider
```

Desde `servicios/minesafe-engine`:

```powershell
py -3.12 -B test_rules.py
```

Desde `servicios/minesafe-ai`, en un Python con sus dependencias:

```powershell
python -B test_ai.py
```

### Reproducción de los problemas temporales

Código utilizado conceptualmente desde la carpeta de IA:

```python
import pandas as pd
from features import prepare, regularize, build_features
from predictor import trailing_minutes, WarningTracker

df = pd.DataFrame({
    "time": pd.date_range("2026-01-01", periods=51, freq="min", tz="UTC"),
    "sensor_id": "S1", "zone": "Mina",
    "co": 5.0, "h2s": 0.3, "o2": 20.8, "temp": 25.0, "hum": 60.0,
})
window = prepare(regularize(df.drop(index=range(20, 28))))
features = build_features(window, "co")
print(trailing_minutes(window["co"]))  # 23
print(features.iloc[-1][["d30", "std15", "acc"]].notna().all())  # True

tracker = WarningTracker()
row = {
    "sensor_id": "S1", "gas": "co", "rule_crossed": False,
    "prob": 0.9, "thr": 0.5, "time": pd.Timestamp("2026-01-01T00:00Z"),
}
print(tracker.update(row))  # (None, None)
row["time"] += pd.Timedelta(minutes=10)
print(tracker.update(row))  # ('early_warning', None)
```

## 2. Orden recomendado de trabajo

### Etapa 1 — Contrato y reglas

**Entregable:** política de umbrales versionada, contrato validado y registro de dispositivos.

Resolver H₂S, fronteras de CO/O₂, enriquecimiento de O₂, NO₂ y unidades LEL/CH₄. Separar calidad, salud del equipo y severidad del gas.

**Aceptación:** mismos datos y misma política producen la misma decisión en firmware/gateway/motor; un canal auxiliar ausente no elimina un peligro conocido.

### Etapa 2 — Detector hacia la capa de datos

**Entregable:** adaptador serial/MQTT legacy → contrato común → almacenamiento.

Mantener timestamp, identidad, calidad y JSON original. Implementar deduplicación, registro de huecos y outbox duradero. Definir vista de sensores fijos y flujo de wearables.

**Aceptación:** una captura práctica puede consultarse en la base normalizada y conserva las nueve magnitudes, unidades y eventos.

### Etapa 3 — Inferencia coherente

**Entregable:** predictor con configuración tomada del bundle, continuidad comprobada y evaluación que use la misma lógica de avisos.

**Aceptación:** no se confirma con minutos no consecutivos; un sensor sin historia/calidad suficiente se identifica como no evaluable; las métricas incluyen esa cobertura.

### Etapa 4 — Datos reales y comparación de modelos

**Entregable:** histórico trazable, eventos revisados y comparación temporal entre baselines, Random Forest y HistGradientBoosting.

**Aceptación:** anticipación y falsas alarmas medidas por incidente/día/sector; comparación contra persistencia; resultado en sensores/sectores retenidos; calibración documentada.

Isolation Forest se incorpora como señal de anomalía y se evalúa su utilidad, sin presentarlo como clasificador fiable de tipo de incidente.

### Etapa 5 — Piloto de comunicaciones

**Entregable:** plano, inventario RF, solución seleccionada, lista de equipos, presupuesto de enlace/tráfico y acta de pruebas.

**Aceptación:** cobertura medida, telemetría bajo carga, recuperación de cortes, alarma local independiente y trazabilidad hasta almacenamiento.

### Etapa 6 — Documento y exposición

Usar:

- capítulo IX: pipeline, distribución edge/cloud y evaluación ML;
- capítulo XIV: diseño físico y justificación del tramo con leaky feeder;
- capítulo XV: montaje realmente implementado;
- capítulo XVI: pruebas ejecutadas y sus límites;
- capítulo XVII: cotizaciones completas, inversión y operación.

## 3. Casos de aceptación que faltan

| Caso | Resultado esperado en la implementación integrada |
|---|---|
| CO alto + fallo de BPM/H₂S | Peligro confirmado y fallo visibles simultáneamente |
| NaN, infinito, fuera de rango | Rechazo/calidad inválida; no limpiar una alarma como si fuera normal |
| O₂ justo en límites y H₂S entre 5–10 ppm | Coincidencia entre todas las capas conforme a la política seleccionada |
| `%LEL` recibido | Unidad conservada; no convertido a CH₄ sin base documentada |
| Mensaje QoS 1 repetido | Una lectura lógica persistida |
| Muestra antigua después de una alarma nueva | No resolver la alarma por orden de llegada incorrecto |
| Reinicio de gateway/broker/motor | Recuperación de pendientes y estado conforme al diseño |
| Hueco de ocho minutos | Predicción marcada no disponible hasta cumplir la política de ventana |
| Avisos con minutos separados | Sin confirmación consecutiva falsa |
| Alarma durante pérdida de WAN | Detector y edge mantienen respuesta local |
| Carga nominal/proyectada y ráfaga simultánea | Latencia y pérdida dentro de objetivos definidos y medidos |

Los objetivos de RPO/RTO de almacenamiento no sustituyen el requisito de tiempo de respuesta de una alarma de gas. Este último debe medirse desde adquisición/detección local, no solo desde recepción en el servidor.

## 4. Ampliación ejecutada: GPR y K-means

El 08/12/2026 se ejecutó [experimentos/evaluar_gpr_kmeans.py](experimentos/evaluar_gpr_kmeans.py) sobre el histórico sintético existente.

```powershell
& "$env:LOCALAPPDATA\Temp\opencode\minesafe-audit-20261208\Scripts\python.exe" -B comun/experimentos/evaluar_gpr_kmeans.py
```

Resultados completos en [experimentos/resultado_gpr_kmeans.json](experimentos/resultado_gpr_kmeans.json), interpretación en [08_gpr_kmeans_operaciones_materiales.md](08_gpr_kmeans_operaciones_materiales.md).

| Comprobación/evaluación | Resultado |
|---|---|
| Dataset y trazabilidad | 777.600 filas; SHA-256 y versiones guardados |
| Calidad temporal de entrada | Grilla continua de 1 min por sensor, sin duplicados y con mediciones finitas |
| Separación de datos | Cortes globales 60/20/20 y purga de 60 min antes de fronteras; muestreo posterior |
| GPR | Tres gases de `S01`; dos kernels por gas, selección en validación; 12.945 filas de test por gas |
| Baselines del piloto | Persistencia y boosting nuevo con 1.000/38.805 filas, mismas features |
| Intervalos nominales del 95 % | Cobertura antes del cruce: CO 57,8 %, H₂S 100 % con bandas amplias, O₂ 0 % |
| K-means | K=3 seleccionado; silhouette de test 0,866 sobre 2.000 filas; perfiles sobre 155.520 filas |
| Materiales/ubicaciones reales | No evaluables con este CSV; diseño y requisitos definidos en el documento 08 |

El reporte es una ejecución nueva; los bundles y resultados previos de `servicios/minesafe-ai` se mantienen como evidencia de su evaluación original. El piloto entrena modelos en memoria y conserva un JSON de métricas, sin integrarse al servicio en vivo.

La ampliación añade tres archivos, para **21 archivos en `comun/`**: documento 08, script y reporte. Las dependencias exactas del piloto figuran en `versions` del JSON.

Se comprobaron la sintaxis del script, la coincidencia del SHA-256, la coherencia de selección/recuentos/métricas del reporte y **50 enlaces locales/anclas** de la documentación. Todas esas comprobaciones finalizaron correctamente.
