# Clinic Scheduler REST API Reference
### Version: 1.1.0 — Production Clinical Contract (Developed by aminestman & Antigravity)

This document provides the definitive REST API specification for **Clinic Scheduler**, a white-label medical and surgical appointment management platform created by **[aminestman](https://github.com/mmansori85)** in collaboration with **Antigravity**.

---

## 1. Overview & Protocol Guidelines

### Base URL
All API requests are relative to the `/api/v1` base path:
```
http://localhost:3001/api/v1
```
In production, this must be served over TLS (`https://your-domain.com/api/v1`).

### Authentication & Authorization
All endpoints (except `POST /api/v1/auth/login`) require a JSON Web Token (JWT) passed in the `Authorization` header:
```http
Authorization: Bearer <jwt_access_token>
```
The token contains the user ID, role, and calculated effective permissions. If the token is missing, expired, or invalid, the API returns `401 Unauthorized`.

If a user lacks the specific permission required for an operation (e.g., attempting to decrypt a patient's National ID without `patients:decrypt_national_id`), the API returns `403 Forbidden`.

### Standard Response Envelope & Error Codes
Responses use standard HTTP status codes and return JSON payloads.

#### Success Response
```json
{
  "success": true,
  "...data": "..."
}
```

#### Error Response
```json
{
  "error": "Error Category or Message",
  "message": "Detailed clinical error description",
  "details": []
}
```

| HTTP Status | Meaning | Clinical Context |
|---|---|---|
| `200 OK` | Success | Query or retrieval succeeded. |
| `201 Created` | Created | Resource (appointment, patient, surgery) created. |
| `400 Bad Request` | Validation Error | Missing required fields, invalid date formats, or illegal input. |
| `401 Unauthorized` | Not Authenticated | Missing or invalid Bearer token. |
| `403 Forbidden` | Access Denied | Insufficient role or permission (e.g. secretary decrypting National ID). |
| `404 Not Found` | Not Found | Requested entity does not exist. |
| `409 Conflict` | Conflict | **PostgreSQL GiST overlap collision** (double-booking attempt) or duplicate patient National ID. |
| `500 Internal Error` | Server Error | Unhandled server exception. |

---

## 1.5 Practice Branding & First-Run Setup Endpoints

### 1.5.1 Get Practice Branding & Setup Status
Public endpoint called on boot to check whether initial setup is complete and load bilingual clinic branding + theme colors.

- **Method / Path:** `GET /api/v1/branding`
- **Authentication:** None (Public)
- **Responses:**
  - `200 OK`: Returns `{ isInitialized: boolean, branding: { clinicNameEn, clinicNameFa, doctorNameEn, doctorNameFa, specialtyEn, specialtyFa, logoDataUrl, accentColor, demoMode } }`

### 1.5.2 Complete First-Run Practice Setup
Public **only** when `isInitialized === false` (returns `403 Forbidden` once a doctor account exists). Creates the primary doctor account, initializes clinic branding/theme, optionally loads sample demo data, and signs the doctor in immediately.

- **Method / Path:** `POST /api/v1/branding/setup`
- **Authentication:** None (only when uninitialized)
- **Responses:**
  - `201 Created`: Returns `{ user, token, branding }`

### 1.5.3 Update Practice Branding (Doctor Only)
Allows the attending doctor to update clinic/doctor names, profession/specialty, uploaded logo, or theme accent color (`blue`, `teal`, `emerald`, `indigo`, `rose`, `amber`).

- **Method / Path:** `PATCH /api/v1/branding`
- **Authentication:** Required (`role === 'doctor'`)
- **Responses:**
  - `200 OK`: Returns `{ branding }`

---

## 2. Authentication & Session Endpoints

### 2.1 Authenticate User (Login)
Authenticates a clinical staff member or surgeon and returns a JWT access token.

- **Method / Path:** `POST /api/v1/auth/login`
- **Authentication:** None (Public)
- **Request Body:**
```json
{
  "email": "doctor@clinic.local",
  "password": "StrongPassword123!"
}
```
- **Responses:**
  - `200 OK`:
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "e4f8d557-4148-4cb2-a7d5-d142104db123",
    "fullName": "Dr. Sarah Ahmadi",
    "email": "doctor@clinic.local",
    "role": "doctor",
    "permissions": [
      "calendar:read",
      "calendar:write",
      "patients:read",
      "patients:write",
      "patients:decrypt_national_id",
      "surgeries:read",
      "surgeries:write",
      "audit:read",
      "users:manage"
    ]
  }
}
```
  - `401 Unauthorized`: Invalid email or password.

---

### 2.2 Logout
Invalidates the current session.

- **Method / Path:** `POST /api/v1/auth/logout`
- **Authentication:** Required
- **Responses:**
  - `200 OK`: `{"success": true}`

---

### 2.3 Get Current Authenticated Profile
Returns the profile and active permissions of the caller.

- **Method / Path:** `GET /api/v1/auth/me`
- **Authentication:** Required
- **Responses:**
  - `200 OK`: Returns current user object with permissions array.

---

### 2.4 Change Password (Audited Operation)
Allows an authenticated user to change their own password after verifying their current password. Records an immutable `AUTH_PASSWORD_CHANGED` (or `AUTH_PASSWORD_CHANGE_FAILED`) audit event.

- **Method / Path:** `POST /api/v1/auth/change-password`
- **Authentication:** Required
- **Request Body:**
```json
{
  "currentPassword": "DoctorSecure123!",
  "newPassword": "NewStrongPassword2026!"
}
```
- **Responses:**
  - `200 OK`: `{"message": "Password updated successfully"}`
  - `400 Bad Request`: Current password is incorrect, new password is under 8 characters, or matches current password.

---

## 3. Patient Management & Cryptographic Security

### 3.1 List Patients
Returns a paginated list of registered patients. National IDs are masked by default (`••••••••`) for privacy.

- **Method / Path:** `GET /api/v1/patients`
- **Authentication:** Required (`patients:read`)
- **Query Parameters:**
  - `limit` (optional, default `50`): Max records to return.
  - `offset` (optional, default `0`): Pagination offset.
- **Responses:**
  - `200 OK`:
```json
{
  "patients": [
    {
      "id": "93693fe5-fdb2-4d26-a070-bb5a703d19e0",
      "full_name": "Eleanor Vance",
      "date_of_birth": "1978-04-12",
      "phone_number": "+1 (555) 234-5678",
      "email": "eleanor.vance@example.com",
      "maskedNationalId": "••••••••",
      "hasEncryptedNationalId": true,
      "created_at": "2026-11-15T12:00:00Z"
    }
  ],
  "total": 1
}
```

---

### 3.2 Register New Patient
Registers a patient. The raw National ID is encrypted using AES-256-GCM and indexed with HMAC-SHA-256. If a patient with the same normalized National ID already exists, a `409 Conflict` is returned.

- **Method / Path:** `POST /api/v1/patients`
- **Authentication:** Required (`patients:write`)
- **Request Body:**
```json
{
  "fullName": "James Wilson",
  "nationalId": "123-45-6789",
  "date_of_birth": "1985-06-20",
  "phoneNumber": "+1 (555) 345-6789",
  "email": "james.wilson@example.com",
  "medicalAlerts": "Penicillin allergy, prior right ACL repair",
  "insuranceProvider": "Blue Cross Blue Shield",
  "insurancePolicyNumber": "BC-987654321"
}
```
- **Responses:**
  - `201 Created`: Returns created patient record with masked National ID.
  - `409 Conflict`: `{"error": "Patient with this National ID already exists"}`

---

### 3.3 Search Patients by Name or National ID
Searches patients by partial name or exact National ID. If the search query looks like a National ID, the backend normalizes it and performs a keyed HMAC blind lookup.

- **Method / Path:** `GET /api/v1/patients/search?q={query}`
- **Authentication:** Required (`patients:read`)
- **Responses:**
  - `200 OK`: `{"results": [...]}`

---

### 3.4 Decrypt Patient National ID (Audited Operation)
Decrypts the raw National ID for a patient. **Restricted to users with `patients:decrypt_national_id`.** Every invocation generates a non-repudiable audit log entry with the actor's IP, user ID, and timestamp.

- **Method / Path:** `POST /api/v1/patients/:id/decrypt-national-id`
- **Authentication:** Required (`patients:decrypt_national_id`)
- **Responses:**
  - `200 OK`:
```json
{
  "patientId": "93693fe5-fdb2-4d26-a070-bb5a703d19e0",
  "fullName": "Eleanor Vance",
  "nationalId": "123-45-6789",
  "decryptedAt": "2026-11-24T19:30:00.000Z",
  "audited": true
}
```
  - `403 Forbidden`: `{"error": "Insufficient permissions to decrypt patient National ID. Access requires patients:decrypt_national_id."}`

---

## 4. Unified Calendar & Scheduling

### 4.1 Query Unified Calendar Events
Retrieves all appointments and surgery events across all physical facilities within a date window.

- **Method / Path:** `GET /api/v1/calendar/events`
- **Authentication:** Required (`calendar:read`)
- **Query Parameters:**
  - `from` (ISO 8601 string, required): Window start time (e.g. `2026-11-21T00:00:00Z`).
  - `to` (ISO 8601 string, required): Window end time (e.g. `2026-11-28T23:59:59Z`).
  - `locationId` (UUID string, optional): Filter by location.
  - `eventType` (string, optional): `'consultation'` or `'surgery'`.
- **Responses:**
  - `200 OK`:
```json
{
  "events": [
    {
      "id": "b18f0c5a-5264-4bf8-b6df-b96236316279",
      "eventType": "consultation",
      "patientId": "93693fe5-fdb2-4d26-a070-bb5a703d19e0",
      "patientName": "Eleanor Vance",
      "locationId": "73693fe5-fdb2-4d26-a070-bb5a703d1901",
      "locationName": "Primary Private Clinic (Office)",
      "appointmentTypeId": "83693fe5-fdb2-4d26-a070-bb5a703d1901",
      "appointmentTypeName": "New Patient Consultation",
      "startTime": "2026-11-23T09:00:00.000Z",
      "endTime": "2026-11-23T09:45:00.000Z",
      "status": "scheduled",
      "notes": "Right knee pain evaluation"
    },
    {
      "id": "c29f1d6b-6375-4cf9-c7ef-ca7347427380",
      "eventType": "surgery",
      "patientId": "93693fe5-fdb2-4d26-a070-bb5a703d19e0",
      "patientName": "Eleanor Vance",
      "locationId": "73693fe5-fdb2-4d26-a070-bb5a703d1902",
      "locationName": "St. Jude Hospital OR Suite 4",
      "startTime": "2026-11-24T08:30:00.000Z",
      "endTime": "2026-11-24T11:00:00.000Z",
      "status": "scheduled",
      "surgery": {
        "procedureName": "Total Knee Arthroplasty (TKA)",
        "hospitalConfirmationStatus": "confirmed",
        "hospitalReference": "OR-2026-904"
      }
    }
  ]
}
```

---

### 4.2 Book New Appointment (Consultation)
Creates an active appointment slot. Overlaps are strictly prevented across all locations by PostgreSQL exclusion constraint.

- **Method / Path:** `POST /api/v1/appointments`
- **Authentication:** Required (`calendar:write`)
- **Request Body:**
```json
{
  "patientId": "93693fe5-fdb2-4d26-a070-bb5a703d19e0",
  "locationId": "73693fe5-fdb2-4d26-a070-bb5a703d1901",
  "appointmentTypeId": "83693fe5-fdb2-4d26-a070-bb5a703d1901",
  "startTime": "2026-11-30T10:00:00.000Z",
  "durationMinutes": 45,
  "notes": "Follow-up post MRI review"
}
```
- **Responses:**
  - `201 Created`:
```json
{
  "appointment": {
    "id": "d3a02e7c-7486-5d0a-d8f0-db8458538491",
    "patientId": "93693fe5-fdb2-4d26-a070-bb5a703d19e0",
    "locationId": "73693fe5-fdb2-4d26-a070-bb5a703d1901",
    "startTime": "2026-11-30T10:00:00.000Z",
    "endTime": "2026-11-30T10:45:00.000Z",
    "status": "scheduled"
  }
}
```
  - `409 Conflict`: Returned if the requested time range conflicts with any existing consultation or surgery.
```json
{
  "error": "Schedule Conflict: The doctor already has an active appointment or surgery scheduled during this time window.",
  "code": "SCHEDULE_CONFLICT"
}
```

---

### 4.3 Reschedule Appointment
Moves an appointment to a new time window, releasing the previous slot.

- **Method / Path:** `POST /api/v1/appointments/:id/reschedule`
- **Authentication:** Required (`calendar:write`)
- **Request Body:**
```json
{
  "newStartTime": "2026-11-30T14:00:00.000Z",
  "newEndTime": "2026-11-30T14:45:00.000Z",
  "reason": "Patient flight delay"
}
```
- **Responses:**
  - `200 OK`: Updated appointment record.
  - `409 Conflict`: Overlap conflict at new target slot.

---

### 4.4 Cancel Appointment
Cancels an appointment. The slot is freed immediately for other bookings or waiting list candidates.

- **Method / Path:** `POST /api/v1/appointments/:id/cancel`
- **Authentication:** Required (`calendar:write`)
- **Request Body:**
```json
{
  "reason": "Patient recovered; cancellation requested by phone"
}
```
- **Responses:**
  - `200 OK`: `{"success": true, "appointmentId": "...", "status": "cancelled"}`

---

### 4.5 Update Appointment Status
Updates clinical arrival and progress statuses.

- **Method / Path:** `PATCH /api/v1/appointments/:id/status`
- **Authentication:** Required (`calendar:write`)
- **Request Body:**
```json
{
  "status": "arrived"
}
```
*Allowed Status Values:* `scheduled`, `confirmed`, `arrived`, `in_progress`, `completed`, `no_show`.

---

## 5. Surgical Pipeline & Operating Room Tracking

### 5.1 Create Surgery Reservation
Books a surgical operating room block. Automatically creates an associated appointment entity with `event_type = 'surgery'`.

- **Method / Path:** `POST /api/v1/surgeries`
- **Authentication:** Required (`surgeries:write`)
- **Request Body:**
```json
{
  "patientId": "93693fe5-fdb2-4d26-a070-bb5a703d19e0",
  "hospitalId": "73693fe5-fdb2-4d26-a070-bb5a703d1902",
  "procedureName": "Right Knee Arthroscopy & Meniscal Repair",
  "startTime": "2026-12-01T08:00:00.000Z",
  "durationHours": 2.5,
  "hospitalReference": "OR-CASE-8821",
  "hospitalConfirmationStatus": "pending",
  "preOpNotes": "Check cardiac clearance",
  "anesthesiaType": "General with adductor canal nerve block",
  "requiredEquipment": ["Arthrex Synergy UHD4", "30-degree 4mm arthroscope"]
}
```
- **Responses:**
  - `201 Created`:
```json
{
  "surgery": {
    "id": "e4b13f8d-8597-6e1b-e901-ec9569649502",
    "appointmentId": "f5c24a9e-9608-7f2c-fa12-fd0670750613",
    "procedureName": "Right Knee Arthroscopy & Meniscal Repair",
    "hospitalConfirmationStatus": "pending",
    "hospitalReference": "OR-CASE-8821",
    "startTime": "2026-12-01T08:00:00.000Z",
    "endTime": "2026-12-01T10:30:00.000Z"
  }
}
```
  - `409 Conflict`: Conflict if the doctor is already booked in clinic or another OR.

---

### 5.2 Update Hospital Confirmation Status
Updates the hospital confirmation state of an OR reservation.

- **Method / Path:** `PATCH /api/v1/surgeries/:appointmentId/hospital-status`
- **Authentication:** Required (`surgeries:write`)
- **Request Body:**
```json
{
  "status": "confirmed",
  "hospitalReference": "OR-CONF-9901A",
  "notes": "OR 4 confirmed by Charge Nurse"
}
```
*Allowed Status Values:* `pending`, `awaiting_confirmation`, `confirmed`, `rejected`.

---

## 6. Surgeon Availability & Conflict Checker

### 6.1 Check Slot Availability
Pre-flight conflict checking tool. Validates whether a proposed slot fits within working hours and has zero overlaps.

- **Method / Path:** `POST /api/v1/availability/check`
- **Authentication:** Required (`calendar:read`)
- **Request Body:**
```json
{
  "startTime": "2026-11-25T10:00:00.000Z",
  "endTime": "2026-11-25T10:45:00.000Z",
  "locationId": "73693fe5-fdb2-4d26-a070-bb5a703d1901"
}
```
- **Responses:**
  - `200 OK`:
```json
{
  "isAvailable": true,
  "conflicts": [],
  "workingHoursRuleMatched": true
}
```

---

### 6.2 Manage Working Hours Rules
- `GET /api/v1/availability/rules`: Returns surgeon working windows per day of week (0=Sun, 6=Sat).
- `POST /api/v1/availability/rules`: Adds or updates a regular weekly window.

### 6.3 Manage Vacation & Conference Exceptions
- `GET /api/v1/availability/exceptions`: Returns surgeon time-off blocks.
- `POST /api/v1/availability/exceptions`: Schedules a holiday or conference block.

---

## 7. Priority Waiting List

### 7.1 List Waiting Candidates
Returns active patients waiting for slots, sorted by priority.

- **Method / Path:** `GET /api/v1/waiting-list`
- **Authentication:** Required (`calendar:read`)
- **Responses:**
  - `200 OK`: `{"waitingList": [...]}`

---

### 7.2 Add Patient to Waiting List
- **Method / Path:** `POST /api/v1/waiting-list`
- **Authentication:** Required (`calendar:write`)
- **Request Body:**
```json
{
  "patientId": "93693fe5-fdb2-4d26-a070-bb5a703d19e0",
  "preferredLocationId": "73693fe5-fdb2-4d26-a070-bb5a703d1901",
  "priority": "urgent",
  "notes": "Severe mechanical locking of right knee"
}
```

---

## 8. Audit Trail & Compliance Reporting

### 8.1 Query Audit Logs
Returns append-only audit records. **Audit logs cannot be edited or deleted.**

- **Method / Path:** `GET /api/v1/audit-logs`
- **Authentication:** Required (`audit:read`)
- **Query Parameters:** `limit`, `offset`, `entityType`, `action`
- **Responses:**
  - `200 OK`:
```json
{
  "auditLogs": [
    {
      "id": "1",
      "actor_user_id": "e4f8d557-4148-4cb2-a7d5-d142104db123",
      "actor_email": "doctor@clinic.local",
      "action": "DECRYPT_NATIONAL_ID",
      "entity_type": "patient",
      "entity_id": "93693fe5-fdb2-4d26-a070-bb5a703d19e0",
      "sanitized_details": "{\"patientId\":\"93693fe5-fdb2-4d26-a070-bb5a703d19e0\"}",
      "ip_address": "127.0.0.1",
      "created_at": "2026-11-24T19:30:00.000Z"
    }
  ]
}
```

---

## 9. Real-Time WebSocket Events (Socket.IO)

Clients connect to the WebSocket endpoint at `/` with their JWT token in `auth.token`.

| Event Name | Direction | Payload Description |
|---|---|---|
| `appointment:created` | Server $\rightarrow$ Client | Broadcast when an appointment or consultation is booked. |
| `appointment:updated` | Server $\rightarrow$ Client | Broadcast on reschedule, status update, or arrival. |
| `appointment:cancelled` | Server $\rightarrow$ Client | Broadcast on cancellation so UI can reopen the slot immediately. |
| `surgery:status_updated` | Server $\rightarrow$ Client | Broadcast when hospital confirmation status changes. |
| `notification:new` | Server $\rightarrow$ Client | In-app notification for urgent events or slot openings. |
