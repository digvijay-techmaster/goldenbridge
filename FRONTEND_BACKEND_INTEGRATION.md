# GoldenBridge frontend/backend integration

This document describes the integration that exists in the repository as inspected on 2026-12-17. It distinguishes implemented backend APIs from dashboard features that are intentionally unavailable. No endpoint or response is assumed beyond the source code.

## 1. Architecture summary

- Frontend: React, TypeScript, Vite, React Router, located in `frontend/`.
- Backend: FastAPI, SQLAlchemy async, PostgreSQL/asyncpg, located in `backend/`.
- The frontend uses one centralized request helper in [`frontend/src/api/client.ts`](frontend/src/api/client.ts).
- No page contains a direct `fetch` call. API-consuming pages import functions from the centralized client.
- The frontend has no authentication/session implementation yet. There is no token storage, `Authorization` header, login API, registration API, logout API, or role guard.
- The backend currently includes emergency and donor-matching routers only.

## 2. Frontend API configuration

The client uses:

```ts
const BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '')
```

The frontend example configuration is in [`frontend/.env.example`](frontend/.env.example):

```env
VITE_API_BASE_URL=/api/v1
```

`VITE_*` values are exposed to browser code. Never put passwords, database URLs, private keys, signing secrets, or long-lived credentials in frontend environment variables.

The Vite development proxy in [`frontend/vite.config.ts`](frontend/vite.config.ts) forwards `/api` to `http://127.0.0.1:8000`. With the default relative API base, browser requests therefore remain same-origin from the frontend's perspective during development.

For a deployed frontend, `VITE_API_BASE_URL` may be set to a public API prefix such as `https://api.example.com/api/v1`, but the backend must then provide CORS for the deployed frontend origin.

## 3. Existing API endpoints

All paths below are relative to the configured API base (`/api/v1` by default).

### 3.1 `GET /case-types`

**Purpose:** Load the emergency types shown by the emergency report form.

**Frontend function:** `getCaseTypes()` in [`frontend/src/api/client.ts`](frontend/src/api/client.ts).

**Used by:** [`frontend/src/pages/ReportEmergency.tsx`](frontend/src/pages/ReportEmergency.tsx).

**Request body:** None.

**Response type:** `CaseType[]`

```ts
type CaseType = {
  case_type: string
  description: string | null
}
```

### 3.2 `POST /emergencies`

**Purpose:** Create or idempotently repeat an emergency report and return the matched hospital and tracking information.

**Frontend function:** `createEmergency(data)`.

**Used by:** [`frontend/src/pages/ReportEmergency.tsx`](frontend/src/pages/ReportEmergency.tsx).

**Request body:** `EmergencyRequest`

```json
{
  "latitude": 12.9756,
  "longitude": 77.607,
  "case_type": "road_accident_major",
  "idempotency_key": "client-generated-unique-key",
  "bystander_contact": "+919876543210"
}
```

`bystander_contact` is optional. The backend validates latitude, longitude, case type, idempotency key length, and contact length.

```ts
type EmergencyRequest = {
  latitude: number
  longitude: number
  case_type: string
  idempotency_key: string
  bystander_contact?: string
}
```

**Success:** HTTP `201` for a new emergency, or HTTP `200` when the same idempotency key repeats an existing report.

**Response type:** `EmergencyCreated`

```ts
type EmergencyCreated = {
  request_id: number
  state: string
  case_type: string
  matched_hospital: Hospital | null
  alternates: Hospital[]
  distance_basis: string
  message: string
  safety_notice: string
  tracking_token: string
  tracking_link: string
}
```

The frontend displays the matched hospital, alternatives, safety notice, map when coordinates are available, and a link to `/track/{tracking_token}`.

### 3.3 `GET /track/{token}`

**Purpose:** Allow a bystander or family member to follow one emergency using its tracking token.

**Frontend function:** `getStatus(token)`.

**Used by:** [`frontend/src/pages/TrackCase.tsx`](frontend/src/pages/TrackCase.tsx) and the case lookup route [`frontend/src/pages/TrackLookup.tsx`](frontend/src/pages/TrackLookup.tsx).

**Request body:** None.

The token is URL encoded by the client.

