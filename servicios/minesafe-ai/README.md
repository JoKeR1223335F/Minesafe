# minesafe-ai — Alerta temprana de gases

Predice, con 15 minutos de anticipación, si CO, H2S u O2 van a cruzar los umbrales de las
reglas del edge. Complementa a `minesafe-engine`; no lo reemplaza.

```bash
python -m venv .venv && source .venv/bin/activate   # fish: activate.fish
pip install -r requirements.txt
python test_ai.py                      # 4 pruebas
python generate_history.py             # data/history.csv (datos SINTÉTICOS)
python train.py                        # entrena y evalúa (~1 min) -> models/, reports/
python predictor.py replay             # demostración reproducible
python predictor.py live --mqtt-host localhost   # sobre TimescaleDB en vivo
```

Archivos: `config.py` (umbrales), `features.py` (variables y objetivos, compartidos por
entrenamiento e inferencia), `generate_history.py`, `train.py`, `predictor.py`, `test_ai.py`.
