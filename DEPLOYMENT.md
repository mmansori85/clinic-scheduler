# Clinic Scheduler Production Deployment Guide
### Enterprise Architecture, Security Hardening & Operations Manual — by aminestman & Antigravity

---

## 1. Current Progress & Readiness Assessment

### 1.1 Development Milestones Completed
| Area | Status | Verification & Evidence |
|---|---|---|
| **Database Schema & Constraints** | 🟢 **100% Production Ready** | 15 relational tables, PostgreSQL `btree_gist` extension, `no_overlapping_active_appointments` exclusion constraint, immutable audit log triggers. |
| **Cryptographic Security** | 🟢 **100% Production Ready** | AES-256-GCM authenticated encryption for patient National IDs; keyed HMAC-SHA-256 blind indexing for duplicate prevention. |
| **White-Label Branding & Setup Wizard** | 🟢 **100% Production Ready** | First-Run Setup Wizard, 15+ medical specialties + custom, bilingual clinic/doctor identity, logo upload, 6 accent themes, and audited Change Password + Sign-Out flows. |
| **Granular RBAC** | 🟢 **100% Production Ready** | Separation between Doctor and Secretaries; route guards verify `patients:decrypt_national_id` with mandatory audit trail. |
| **Unified Cross-Facility Calendar** | 🟢 **100% Production Ready** | Day, Week, Month, and Agenda views. Aggregates private clinic and hospital OR events. |
| **Solar Hijri Default Calendar** | 🟢 **100% Production Ready** | Iranian calendar (گاه‌شماری هجری خورشیدی) default with Saturday-start weeks (شنبه تا جمعه) across all views and native Jalali `DatePicker`. |
| **Bilingual Localization & User Guide** | 🟢 **100% Production Ready** | Full English and medical Persian dictionary, dynamic RTL/LTR layout, Iran default country, and built-in interactive User Guide page. |
| **Automated Verification** | 🟢 **100% Production Ready** | 10/10 Acceptance Test Suite (`acceptance.test.ts`), Invariants Suite (`invariants.test.ts`), and production Vite + TypeScript builds passing. |

---

## 2. Production Topology & Architecture

```mermaid
flowchart TD
    Internet([Public Internet / Healthcare Network]) -->|HTTPS :443| LB[Reverse Proxy & SSL Termination\nNginx / Cloudflare]
    
    subgraph DMZ ["Demilitarized Zone"]
        LB -->|Static Files| FE[Frontend Container\nNginx SPA Hosting]
        LB -->|Reverse Proxy /api/v1| API1[Fastify API Instance 1\nNode.js Cluster]
        LB -->|Reverse Proxy /api/v1| API2[Fastify API Instance 2\nNode.js Cluster]
        LB -->|WSS /socket.io| API1
        LB -->|WSS /socket.io| API2
    end

    subgraph Internal ["Private Secured VPC (10.0.0.0/16)"]
        API1 & API2 -->|Redis Pub/Sub| REDIS[(Redis Cluster\nSocket.IO Adapter & Rate Limiter)]
        API1 & API2 -->|TLS Connection Pool| PGPrimary[(PostgreSQL 16/18 Primary\nWrite / Read)]
        PGPrimary -->|Streaming Replication| PGReplica[(PostgreSQL Standby Replica\nRead-only / Failover)]
        PGPrimary -->|WAL Archiving| S3[(Encrypted Cold Storage / S3\nAutomated PITR Backups)]
        API1 & API2 -->|KMS API| KMS[Cloud KMS / HashiCorp Vault\nAES-256 Master Key Storage]
    end
```

---

## 3. Containerization (Docker & Compose)

### 3.1 Backend Multi-Stage Dockerfile (`backend/Dockerfile`)
```dockerfile
# Stage 1: Build TypeScript artifacts
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json tsconfig.json ./
RUN npm ci
COPY src/ ./src
RUN npm run build

# Stage 2: Minimal Production Runtime
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src/db ./dist/db

# Run as non-privileged node user
USER node
EXPOSE 3001
CMD ["node", "dist/server.js"]
```