**Response type:** `EmergencyStatus`

```ts
type EmergencyStatus = {
  request_id: number
  state: string
  case_type: string
  matched_hospital: string | null
  timeline: TimelineEvent[]
}

type TimelineEvent = {
  event_type: string
  event_at: string
}
```

The tracking page polls every five seconds. Overlapping polls are prevented. A missing case displays a retryable error.

### 3.4 `POST /emergencies/{request_id}/verify`

**Purpose:** Approve or reject a matched emergency.

**Frontend function:** `verifyEmergency(requestId, decision)`.

**Used by:** [`frontend/src/pages/HospitalDashboard.tsx`](frontend/src/pages/HospitalDashboard.tsx) and [`frontend/src/pages/AdminDashboard.tsx`](frontend/src/pages/AdminDashboard.tsx).

**Request body:**

```json
{
  "decision": "approved"
}
```

`decision` is limited to `approved` or `rejected`.

**Response type:**

```ts
type VerifyResult = {
  request_id: number
  state: string
}
```

The backend source explicitly notes that this staff endpoint is currently open and has no authentication. It must not be exposed publicly before authentication and roles are implemented.

### 3.5 `POST /emergencies/{request_id}/blood-request`

**Purpose:** Create a blood request for an emergency and start donor matching.

**Frontend function:** `createBloodRequest(requestId, bloodGroup, unitsNeeded)`.

**Used by:** [`frontend/src/pages/HospitalDashboard.tsx`](frontend/src/pages/HospitalDashboard.tsx).

**Request body:**

```json
{
  "blood_group": "B+",
  "units_needed": 2
}
```

