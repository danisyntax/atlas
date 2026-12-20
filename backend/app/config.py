from __future__ import annotations

import os
from pathlib import Path

ATLAS_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = ATLAS_DIR.parent


def _load_env_file(path: Path) -> None:
    """Tiny .env loader so the app has no extra dependency and works from any cwd."""
    if not path.exists():
        return
    try:
        for raw in path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value
    except OSError:
        pass


_load_env_file(ATLAS_DIR / ".env")
_load_env_file(ATLAS_DIR / "backend" / ".env")

DATA_DIR = Path(os.environ.get("ATLAS_DATA_DIR", str(ATLAS_DIR / "data"))).expanduser().resolve()
DB_PATH = DATA_DIR / "atlas.db"
LIBRARY_DIR = DATA_DIR / "library"
MATERIALS_DIR = DATA_DIR / "materials"
SEED_ASSETS_DIR = Path(os.environ.get("ATLAS_SEED_ASSETS", str(ATLAS_DIR / "seed_assets"))).expanduser().resolve()
FRONTEND_DIST = Path(os.environ.get("ATLAS_FRONTEND_DIST", ATLAS_DIR / "frontend" / "dist")).expanduser().resolve()

OPENCODE_API_KEY = os.environ.get("OPENCODE_API_KEY", "").strip()
# OpenCode has two billing endpoints with the same key format:
#   Go subscription  https://opencode.ai/inference/go/openai/v1  (default here)
#   API balance      https://opencode.ai/inference/openai/v1     (pay-as-you-go credits)
OPENCODE_GO_BASE_URL = os.environ.get("OPENCODE_GO_BASE_URL", "https://opencode.ai/inference/go/openai/v1").rstrip("/")
OPENCODE_API_BASE_URL = os.environ.get("OPENCODE_API_BASE_URL", "https://opencode.ai/inference/openai/v1").rstrip("/")
OPENCODE_BASE_URL = os.environ.get("OPENCODE_BASE_URL", OPENCODE_GO_BASE_URL).rstrip("/")
OPENCODE_MODEL = os.environ.get("OPENCODE_MODEL", "deepseek-v4.1-flash").strip()

MAX_MATERIALS_BYTES = int(float(os.environ.get("ATLAS_MAX_GB", "5")) * 1024**3)
MAX_UPLOAD_REQUEST_BYTES = 2 * 1024**3  # 2 GB per individual request/file
MAX_EXTRACTED_BYTES = 8 * 1024**3
MAX_CHUNK_CHARS = 1400
WEB_ENABLED = os.environ.get("ATLAS_WEB_ENABLED", "1") not in ("0", "false", "False")


def ensure_dirs() -> None:
    for directory in (DATA_DIR, LIBRARY_DIR, MATERIALS_DIR, MATERIALS_DIR / "inbox"):
        directory.mkdir(parents=True, exist_ok=True)