### 3.2 Frontend Multi-Stage Dockerfile (`frontend/Dockerfile`)
```dockerfile
# Stage 1: Compile Vite Assets
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: Serve static bundle via Nginx
FROM nginx:1.27-alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

### 3.3 Frontend Nginx Routing Configuration (`frontend/nginx.conf`)
```nginx
server {
    listen 80;
    server_name localhost;
    root /usr/share/nginx/html;
    index index.html;

    # Gzip Compression
    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_types text/plain text/css text/xml application/json application/javascript application/rss+xml image/svg+xml;

    # SPA routing fallback
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Security Headers
    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
}
```

### 3.4 Production Docker Compose (`docker-compose.yml`)
```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: ortho_postgres
    restart: always
    environment:
      POSTGRES_DB: ortho_db
      POSTGRES_USER: ortho_app_user
      POSTGRES_PASSWORD_FILE: /run/secrets/pg_password
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./backend/src/db/schema.sql:/docker-entrypoint-initdb.d/01_schema.sql:ro
      - ./backend/src/db/seed.sql:/docker-entrypoint-initdb.d/02_seed.sql:ro
    networks:
      - ortho_internal
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ortho_app_user -d ortho_db"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: ortho_redis
    restart: always
    command: redis-server --requirepass ${REDIS_PASSWORD}
    networks:
      - ortho_internal

  api:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: ortho_api
    restart: always
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      PORT: 3001
      HOST: 0.0.0.0
      DATABASE_URL: postgresql://ortho_app_user:${DB_PASSWORD}@postgres:5432/ortho_db
      JWT_SECRET: ${JWT_SECRET}
      NATIONAL_ID_ENCRYPTION_KEY: ${NATIONAL_ID_ENCRYPTION_KEY}
      HMAC_SECRET: ${HMAC_SECRET}
      CORS_ORIGIN: https://clinic.yourdomain.com
    networks:
      - ortho_internal
      - ortho_public
    expose:
      - "3001"

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    container_name: ortho_web
    restart: always
    networks:
      - ortho_public
    expose:
      - "80"

  reverse-proxy:
    image: nginx:1.27-alpine
    container_name: ortho_proxy
    restart: always
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx-gateway.conf:/etc/nginx/conf.d/default.conf:ro
      - /etc/letsencrypt:/etc/letsencrypt:ro
    depends_on:
      - api
      - frontend
    networks:
      - ortho_public

volumes:
  pgdata:

networks:
  ortho_internal:
    internal: true
  ortho_public:
```

---

## 4. Key Management & Cryptographic Security

### 4.1 Master Encryption Key Generation
The platform requires a **256-bit (32-byte) hex-encoded key** for AES-256-GCM encryption of patient National IDs, and a cryptographically secure salt for HMAC blind indexing.

Generate production keys using secure random bytes:
```bash
# Generate 256-bit AES encryption key
node -e "console.log('NATIONAL_ID_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"

# Generate HMAC salt for blind indexing
node -e "console.log('HMAC_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

### 4.2 Integration with Cloud Key Management Systems (KMS)
In clinical healthcare cloud deployments (AWS, GCP, or Azure), never store raw encryption keys in plaintext `.env` files.
- **Envelope Encryption Pattern:**
  1. Store the Master Key inside AWS KMS or Google Cloud KMS.
  2. The application requests a Data Encryption Key (DEK) at startup via IAM authenticated role.
  3. The DEK resides in volatile process memory only and is never written to disk.
- **Key Rotation Strategy:**
  1. Add an `encryption_key_version` column to `patients`.
  2. When rotating keys, new patients receive the latest key version.
  3. A background migration decrypts and re-encrypts historical records with the new key version.

---

## 5. PostgreSQL Database Hardening & High Availability

### 5.1 Memory & Concurrency Tuning (`postgresql.conf`)
For a dedicated 4 vCPU / 16 GB RAM database host:
```ini
# Memory Configuration
shared_buffers = 4GB                  # 25% of total RAM
effective_cache_size = 12GB           # 75% of total RAM
maintenance_work_mem = 1GB
work_mem = 64MB                       # Per-query sort buffer
max_connections = 100

# Write-Ahead Log (WAL) & Checkpoints
wal_level = replica
max_wal_size = 8GB
min_wal_size = 1GB
checkpoint_completion_target = 0.9

# GiST Index Optimization
max_parallel_workers_per_gather = 2
max_parallel_maintenance_workers = 2
```