Valid blood groups are `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, and `O-`. `units_needed` must be an integer from 1 through 10.

**Success:** HTTP `201`.

**Response type:** `BloodRequest`

```ts
type BloodRequest = {
  blood_request_id: number
  emergency_state: string
  blood_request_state: string
  blood_group: BloodGroup
  units_needed: number
  message: string
  candidates: DonorCandidate[]
}
```

### 3.6 `GET /emergencies/{request_id}/blood-request`

**Purpose:** Load one existing blood request and its donor coordination state.

**Frontend function:** `getBloodRequest(requestId)`.

**Used by:** [`frontend/src/pages/HospitalDashboard.tsx`](frontend/src/pages/HospitalDashboard.tsx) and [`frontend/src/pages/BloodBankDashboard.tsx`](frontend/src/pages/BloodBankDashboard.tsx).

**Request body:** None.

**Response type:** `BloodRequest` as documented above.

### 3.7 `POST /matches/{match_id}/respond`

**Purpose:** Allow a donor to accept or decline a specific match using the private response token sent to that donor.

**Frontend function:** `respondToMatch(matchId, token, response)`.

**Used by:** [`frontend/src/pages/DonorDashboard.tsx`](frontend/src/pages/DonorDashboard.tsx).

**Request body:**

```json
{
  "token": "private-token-from-donor-message",
  "response": "accept"
}
```

`response` is limited to `accept` or `decline`.

**Response type:**

```ts
type DonorResponseResult = {
  match_id: number
  state: string
  message: string
  hospital_name: string | null
  hospital_phone: string | null
}
```

The backend schema states that hospital contact details are shown to the donor only after acceptance.

## 4. Request and error handling

The centralized client:

1. Builds URLs from `VITE_API_BASE_URL`.
2. Adds `Content-Type: application/json` when a request has a body and no caller-supplied content type.
3. Converts network failures into `ApiError` with status `0`.
4. Converts non-2xx responses into `ApiError` with the HTTP status and parsed JSON or a bounded text message.
5. Handles `204 No Content` without attempting JSON parsing.
6. Does not expose raw stack traces to users.

The page-level behaviour is:

- Emergency type loading: loading indicator, error message, retry button, and empty state.
- Emergency submission: duplicate submissions are disabled while pending; errors are mapped to safe user messages.
- Case tracking: initial loading, retryable errors, and five-second polling without overlapping requests.
- Hospital and blood bank API actions: buttons disable while pending and show success/error notices.
- Donor response: accept/decline buttons disable while pending; backend success is required before success feedback is shown.
- Login and registration: validation works, but no request is sent because no backend authentication endpoint exists.

The frontend does not currently implement automatic retries for failed mutations. Users retry explicitly through the available controls. Emergency report retries reuse the current idempotency key until the user selects “Report another case,” which avoids accidental duplicate reports.

## 5. Authentication and roles

### Current state

There is no authentication API or frontend auth state in the inspected source. The following do not exist:

- login endpoint
- registration endpoint
- logout endpoint
- refresh/session endpoint
- current-user endpoint
- JWT or cookie handling
- `Authorization` header handling
- role-based route guards

The login and registration pages clearly tell users that authentication is unavailable. Dashboard routes are currently presentation routes, not secure role-protected routes.

The backend matching router contains an explicit warning that the staff endpoints are open until a later authentication phase. Do not deploy those endpoints to the public internet without authorization.

### Required future authentication contract

The backend teammate must define the exact authentication contract before frontend integration, including login/register/logout/refresh/current-user endpoints, cookie or token transport, expiry, CSRF requirements, and roles such as hospital staff, blood bank staff, donor, and admin. The frontend should then add those exact endpoints and types rather than guessing.

## 6. Missing APIs for dashboards

These are not implemented in the current backend or frontend client.

### Hospital dashboard

- Hospital-scoped emergency case list.
- Emergency case details and patient-safe details.
- Hospital dashboard aggregate statistics.
- Hospital profile and settings read/update.
- Authenticated hospital staff identity and authorization.

Existing supported actions are limited to verifying an emergency, creating a blood request, and reading one blood request by emergency ID.

### Blood Bank dashboard

- Blood bank profile read/update.
- Blood inventory read by blood group.
- Blood inventory stock mutation.
- Blood bank-scoped incoming request list.
- Accept/reject request actions, if that workflow is intended.
- Request history and aggregate statistics.
- Authenticated blood-bank identity and authorization.

The current page can read one real blood request and display candidates returned by that response. Its inventory, history, and profile areas are explicitly unavailable or frontend-only.

### Donor dashboard

- Donor profile read/update.
- Donor-scoped available request list.
- Donation history.
- Availability read/update.
- Authenticated donor identity and authorization.

The current page only supports responding to a real match when the donor has a match ID and private token.

### Admin dashboard

- Aggregate emergency statistics.
- All-emergency list and detail endpoints.
- Hospital directory and verification.
- Blood bank directory and verification.
- Donor directory with privacy controls.
- User directory, roles, access management, and audit logs.
- Admin profile read/update.
- Authenticated admin authorization.

The current admin page can inspect one case by tracking token and verify/reject by emergency request ID, using the existing open endpoints.

## 7. Backend environment configuration

The backend settings are defined in [`backend/app/core/config.py`](backend/app/core/config.py). Settings are loaded from environment variables or a backend `.env` file.

Required or operationally important variables:

```env
DATABASE_URL=postgresql+asyncpg://postgres:<password>@localhost:5433/goldenbridge
SECRET_KEY=<long-random-secret>
SEARCH_RADIUS_M=20000
DONOR_RADIUS_M=15000
MIN_DONATION_GAP_DAYS=120
DONOR_TIMEOUT_MINUTES=3
WEIGHT_DISTANCE=0.4
WEIGHT_RESPONSE=0.3
WEIGHT_READINESS=0.2
WEIGHT_EXACT_GROUP=0.1
```

The code currently provides development defaults, including a development database password and `dev-only-change-me` secret. Those defaults must be replaced outside local learning environments. The backend uses PostgreSQL through `asyncpg`; the default configured database port is `5433`.

The backend also requires the database schema and seed data expected by the repository/service code. No backend environment file was created or modified by this documentation task.

## 8. CORS and local proxy requirements

The current backend `main.py` does not register FastAPI `CORSMiddleware`.

### Local development

Use the Vite proxy and keep the frontend API base relative:

```env
VITE_API_BASE_URL=/api/v1
```

The browser calls the Vite origin, and Vite proxies `/api` to `127.0.0.1:8000`, avoiding browser CORS for development.

### Separate deployed origins

If the frontend and backend use different origins, the backend teammate must add an explicit CORS policy allowing the deployed frontend origin, required methods (`GET`, `POST`, and future methods), and required headers such as `Content-Type` plus the eventual authentication headers/cookies. Do not use unrestricted `*` with credentialed authentication.

## 9. Running locally

### Backend

From the repository root:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Start PostgreSQL on the configured host/port and create the `goldenbridge` database. Apply the repository's database schema and seed data as required by the project setup. Create `backend/.env` with the real local `DATABASE_URL` and a local `SECRET_KEY`.

Start FastAPI:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Health checks:

```powershell
Invoke-WebRequest http://127.0.0.1:8000/healthz
Invoke-WebRequest http://127.0.0.1:8000/readyz
```

`/healthz` checks process availability. `/readyz` also checks database connectivity.

### Frontend

In a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open the Vite URL shown in the terminal, normally `http://localhost:5173`.

