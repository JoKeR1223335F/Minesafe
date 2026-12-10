docker exec -it <contenedor> bash -c \
  "pip install -q requests websockets && python3 /app/run_headless.py /app/projects/proyecto.vlx 60"
