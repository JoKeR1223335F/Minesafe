## Guia 

Requisitos:
- levantar el contenedor de minesafe-sim
- ejecutar el comandpo de minesafe-sim 


### Proceso para levantar el servicio

```
ls db/init.sql                 # debe existir como archivo
docker compose up -d
docker ps                      # minesafe-mqtt y minesafe-db
```

## Levantar entorno venv 

```
python -m venv .venv
source .venv/bin/activate      # fish: source .venv/bin/activate.fish
pip install -r requirements.txt

```
## Ejecucion de pruebas
```
python test_rules.py           # 9 pruebas OK
```
## Ejecucion de reglas 

```
# 4) Terminal 1: motor de reglas
python rules_engine.py

```

