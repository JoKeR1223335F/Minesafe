# Simulador IoT de MineSafe

Instalar `requirements.txt` en un entorno virtual y usar el broker existente o levantar Mosquitto con `docker compose up -d mosquitto`. El simulador envía mensajes sintéticos por `shp/mina/wearable/<id>` y `shp/mina/sensor/<id>`; el broker de laboratorio no requiere credenciales.

```bash
python simulator.py --profile base --describe-profile
python simulator.py --workers 2 --sensors 2 --plan-zones --force-sos --duration 40
python simulator.py --profile base --duration 120
python simulator.py --profile pico --duration 120
```

| Perfil | Wearables | Sensores | Tasa teórica |
|---|---:|---:|---:|
| `base` | 1.200 / 10 s | 180 / 30 s | 126 msg/s |
| `pico` | 1.200 / 4 s | 180 / 12 s | 315 msg/s |
| `ano2` | 1.800 / 10 s | 260 / 30 s | 188,67 msg/s |
| `ano3` | 2.200 / 10 s | 350 / 30 s | 231,67 msg/s |

`--sensor-interval 60` usa el extremo lento de la propuesta; `--speed` permite variar la carga. Los intervalos del pico se aceleran para probar la capacidad, no representan la configuración de campo. `--plan-zones` genera zonas reconocidas en el plano Angular. Las coordenadas siguen siendo ficticias. `--force-sos` marca el primer mensaje de un portátil; `--force-event co` fuerza una concentración de CO. `--dry-run` imprime sin enviar.

Comparar los mensajes enviados con el incremento de `/api/health` en una instancia aislada de prueba. El caudal teórico no mide la capacidad del backend. Más criterios: [alineamiento con la propuesta](../../comun/09_alineamiento_propuesta.md).
