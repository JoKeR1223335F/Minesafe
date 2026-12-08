#!/usr/bin/env bash
# caso : cantidad de simulaciones simultáneas (0 = no lanzar)
declare -A CANT=( [caso0]=10 [p1]=2 [p2]=0 [p3]=0 [p4]=0 [p5]=0 [p6]=0 )
DURACION=${DURACION:-300}

for c in "${!CANT[@]}"; do
  n=${CANT[$c]}
  [ "$n" -gt 0 ] || continue
  docker rm -f minesafe-$c 2>/dev/null
  docker run -d --name minesafe-$c --network minesafe \
    -e VELXIO_URL=http://localhost \
    -e MQTT_HOST=minesafe-mqtt \
    -e SIM_COUNT=$n -e SIM_DURATION=$DURACION \
    minesafe-$c:latest
  echo "minesafe-$c → $n simulaciones"
done
