# Clinic Scheduler — Appointment & Surgery Management Platform
### White-Label Clinical Scheduling & Operating Room Pipeline — Built by **[aminestman](https://github.com/mmansori85) & Antigravity**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue.svg)](https://www.typescriptlang.org/)
[![Fastify](https://img.shields.io/badge/Fastify-5.2-black.svg)](https://www.fastify.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14%2B-blue.svg)](https://www.postgresql.org/)
[![React](https://img.shields.io/badge/React-18.3-61dafb.svg)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4-38bdf8.svg)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/mmansori85/clinic-scheduler)

---

## 1. Executive Summary & Clinical Mission

**Clinic Scheduler** (created by **[aminestman](https://github.com/mmansori85)** in collaboration with **Antigravity**) is a white-label, enterprise-grade appointment and surgery management platform designed for individual physicians and surgeons operating across multiple facilities — private clinics, hospital operating rooms (ORs), and outpatient surgical suites.

On first launch, an interactive **Setup Wizard** personalizes the entire application with the doctor's own name (English & Farsi), clinic name, specialty, custom logo, and accent color theme.

### The Single-Doctor Invariant
In traditional scheduling software, multi-room clinics schedule locations independently. For a specialist physician or surgeon working across a private clinic and multiple hospitals, **a doctor cannot physically be in two places at once.**

Clinic Scheduler enforces this at the database layer:
- **Zero Double-Booking Guarantee:** PostgreSQL **GiST Exclusion Constraints** mathematically guarantee that no two active appointments or surgeries overlap across **any** location (`tstzrange` intersection check).
- **Patient Privacy & Jurisdiction Compliance:** Patient National Identification Numbers are encrypted with authenticated **AES-256-GCM**. Duplicate detection uses keyed **HMAC-SHA-256** blind indexing without exposing stored raw numbers.
- **Granular Access Control & Auditing:** Only authorized staff (the doctor by default) can decrypt National IDs. Every login, logout, password change, booking, and decryption generates an append-only, immutable audit record.
- **Bilingual & Solar Hijri Default Calendar:** Full English (LTR) & Farsi/Persian (RTL) interface. **Solar Hijri (گاه‌شماری هجری خورشیدی / Iranian calendar)** is the **default calendar** everywhere (including native Shamsi date pickers), with weeks starting on **Saturday (شنبه)** and ending on **Friday (جمعه)**.

---

## 2. System Architecture

```mermaid
flowchart TD
    subgraph Client ["Client Layer (Web Application)"]
        UI["React 18 + Vite SPA\n(White-Label Branding & Themes)"]
        I18N["i18n & Solar Hijri Calendar Engine\n(Week starts Saturday / شنبه)"]
        WSClient["Socket.IO Client\n(Real-time event push)"]
    end

    subgraph Gateway ["API & Application Layer"]
        Fastify["Fastify 5 REST API\n(Node.js + TypeScript)"]
        AuthMiddleware["JWT Authentication &\nGranular RBAC Guard"]
        CryptoService["AES-256-GCM Encryption &\nHMAC Blind Indexer"]
        WSServer["Socket.IO WebSocket Server"]
    end

    subgraph DataLayer ["Data & Persistence Layer (PostgreSQL 14+)"]
        PGPool["PostgreSQL Connection Pool (pg)"]
        ExclusionConstraint["GiST Exclusion Constraint\ntstzrange(start_time, end_time, '[)') WITH &&"]
        AuditTrigger["Immutable Audit Log Trigger\n(Prevent UPDATE/DELETE)"]
        Tables["15 Relational Tables\n(Practice Settings, Patients, Appointments, etc.)"]
    end

    UI --> Fastify
    WSClient <--> WSServer
    Fastify --> AuthMiddleware
    AuthMiddleware --> CryptoService
    CryptoService --> PGPool
    PGPool --> ExclusionConstraint
    PGPool --> AuditTrigger
    PGPool --> Tables
```

---

## 3. Key Features

| Feature | Description |
|---|---|
| **First-Run Setup & White-Label Branding** | Set Doctor Name (EN/FA), Clinic Name (EN/FA), Specialty (15+ presets + custom), Clinic Logo upload, and 6 live accent color themes. |
| **Unified Cross-Facility Calendar** | Aggregates clinic consultations and hospital surgeries into Day, Week (Sat–Fri), Month, and Agenda views. |
| **Solar Hijri (Shamsi) Calendar & Picker** | Native Solar Hijri formatting and interactive Jalali `DatePicker` across all forms, starting Saturday with Friday weekend highlights. |
| **Bilingual Interface & Built-In User Guide** | One-click English / فارسی switching with RTL mirroring plus an interactive **User Guide (`?`)** page tailored for doctors and secretaries. |
| **PostgreSQL Overlap Prevention** | `EXCLUDE USING gist (tstzrange(start_time, end_time, '[)') WITH &&)` prevents double-bookings across all locations. |
| **National ID Security (Default: Iran / ایران)** | AES-256-GCM encryption + HMAC-SHA-256 duplicate prevention, masked display for secretaries, and audited decryption for doctors. |
| **Dual-State Surgical Pipeline** | Tracks internal schedule alongside external hospital OR confirmation status (`pending`, `awaiting_confirmation`, `confirmed`, `rejected`). |
| **Active Waiting List & Availability** | Weekly recurring schedules, holiday/conference exceptions, and priority waiting list for cancelled slots. |
| **Account Security & Audit Trail** | Safe Sign-Out confirmation, audited Change Password dialog, and append-only audit logs guarded by PostgreSQL triggers. |

---

## 4. Zero-Knowledge Quick Start (Recommended)

You do **not** need to install Node.js, PostgreSQL, or run SQL commands manually. The backend automatically initializes the database schema on first startup and launches the **First-Run Setup Wizard** in your browser.

### Option A: One-Click Local / Clinic PC Setup (Docker)
1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and make sure it is running.
2. **Windows:** Double-click **`start.bat`** in the project folder.  
   **macOS / Linux:** Run `./start.sh` in the project folder.
3. Wait 2–4 minutes on the first launch. The launcher automatically generates unique 256-bit encryption keys, starts PostgreSQL, builds the API and Web UI, and opens **`http://localhost:8080`** in your browser.
4. Complete the on-screen **Setup Wizard** to register the doctor account and clinic branding.
5. To stop the app later (preserving all database data), double-click **`stop.bat`** (or run `./stop.sh`).

### Option B: One-Click Cloud Deployment (Render — Free HTTPS Hosting)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/mmansori85/clinic-scheduler)

1. Click the **Deploy to Render** button above (or go to [Render Blueprints](https://dashboard.render.com/select-repo?type=blueprint)).
2. Render reads **`render.yaml`** and automatically provisions:
   - A managed **PostgreSQL** database (`clinic-scheduler-db`)
   - Auto-generated cryptographic secrets (`JWT_SECRET`, `NATIONAL_ID_ENCRYPTION_KEY`, `NATIONAL_ID_HMAC_SECRET`)
   - A unified HTTPS web service hosting both the React frontend and Fastify API + WebSockets.
4. Open your new `https://...onrender.com` URL and complete the Setup Wizard.

---

## 5. Sharing & Distribution (GitHub, Cloud & USB Drive)

### Sharing via GitHub
The included `.gitignore` automatically excludes `node_modules/`, `dist/`, `.env` secrets, `.zip` archives, and personal notes. After creating an empty repository on GitHub (without README/License so there are no merge conflicts), run:
```bash
cd ortho-surgeon-platform
git init
git add .
git commit -m "Initial release — Clinic Scheduler by aminestman & Antigravity"
git branch -M main
git remote add origin https://github.com/mmansori85/clinic-scheduler.git
git push -u origin main
```
*(Replace `clinic-scheduler` with whatever repository name you create on `github.com/mmansori85`.)*

### Sharing via USB Drive (Online Lightweight ZIP vs. 100% Offline Bundle)
1. **Option 1 — 100% Offline USB Bundle (Recommended for Clinic PCs with No Internet):**
   - On a machine with Docker Desktop & internet, double-click **`export-offline-usb.bat`** (Windows) or run `./export-offline-usb.sh` (macOS/Linux).
   - It pulls/builds all 3 Docker images (`postgres:16-alpine`, API, and Web) and exports them into **`..\ClinicScheduler-Offline-USB\offline-images\clinic-scheduler-images.tar`**.
   - Copy the `ClinicScheduler-Offline-USB` folder onto a USB drive. On any target clinic PC with Docker Desktop, double-click **`start.bat`** (or `./start.sh`) — it loads the pre-built images automatically and starts **100% offline**.
2. **Option 2 — Lightweight Source ZIP (Target PC Has Internet):**
   - On Windows, double-click **`package-for-usb.bat`** in the project root to create **`ClinicScheduler-Portable.zip`** (~215 KB) in the parent folder.
   - Extract the ZIP on the target PC and run **`start.bat`** (or `./start.sh`). If Docker Hub is restricted, the launcher automatically falls back to `docker.arvancloud.ir/`.

---

## 6. Manual Developer Installation (Without Docker)

Ensure **Node.js** (v18+), **npm** (v9+), and **PostgreSQL** (v14+) are installed.

1. **Create an empty PostgreSQL database:**
   ```sql
   CREATE DATABASE ortho_db;
   ```
   *(No manual `psql` schema import required — the backend automatically applies `schema.sql` and permissions on startup.)*

2. **Start the Backend:**
   ```bash
   cd backend
   npm install
   npm run dev
   ```
   API runs at `http://127.0.0.1:3001`.

3. **Start the Frontend:**
   ```bash
   cd ../frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173` to complete the Setup Wizard.

*(Optional: For automated development testing, running `cd backend && npm run seed` populates demo credentials `doctor@ortho.local` / `DoctorSecure123!` and `secretary@ortho.local` / `SecretarySecure123!`.)*

---

## 7. Verification & Automated Test Suite

1. **Database Invariant Tests** (GiST overlap constraint + immutable audit trigger):
   ```bash
   cd backend
   npx tsx src/db/invariants.test.ts
   ```
2. **End-to-End Acceptance Suite** (requires backend + seeded DB running):
   ```bash
   cd backend
   npx tsx src/acceptance.test.ts
   ```
3. **Production TypeScript & Bundle Verification:**
   ```bash
   cd backend && npm run build
   cd ../frontend && npm run build
   ```

---

## 8. Project Structure, Documentation & Credits

- **[API_DOCUMENTATION.md](./API_DOCUMENTATION.md)** — Complete REST `/api/v1` & Socket.IO specification
- **[DEPLOYMENT.md](./DEPLOYMENT.md)** — Production Docker, KMS key management, Nginx TLS, and PostgreSQL HA manual
- **[LICENSE](./LICENSE)** — MIT License (`aminestman`)
- `backend/` — Fastify 5 + TypeScript + PostgreSQL (`pg`) + Socket.IO API
- `frontend/` — React 18 + Vite + Tailwind CSS + Solar Hijri & Bilingual UI

### Credits
- **Creator & Brand:** **aminestman** ([github.com/mmansori85](https://github.com/mmansori85))
- **AI Engineering Partner:** **Antigravity** (architecture, backend invariants, Solar Hijri localization, & deployment automation)
