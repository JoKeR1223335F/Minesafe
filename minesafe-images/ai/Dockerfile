ARG PYV=3.12
FROM python:${PYV}-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Dependencias primero: esta capa se reutiliza mientras no cambie el lock
COPY requirements.lock .
RUN pip install -r requirements.lock

# Codigo (y modelos, en el caso de ai)
COPY src/ .

# Usuario sin privilegios (uid 1000 coincide con el access point de EFS)
RUN useradd --uid 1000 --no-create-home app
USER 1000

ENTRYPOINT ["python", "-u", "predictor.py"]
CMD ["live"]
