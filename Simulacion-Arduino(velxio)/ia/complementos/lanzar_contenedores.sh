# copiar + dependencias (provisional; ver paso 6 para hacerlo permanente)
for i in $(seq 0 9); do
  docker cp run_headless.py minesafe-caso$i:/app/run_headless.py
  docker exec minesafe-caso$i pip install -q requests websockets
done

# lanzar 3 instancias de 5 min en cada caso, en segundo plano
for i in $(seq 0 9); do
  docker exec -d minesafe-caso$i sh -c \
    "python3 /app/run_headless.py /app/projects/proyecto.vlx 300 3 > /tmp/sim.log 2>&1"
done

# seguir un caso
docker exec minesafe-caso0 tail -f /tmp/sim.log