For a production build:

```powershell
npm run lint
npm run build
npm run preview
```

## 10. API testing checklist

Run these checks only after the backend database is ready. Use real response values from each prior step; do not substitute invented IDs or tokens.

- [ ] `GET /healthz` returns HTTP 200 and `{"status":"ok"}`.
- [ ] `GET /readyz` returns HTTP 200 and confirms the database is ready.
- [ ] `GET /api/v1/case-types` returns an array of `CaseType` objects.
- [ ] Frontend Report Emergency displays those case types.
- [ ] Submit a valid emergency report and confirm HTTP 201, a numeric `request_id`, a `tracking_token`, and either a matched hospital or a legitimate no-match response.
- [ ] Repeat the same report with the same idempotency key and confirm the backend does not create a duplicate.
- [ ] Submit invalid coordinates or an unknown case type and confirm a non-success response is shown as a safe frontend error.
- [ ] Open `/track/{tracking_token}` and confirm `EmergencyStatus` and timeline data render.
- [ ] Open an invalid token and confirm the frontend displays a retryable not-found error.
- [ ] Verify the emergency with `approved` or `rejected` and confirm `VerifyResult`.
- [ ] Create a blood request using a real emergency ID and valid blood group/units; confirm `BloodRequest` and candidates.
- [ ] Read the same blood request with `GET` and compare its ID/state with the created result.
- [ ] Use a real candidate `match_id` and the private token delivered by the backend notification; test `accept` or `decline` and confirm `DonorResponseResult`.
- [ ] Repeat invalid/state-conflicting operations and confirm the frontend shows an error rather than a success message.
- [ ] Confirm no raw stack trace or secret token is rendered in error UI.

## 11. Complete emergency-to-donation workflow

1. Start PostgreSQL and the backend, then verify `/readyz`.
2. Start the frontend with `VITE_API_BASE_URL=/api/v1`.
3. Open Report Emergency and confirm case types load from `GET /case-types`.
4. Select a real case type, use a real browser location or valid test coordinates, and submit once.
5. Record the returned `request_id` and `tracking_token`. Do not copy a token from an invented response.
6. Confirm the suggested hospital, alternatives, safety notice, and tracking link.
7. Open the tracking link and confirm the timeline from `GET /track/{token}`.
8. From the Hospital Dashboard, enter the real `request_id` and approve or reject the emergency through the existing verify endpoint.
9. If approved and the backend state permits blood matching, create a blood request with a real blood group and units from 1 to 10.
10. Confirm the blood request response contains its state and candidate matches.
11. Read the blood request again from the Hospital or Blood Bank Dashboard.
12. Wait for the backend notification to provide a real donor match ID and private response token.
13. In the Donor Dashboard, submit the real match ID/token and choose accept or decline.
14. Confirm the response state and message. If accepted, confirm any backend-authorized hospital contact details are displayed.
15. Return to case tracking and verify the timeline reflects the backend state transitions.
16. Test failure paths using invalid IDs/tokens or a legitimate wrong-state transition, and confirm no false success feedback appears.

## 12. Current integration boundary

Implemented end-to-end integration exists for public emergency reporting/tracking, staff verification, hospital blood-request creation/read, and donor match response. Authentication, authorization, scoped dashboard data, inventory, profiles, histories, statistics, and management directories require backend APIs before those frontend areas can become real operational features.
