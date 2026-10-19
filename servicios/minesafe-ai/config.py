"""Configuración compartida del módulo de IA de MineSafe Cloud."""

TZ = "America/Lima"          # hora local de la operación (turnos, ciclos diarios)
HORIZON_MIN = 15             # cuántos minutos hacia adelante se predice
LOOKBACK_MIN = 60            # historia mínima necesaria para calcular las variables en vivo
CONFIRM_MIN = 2              # minutos consecutivos sobre el umbral del modelo para avisar

# Umbrales de ADVERTENCIA (warning) de las reglas del edge (minesafe-engine/rules_engine.py).
# Mantenerlos sincronizados: la IA intenta avisar ANTES de que se crucen.
#   op "gt": peligro si valor >= umbral   |   op "lt": peligro si valor < umbral
GASES = {
    "co":  {"op": "gt", "threshold": 25.0, "unit": "ppm", "name": "CO"},
    "h2s": {"op": "gt", "threshold": 10.0, "unit": "ppm", "name": "H2S"},
    "o2":  {"op": "lt", "threshold": 19.5, "unit": "%",   "name": "O2 bajo"},
}

# Columnas por minuto y sensor que usa el modelo
BASE_COLS = ["co", "h2s", "o2", "temp", "hum"]

ZONES = {"Mina": 0, "San Nicolas": 1, "San Juan": 2}

FORECAST_TOPIC = "shp/mina/forecast"
DEFAULT_DSN = "postgresql://minesafe:minesafe@localhost:5432/minesafe"
