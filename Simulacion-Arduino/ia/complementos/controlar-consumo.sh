docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}"

# límite por contenedor para que uno no se coma la máquina
docker update --cpus 2 --memory 3g minesafe-caso0
