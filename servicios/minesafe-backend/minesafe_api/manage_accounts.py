"""Alta o renovación de cuentas en la base de datos local."""
import argparse
from contextlib import closing
from getpass import getpass

from .accounts import create_account
from .schemas import AccountCreate
from .settings import Settings
from .timescale import TimescaleRepository


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("username")
    parser.add_argument("--role", choices=("Administrador", "Supervisor", "Trabajador"), required=True)
    parser.add_argument("--worker-id")
    args = parser.parse_args()
    password = getpass("Contraseña (al menos 12 caracteres): ")
    if password != getpass("Confirmar contraseña: "):
        parser.error("Las contraseñas no coinciden.")
    account = AccountCreate(username=args.username, password=password, role=args.role, workerId=args.worker_id)
    settings = Settings()
    initialize = settings.deployment_role == "standalone"
    with closing(TimescaleRepository(settings.dsn, initialize=initialize, seed_proteus=settings.seed_proteus)) as repo:
        saved = create_account(repo, account.username, account.password, account.role, account.workerId)
        print(f"Cuenta guardada: {saved['username']} · {saved['role']}")


if __name__ == "__main__":
    main()
