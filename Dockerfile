# syntax=docker/dockerfile:1

# ---------- Frontend build ----------
FROM node:22-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---------- Backend runtime ----------
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    ATLAS_DATA_DIR=/app/data \
    ATLAS_HOST=0.0.0.0 \
    PORT=8000

RUN pip install --no-cache-dir uv
WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --no-dev --frozen --no-install-project
COPY backend/app ./app
COPY --from=frontend /app/frontend/dist /app/frontend/dist
COPY seed_assets /app/seed_assets

RUN mkdir -p /app/data /app/data/library /app/data/materials/inbox
VOLUME ["/app/data"]
EXPOSE 8000

CMD ["/app/backend/.venv/bin/uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
