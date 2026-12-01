import os
from pathlib import Path

ROOT_ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


def load_env(path: Path = ROOT_ENV_FILE) -> None:
    """Load KEY=VALUE lines from the repo-root .env into os.environ.

    Real environment variables take precedence, matching how the backend and docker compose behave.
    """
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def require(key: str) -> str:
    value = os.environ.get(key)
    if not value:
        raise RuntimeError(f"{key} is not set; copy .env.example to .env at the repo root and fill it in")
    return value
