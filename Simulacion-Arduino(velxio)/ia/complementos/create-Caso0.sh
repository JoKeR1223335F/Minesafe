#!/bin/bash

IMAGE="minesafe-caso0:latest"

for i in $(seq 0 9); do
    docker run -d \
        --name "minesafe-caso${i}" \
        "$IMAGE"
done
