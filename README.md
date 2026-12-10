# MineSafe Cloud

Plataforma inteligente basada en IoT y Cloud Computing para el monitoreo y prevención de riesgos en trabajadores mineros de Shougang Hierro Perú S.A.A. Prototipo académico de **Servicios Cloud, UTP · Ica, 2026**.

La referencia es la [propuesta de 95 páginas](PROYECTO%20CLOUD%20%283%29.pdf). La [matriz de alineamiento](comun/09_alineamiento_propuesta.md) vincula sus requisitos con código, pruebas y objetivos de producción.

```text
Portátiles / sensores fijos / Proteus
                  │ MQTT
                  ▼
Edge: FastAPI + reglas → alertas MQTT y Angular por SSE/WS
                  │
 PostgreSQL/TimescaleDB local → cola persistente → réplica cloud opcional
                  │                                  │
       ML e informes de incidentes          Histórico y analítica
```

## Ejecutar el prototipo

1. Desde `servicios/minesafe-engine`, ejecutar `docker compose up -d timescaledb`.
2. Iniciar **un** broker MQTT. Para usar el simulador de carga, ejecutar `docker compose up -d mosquitto` en [`servicios/minesafe-sim`](servicios/minesafe-sim/README.md). Para el banco Proteus, seguir la ruta indicada en el [manual del backend](servicios/minesafe-backend/README.md).
3. Ejecutar `.\run.ps1` desde `servicios/minesafe-backend` (Windows, Python 3.12). La primera vez crea el entorno, instala dependencias y entrena los modelos si faltan. La API queda en <http://127.0.0.1:8000/docs> y usa el TimescaleDB compartido.
4. Desde `vistas/MineSafe`, ejecutar `npm install` y `npm start`. Abrir <http://localhost:4200/inicio> y usar **Configuración → Conectar backend local** si el navegador conserva ajustes anteriores.

Para probar con pocos dispositivos: `python simulator.py --workers 2 --sensors 2 --plan-zones --force-sos --duration 40`. El SOS de demostración se verá en **Alertas**. Tras cerrar una alerta crítica con observación, se puede descargar el informe del incidente. **Reportes de IA** contiene las situaciones detectadas por los modelos.

| Ruta del repositorio | Función |
|---|---|
| [`servicios/minesafe-backend`](servicios/minesafe-backend/README.md) | Ingesta, reglas Edge, API, usuarios, histórico, ML y sincronización |
| [`servicios/minesafe-engine`](servicios/minesafe-engine/README.md) | Esquema compartido, TimescaleDB y motor MQTT original |
| [`servicios/minesafe-sim`](servicios/minesafe-sim/README.md) | Generador de carga y escenarios IoT |
| [`servicios/minesafe-ai`](servicios/minesafe-ai/README.md) | Servicio ML original y datos de entrenamiento |
| [`vistas/MineSafe`](vistas/MineSafe/README.md) | Frontend Angular del prototipo |
| [`minesafe-infra`](minesafe-infra/k8s/README.md) | Despliegues EKS, AKS y Edge con Helm; [capacidad y continuidad](minesafe-infra/k8s/OPERACION.md) |

La demostración usa sensores simulados y un plano didáctico. Las coordenadas reportadas son datos del emisor; Proteus no mide posición. El dimensionamiento, la disponibilidad multi-zona y los RPO/RTO de la propuesta son **objetivos de aceptación**. Una prueba local no acredita un despliegue en Shougang ni certificación operativa.