### 5.2 Automated Backup Strategy & PITR
Implement daily cold snapshots and continuous WAL archiving for Point-In-Time Recovery:
1. **Automated Nightly Snapshot:**
```bash
#!/bin/bash
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_DIR="/var/backups/postgres"
mkdir -p "$BACKUP_DIR"

# Perform compressed custom dump
pg_dump -U ortho_backup -d ortho_db -F c -b -v -f "$BACKUP_DIR/ortho_db_$TIMESTAMP.dump"

# Upload to S3 with AES-256 server-side encryption
aws s3 cp "$BACKUP_DIR/ortho_db_$TIMESTAMP.dump" s3://ortho-clinical-backups/database/ \
    --sse aws:kms --sse-kms-key-id alias/ortho-backup-key

# Retain local dumps for 7 days
find "$BACKUP_DIR" -type f -name "*.dump" -mtime +7 -exec rm {} \;
```

2. **WAL Archiving (`postgresql.conf`):**
```ini
archive_mode = on
archive_command = 'test ! -f /mnt/wal_archive/%f && cp %p /mnt/wal_archive/%f'
```

---

## 6. Reverse Proxy & SSL/TLS Configuration (`nginx-gateway.conf`)

```nginx
upstream api_backend {
    server api:3001;
    keepalive 32;
}

upstream frontend_web {
    server frontend:80;
}

server {
    listen 80;
    server_name clinic.yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name clinic.yourdomain.com;

    # SSL Certificates
    ssl_certificate /etc/letsencrypt/live/clinic.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/clinic.yourdomain.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;

    # HSTS & Security Headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;
    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; connect-src 'self' wss: https:;" always;

    # Frontend Single Page App
    location / {
        proxy_pass http://frontend_web;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # REST API Endpoints
    location /api/ {
        proxy_pass http://api_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # WebSocket Real-Time Synchronization
    location /socket.io/ {
        proxy_pass http://api_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

---

## 7. Production Environment Variables Reference

| Variable | Required | Description | Example / Recommendation |
|---|---|---|---|
| `NODE_ENV` | Yes | Node runtime mode | `production` |
| `PORT` | Yes | HTTP port Fastify listens on | `3001` |
| `HOST` | Yes | Network bind address | `0.0.0.0` (in container) or `127.0.0.1` |
| `DATABASE_URL` | Yes | PostgreSQL connection string | `postgresql://user:pass@db-host:5432/ortho_db?sslmode=require` |
| `JWT_SECRET` | Yes | Signing secret for access tokens | High-entropy string ($\ge 64$ characters) |
| `NATIONAL_ID_ENCRYPTION_KEY` | Yes | 256-bit AES Master Key (Hex) | 64-character hexadecimal string |
| `HMAC_SECRET` | Yes | Keyed HMAC blind indexing secret | 64-character hexadecimal string |
| `CORS_ORIGIN` | Yes | Allowed frontend origin | `https://clinic.yourdomain.com` |
| `LOG_LEVEL` | No | Logging verbosity | `info` or `warn` |

---

## 8. Monitoring, Health Checks & Incident Response

### 8.1 API Liveness & Readiness Probes
The backend exposes a health endpoint:
```http
GET /api/v1/health
```
**Response (200 OK):**
```json
{
  "status": "healthy",
  "database": "connected",
  "uptimeSeconds": 14205,
  "timestamp": "2026-11-24T19:30:00.000Z"
}
```
If the PostgreSQL connection pool fails to acquire a client, the endpoint returns `503 Service Unavailable`.

### 8.2 Security & Compliance Alerts
Configure your monitoring platform (e.g. Datadog, Grafana Loki, or CloudWatch) to trigger automated alerts on:
1. **National ID Decryption Spike:** More than 5 decryptions in 10 minutes by any user.
2. **Database Overlap Conflicts (409):** Schedule conflict attempts indicating concurrent booking collisions.
3. **Audit Log Invariant Violations:** Any direct SQL attempt to update or delete rows in `audit_logs` (triggers immediate security audit).
