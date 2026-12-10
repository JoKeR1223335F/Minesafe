FROM ghcr.io/davidmonterocrespo24/velxio:master

ARG VLX_FILE
LABEL org.opencontainers.image.title="minesafe-${VLX_FILE}"

WORKDIR /app

COPY ${VLX_FILE} /app/projects/proyecto.vlx
COPY run_headless1.py /app/run_headless.py

RUN pip install --no-cache-dir requests websockets

ENV VELXIO_URL=http://velxio
ENV DURACION=60

CMD ["python", "-u", "/app/run_headless.py", "/app/projects/proyecto.vlx"]
