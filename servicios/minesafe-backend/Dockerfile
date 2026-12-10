FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 MINESAFE_HOST=0.0.0.0
WORKDIR /opt/minesafe/servicios/minesafe-backend
COPY servicios/minesafe-backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --uid 1000 --no-create-home minesafe
COPY servicios/minesafe-backend/minesafe_api ./minesafe_api
COPY servicios/minesafe-engine/rules_engine.py ../minesafe-engine/
COPY servicios/minesafe-engine/db/init.sql ../minesafe-engine/db/
COPY comun/contratos /opt/minesafe/comun/contratos/
COPY Proteus/Practico/Detector-Gases-MQTT/models/telemetry.py /opt/minesafe/Proteus/Practico/Detector-Gases-MQTT/models/
USER 1000
EXPOSE 8000
CMD ["python", "-m", "minesafe_api"]
