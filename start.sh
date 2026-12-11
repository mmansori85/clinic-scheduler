#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "========================================================"
echo "  Clinic Scheduler — Appointment & Surgery Platform"
echo "  Developed by aminestman & Antigravity"
echo "  One-Click Setup & Launcher (macOS / Linux)"
echo "========================================================"
echo ""

# 1. Verify Docker is installed
if ! command -v docker >/dev/null 2>&1; then
  echo "[ERROR] Docker is not installed on this machine."
  echo "        Please install Docker Desktop: https://www.docker.com/products/docker-desktop/"
  exit 1
fi

# 2. Verify Docker daemon is running
if ! docker info >/dev/null 2>&1; then
  echo "[ERROR] Docker is installed, but not running."
  echo "        Please open Docker Desktop (or start the docker service) and run ./start.sh again."
  exit 1
fi

# 3. Auto-generate .env with secure 256-bit keys on first run
if [ ! -f ".env" ]; then
  echo "[*] First-time setup detected. Generating secure encryption keys..."
  gen_hex() {
    if command -v openssl >/dev/null 2>&1; then
      openssl rand -hex "$1"
    else
      head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'
    fi
  }

  cat > .env <<EOF
APP_PORT=8080
POSTGRES_PASSWORD=$(gen_hex 16)
JWT_SECRET=$(gen_hex 32)
NATIONAL_ID_ENCRYPTION_KEY=$(gen_hex 32)
NATIONAL_ID_HMAC_SECRET=$(gen_hex 32)
AVAILABILITY_POLICY=reject
EOF
  chmod 600 .env
  echo "[+] Created .env with unique 256-bit security keys."
  echo ""
fi

# Load APP_PORT & optional IMAGE_REGISTRY from .env
APP_PORT=$(grep -E '^APP_PORT=' .env | cut -d '=' -f2 || echo "8080")
APP_PORT=${APP_PORT:-8080}
IMAGE_REGISTRY=$(grep -E '^IMAGE_REGISTRY=' .env | cut -d '=' -f2 || true)

# 4. Offline USB bundle vs. online build with automatic mirror fallback
OFFLINE_TAR="offline-images/clinic-scheduler-images.tar"
if [ -f "$OFFLINE_TAR" ]; then
  echo "[*] Offline USB image bundle detected! (Zero internet required)"
  if ! docker image inspect postgres:16-alpine >/dev/null 2>&1 || \
     ! docker image inspect clinic-scheduler-api:latest >/dev/null 2>&1 || \
     ! docker image inspect clinic-scheduler-web:latest >/dev/null 2>&1; then
    echo "[*] Loading pre-built Docker images from $OFFLINE_TAR ..."
    docker load -i "$OFFLINE_TAR"
  else
    echo "[+] Pre-built Docker images already loaded locally."
  fi

  echo "[*] Starting Clinic Scheduler in 100% Offline Mode..."
  docker compose up -d --no-build
else
  echo "[*] Starting Clinic Scheduler (Database, API, and Web Interface)..."
  echo "    Note: The first launch may take 2-4 minutes while components download."
  echo ""
  if ! docker compose up -d --build; then
    if [ -z "$IMAGE_REGISTRY" ]; then
      echo ""
      echo "[WARN] Direct Docker Hub connection failed. Retrying via ArvanCloud mirror (docker.arvancloud.ir)..."
      IMAGE_REGISTRY="docker.arvancloud.ir/" POSTGRES_IMAGE="docker.arvancloud.ir/postgres:16-alpine" docker compose up -d --build
    else
      exit 1
    fi
  fi
fi

# 5. Wait for health check
echo ""
echo "[*] Waiting for Clinic Scheduler to finish initializing..."
READY=0
for i in $(seq 1 45); do
  if curl -fsS "http://localhost:${APP_PORT}/api/v1/health" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 2
done

if [ "$READY" -ne 1 ]; then
  echo "[WARN] The app is taking longer than expected to start."
  echo "       Check logs with: docker compose logs -f"
  exit 1
fi

echo ""
echo "========================================================"
echo "  Clinic Scheduler (by aminestman) is READY!"
echo "========================================================"
echo "  URL:  http://localhost:${APP_PORT}"
echo ""
echo "  On first launch, follow the on-screen Setup Wizard to"
echo "  create your doctor account and customize clinic branding."
echo ""
echo "  To stop the app later, run: ./stop.sh"
echo "========================================================"

# Open browser automatically if possible
if command -v open >/dev/null 2>&1; then
  open "http://localhost:${APP_PORT}"
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "http://localhost:${APP_PORT}" >/dev/null 2>&1 &
fi
