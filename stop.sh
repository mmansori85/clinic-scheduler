#!/usr/bin/env bash
set -euo pipefail

echo "Stopping Clinic Scheduler containers (your database data is safely preserved)..."
docker compose down
echo "Clinic Scheduler has been stopped. Run ./start.sh anytime to resume."
