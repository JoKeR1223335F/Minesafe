# Perfiles de emergencia MineSafe (6 contenedores Velxio)

## Levantar
    cd ~/minesafe          # carpeta con docker-compose.yml y mosquitto.conf de esta entrega
    docker compose up -d --remove-orphans
    docker ps

## Cargar cada perfil (una vez por contenedor)
Abrir http://localhost:PUERTO, importar el .vlx correspondiente, compilar y ejecutar.
Cada puerto es un origen distinto: el navegador guarda cada proyecto por separado.

## Escuchar todos los dispositivos
    docker exec -it minesafe-mqtt mosquitto_sub -t 'shp/mina/wearable/#' -v
## Escuchar uno solo
    docker exec -it minesafe-mqtt mosquitto_sub -t 'shp/mina/wearable/<DEVICE_ID>' -v

## Apagar / encender uno
    docker stop velxio-p3-metano
    docker start velxio-p3-metano
