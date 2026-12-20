"""Start a local Atlas installation on Windows, macOS or Linux."""
from __future__ import annotations

import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview", action="store_true", help="Keep a separate library, profile and UI build in .atlas-preview")
    parser.add_argument("--port", type=int, help="Listen on this local port")
    parser.add_argument("--no-build", action="store_true", help="Reuse a previously built frontend")
    args = parser.parse_args()
    env = os.environ.copy()
    host = env.get("ATLAS_HOST", "127.0.0.1")
    port = args.port or int(env.get("PORT", "8000"))
    dist = FRONTEND / "dist"
    if args.preview:
        host, port = "127.0.0.1", args.port or 8001
        preview = ROOT / ".atlas-preview"
        dist = preview / "dist"
        env["ATLAS_DATA_DIR"] = str(preview / "data")
        env["OPENCODE_API_KEY"] = ""
        print("Preview data:", env["ATLAS_DATA_DIR"], flush=True)
    env["ATLAS_FRONTEND_DIST"] = str(dist)
    uv = shutil.which("uv")
    npm = shutil.which("npm")
    python = BACKEND / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not python.is_file():
        if not uv:
            sys.exit("Install uv to set up the Atlas backend.")
        subprocess.run([uv, "sync", "--frozen", "--no-install-project"], cwd=BACKEND, check=True)
    if not args.no_build or not (dist / "index.html").is_file():
        if not npm:
            sys.exit("Install Node.js and npm to build the Atlas interface.")
        if not (FRONTEND / "node_modules" / "vite").exists():
            subprocess.run([npm, "ci"], cwd=FRONTEND, check=True)
        subprocess.run([npm, "run", "build", "--", "--outDir", str(dist), "--emptyOutDir"], cwd=FRONTEND, check=True)
    print(f"Open Atlas at http://{host}:{port}", flush=True)
    os.chdir(BACKEND)
    command = [str(python), "-m", "uvicorn", "app.main:app", "--host", host, "--port", str(port)]
    if os.name == "nt":
        sys.exit(subprocess.call(command, env=env))
    os.execve(python, command, env)


if __name__ == "__main__":
    main()
