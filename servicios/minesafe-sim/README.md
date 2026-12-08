## Guia para ejecucion de este servicios:


### Preparara entorno venv 

```zsh
python -m venv .venv
source .venv/bin/activate        # en fish: source .venv/bin/activate.fish
pip install -r requirements.txt

```

### Levantar contenedor

``` zsh
docker compose up

```

### Ejecutar los dispositivos de sensores


``` zsh
python simulator.py --workers 1400 --sensors 20 --force-event co

```
