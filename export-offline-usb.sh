#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "========================================================"
echo "  Clinic Scheduler - 100% Offline USB Bundle Creator"
echo "  Exports pre-built Docker images so clinic PCs need"
echo "  ZERO internet access (just Docker Desktop + ./start.sh)."
echo "========================================================"
echo ""

if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
  echo "[ERROR] Docker must be installed and running on this machine."
  exit 1
fi

echo "[*] Step 1/3: Building application images and pulling PostgreSQL..."
IMAGE_REGISTRY="${IMAGE_REGISTRY:-}"

if ! docker pull postgres:16-alpine >/dev/null 2>&1; then
  echo "[*] Direct Docker Hub unreachable - using ArvanCloud mirror (docker.arvancloud.ir)..."
  docker pull docker.arvancloud.ir/postgres:16-alpine
  docker tag docker.arvancloud.ir/postgres:16-alpine postgres:16-alpine
  IMAGE_REGISTRY="docker.arvancloud.ir/"
fi

if ! IMAGE_REGISTRY="$IMAGE_REGISTRY" docker compose build; then
  if [ -z "$IMAGE_REGISTRY" ]; then
    echo "[*] Retrying build via ArvanCloud mirror (docker.arvancloud.ir)..."
    IMAGE_REGISTRY="docker.arvancloud.ir/" docker compose build
  else
    exit 1
  fi
fi

BUNDLE_DIR="../ClinicScheduler-Offline-USB"
echo ""
echo "[*] Step 2/3: Preparing $BUNDLE_DIR ..."
rm -rf "$BUNDLE_DIR"
mkdir -p "$BUNDLE_DIR/offline-images"

rsync -a \
  --exclude='node_modules' \
  --exclude='dist' \
  --exclude='build' \
  --exclude='.git' \
  --exclude='.vscode' \
  --exclude='offline-images' \
  --exclude='.env' \
  --exclude='.env.local' \
  --exclude='*.zip' \
  --exclude='*.tar' \
  --exclude='*.log' \
  --exclude='note by Amin.txt' \
  ./ "$BUNDLE_DIR/"

echo ""
echo "[*] Step 3/3: Exporting Docker images to $BUNDLE_DIR/offline-images/clinic-scheduler-images.tar ..."
docker save -o "$BUNDLE_DIR/offline-images/clinic-scheduler-images.tar" \
  postgres:16-alpine clinic-scheduler-api:latest clinic-scheduler-web:latest

echo ""
echo "========================================================"
echo "  OFFLINE USB BUNDLE READY!"
echo "  Folder: $BUNDLE_DIR"
echo "  Copy it to a USB drive and run start.bat / ./start.sh"
echo "  on any PC with Docker Desktop — works 100% offline."
echo "========================================================"
