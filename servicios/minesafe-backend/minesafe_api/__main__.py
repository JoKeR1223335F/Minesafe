import os

import uvicorn

from .settings import Settings  # Carga .env antes de leer host/puerto.


if __name__ == "__main__":
    uvicorn.run("minesafe_api.app:app", host=os.getenv("MINESAFE_HOST", "127.0.0.1"),
                port=int(os.getenv("MINESAFE_PORT", "8000")))
