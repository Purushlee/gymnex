# GYMNEX v1.0 — Complete System Guide, Feature Breakdown & End-to-End Connections

This document explains **every feature** built into GYMNEX, **how each module works internally** (Frontend UI → API Endpoint → Service Logic → Database Tables), and **how all three user roles (Owner, Trainer, Member) connect into one unified gym lifecycle**.

---

## 1. Big Picture: How the Entire System Connects

GYMNEX is built as a **Modular Monolith** around one core operational loop:

```
Owner sets up Gym, Plans & GPay QR
   │
   ▼
Member pays via GPay & submits UTR ──► Owner verifies & approves ──► Subscription Activated + Receipt
   │
   ▼
Member requests a Trainer ──► Trainer accepts Client Request ──► Trainer-Client Link Active
   │
   ▼
Trainer builds & assigns Daily Workout (with Exercise Snapshot + Sets)
   │
   ▼
Member completes Set-by-Set & clicks Finish Workout
   │
   ├──► Backend validates all sets completed
   ├──► Attendance automatically marked "Present" (Asia/Kolkata)
   ├──► Streak recalculated (Rest Days preserved, past missed days = Leave)
   ├──► Rewards unlocked automatically at 7 / 30 / 60 / 90 days
   └──► Trainer receives completion notification & sees live progress
```

### System Layer Architecture

```mermaid
flowchart LR
    UI["React + Vite + Tailwind UI<br/>(Owner / Trainer / Member)"] -->|Bearer JWT| API["FastAPI Routers<br/>(/api/v1/*)"]
    API -->|Role Guards| DEPS["dependencies/auth.py<br/>(owner / trainer / member)"]
    API --> SVC["Domain Services<br/>(payment, workout, attendance, reward, notification, audit)"]
    SVC --> DB["SQLAlchemy ORM + SQLite<br/>(18 Normalized Tables)"]
    API --> FILES["uploads.py + Static /uploads<br/>(QR, Logos, Profiles, Exercise Media)"]
```

---

## 2. Authentication, Security & Cross-Cutting Infrastructure

### 2.1 Login, Session & Role Isolation
- **Frontend**: `frontend/src/pages/auth/Login.tsx`, `ForgotPassword.tsx`, `context/AuthContext.tsx`, `routes/ProtectedRoute.tsx`, `services/api.ts`
- **Backend**: `backend/app/routers/auth.py`, `core/security.py`, `dependencies/auth.py`, `utils/rate_limit.py`
- **Database**: `users` table (`id`, `gym_id`, `email`, `password_hash`, `role`, `is_active`, `token_version`)

**How it works & connects:**
1. `POST /api/v1/auth/login` is protected by `rate_limit_auth` (sliding-window rate limiter: max 25 attempts per 60s per client IP).
2. Password verification uses **Argon2** (`argon2-cffi`) against `users.password_hash`. Inactive accounts (`is_active = False`) are blocked with `403 Forbidden`.
3. Backend issues a signed HS256 **JWT** containing `sub` (user ID), `role` (`owner` / `trainer` / `member`), `gym_id`, and `tv` (`token_version`).
4. Frontend `AuthContext` stores the token in `localStorage` (`gymnex_token`) and fetches `/api/v1/auth/me` and `/api/v1/gym-profile`.
5. `ProtectedRoute` restricts `/owner/*`, `/trainer/*`, and `/member/*` on the client side, while FastAPI dependencies (`get_current_owner`, `get_current_trainer_profile`, `get_current_member_profile`) strictly enforce authorization on every API call.
6. Clicking **Sign Out** calls `POST /api/v1/auth/logout`, which increments `users.token_version`, immediately invalidating previously issued JWTs on the backend.
7. All queries derive `gym_id` from the authenticated `User` record—never trusting client-supplied `gym_id`.

### 2.2 In-App Notifications
- **Frontend**: `frontend/src/components/NotificationBell.tsx` (in `DashboardLayout.tsx`)
- **Backend**: `backend/app/routers/common.py`, `services/notification_service.py`
- **Database**: `notifications` table

**Trigger Connections across Modules:**
- Member submits UTR payment → **Owner(s)** notified (`/owner/payments`).
- Owner approves or rejects payment → **Member** notified (`/member/membership` or `/member/payments`).
- Member sends trainer request → **Trainer** notified (`/trainer/requests`).
- Trainer accepts or rejects request → **Member** notified (`/member/my-trainer` or `/member/find-trainer`).
- Trainer assigns workout or rest day → **Member** notified (`/member/today-workout`).
- Member finishes workout → **Trainer** notified (`/trainer/clients/{id}`).
- Member hits streak milestone → **Member** notified (`/member/rewards`).

### 2.3 Media Uploads & Playback
- **Frontend**: `ExerciseMediaPreview.tsx`, `owner/Settings.tsx`, `trainer/ExerciseBuilder.tsx`, `member/Profile.tsx`
- **Backend**: `POST /api/v1/uploads/media` (`routers/common.py`, `utils/uploads.py`)
- **Storage**: `backend/uploads/{profiles,exercises,qr,logos}/` served via `/uploads`

**How it works:**
- Validates file extension (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, and `.mp4`/`.webm` for exercises), file size (`MAX_UPLOAD_SIZE_MB=10`), and **actual file magic bytes** so spoofed files are rejected.
- Role restrictions: only `owner` can upload `qr` and `logos`; only `owner` or `trainer` can upload `exercises`.
- On the Member workout screen, `ExerciseMediaPreview` supports MP4/WebM video, GIF/image, and automatically renders a clean muscle-group athletic card fallback if no media URL is set or if an external URL fails to load.

---

## 3. Owner Workspace — All Features & Connections

All Owner pages live under `frontend/src/pages/owner/` and call `/api/v1/owner/*` (`backend/app/routers/owner.py`).

### Feature 3.1: Owner Dashboard (`Dashboard.tsx` → `GET /api/v1/owner/dashboard`)
- **What it shows**: 6 live KPI cards (Total Members, Active Members, Inactive/Expired Memberships, Active Trainers, Pending Payments, Monthly Revenue in INR), 4 Recharts visualizations (Monthly Revenue bar chart, New Registrations bar chart, Active vs Inactive pie chart, Payment Status overview pie chart), Recent Registrations list, and Upcoming Expiries (within 7 days).
- **Connections**: Aggregates live rows directly from `member_profiles`, `trainer_profiles`, `subscriptions`, and `payments`. Also triggers `sync_expired_subscriptions()` so any subscription whose `end_date < today` automatically transitions to `expired`.

### Feature 3.2: Member Management (`Members.tsx` & `MemberDetails.tsx`)
- **Endpoints**: `GET /owner/members?search=`, `POST /owner/members`, `GET /owner/members/{id}`, `PUT /owner/members/{id}`
- **What it does**:
  - Search members by name, phone, email, or generated Member ID (`GNX-M001`, `GNX-M002`, ...).
  - Create new member accounts (creates both `User` with Argon2-hashed password and `MemberProfile`).
  - Activate/deactivate member accounts (deactivating increments `token_version` so logged-in sessions are terminated and records an `AuditLog`).
  - `MemberDetails.tsx` pulls together the member's profile, streak & attendance summary (`calculate_streaks`), subscription history, payment receipts, trainer connection status, and recent attendance logs.

### Feature 3.3: Trainer Management (`Trainers.tsx`)
- **Endpoints**: `GET /owner/trainers`, `POST /owner/trainers`, `GET /owner/trainers/{id}`, `PUT /owner/trainers/{id}`
- **What it does**:
  - Creates trainer accounts (`User` + `TrainerProfile` with code `GNX-T001`, specialization, years of experience, bio).
  - Shows active connected client count per trainer and lets the owner inspect the exact list of connected clients or activate/deactivate a trainer.
- **Connection**: Active trainers immediately appear in Member's **Find Trainer** directory (`/member/find-trainer`).

### Feature 3.4: Membership Plans (`MembershipPlans.tsx`)
- **Endpoints**: `GET /owner/plans`, `POST /owner/plans`, `PUT /owner/plans/{id}`
- **What it does**: Create, edit, and enable/disable plans (e.g., Monthly ₹1,000 / 30d, Quarterly ₹2,500 / 90d, Annual ₹8,000 / 365d).
- **Connection & Immutability Rule**: Active plans appear on Member's **Pay / Renew** page (`/plans`). When a member submits a payment, the plan's name, duration, and amount are **snapshotted** onto `Payment` and `Subscription`, so editing a plan later never alters historical payments or existing active subscriptions.

### Feature 3.5: Payment Verification (`Payments.tsx`)
- **Endpoints**: `GET /owner/payments`, `PATCH /owner/payments/{id}/approve`, `PATCH /owner/payments/{id}/reject`
- **Service**: `backend/app/services/payment_service.py`
- **What it does**:
  - Lists member UTR submissions filtered by `pending`, `approved`, or `rejected`.
  - **Approve** (atomic transaction):
    1. Verifies payment is still `pending`.
    2. Generates unique receipt number (`GNX-RCP-YYYY-NNNNN`).
    3. Calculates subscription `start_date` and `end_date` (if the member already has a valid active subscription, extends seamlessly from `existing_end_date + 1 day`; otherwise starts `today`).
    4. Creates `Subscription(status='active')` with plan snapshot and `payment_id`.
    5. Sends notification to member + logs `payment_approved` in `audit_logs`.
  - **Reject**: Stores mandatory `rejection_reason`, notifies member, logs `payment_rejected` in `audit_logs`, and does **not** activate any subscription.

### Feature 3.6: Subscription Management (`Subscriptions.tsx`)
- **Endpoints**: `GET /owner/subscriptions`, `PATCH /owner/subscriptions/{id}/correct`
- **What it does**: Lists all subscriptions across statuses (`active`, `expired`, `pending`, `cancelled`). Allows authorized manual date/status corrections with a mandatory audit reason recorded in `audit_logs`.

### Feature 3.7: Gym Attendance Overview (`Attendance.tsx`)
- **Endpoint**: `GET /owner/attendance?target_date=YYYY-MM-DD`
- **What it does**: Syncs past workout attendance (`sync_member_past_attendance`) and displays a gym-wide daily status summary (`present`, `leave`, `rest_day`, `unscheduled`) with per-member status.

### Feature 3.8: Business Reports (`Reports.tsx`)
- **Endpoint**: `GET /owner/reports` and `GET /owner/reports?export=payments_csv`
- **What it does**: Summarizes approved revenue, pending verification amounts, rejected counts, expiring/expired subscriptions (next 14 days), and trainer-client counts. Includes one-click CSV download and print support.

### Feature 3.9: Gym Settings & GPay QR (`Settings.tsx`)
- **Endpoints**: `GET /owner/settings`, `PUT /owner/settings`
- **What it does**: Configures gym name, address, phone, email, timezone (`Asia/Kolkata`), UPI ID, GPay QR image upload, gym logo upload, payment instructions, and `allow_trainer_contact_to_member` toggle.
- **Connections**: Gym logo/name appear in the app header/sidebar for all roles; UPI ID, QR image, and payment instructions power Member's **Pay / Renew** screen; `allow_trainer_contact_to_member` controls whether trainers' phone/email are exposed on Member's **My Trainer** page.

---

## 4. Trainer Workspace — All Features & Connections

All Trainer pages live under `frontend/src/pages/trainer/` and call `/api/v1/trainer/*` (`backend/app/routers/trainer.py`).

### Feature 4.1: Trainer Dashboard (`Dashboard.tsx` → `GET /api/v1/trainer/dashboard`)
- **What it shows**: Total Active Clients, Pending Client Requests, Today's Assigned Workouts, Completed Today, Incomplete Today, live progress bars for today's client workouts, and recent client activity.

### Feature 4.2: Client Requests (`ClientRequests.tsx`)
- **Endpoints**: `GET /trainer/requests`, `PATCH /trainer/requests/{request_id}`
- **What it does**: Displays incoming requests from members (with member goal, height, weight, and request message). Trainer can **Accept**, **Reject**, or **Disconnect**.
- **Connection**: Accepting a request marks any previous active trainer connection for that member as `disconnected`, sets this link to `accepted`, notifies the member, and unlocks workout assignment for that client.

### Feature 4.3: My Clients & Client Details (`MyClients.tsx`, `ClientDetails.tsx`, `ClientProgress.tsx`)
- **Endpoints**: `GET /trainer/clients`, `GET /trainer/clients/{member_id}`, `PUT /trainer/clients/{member_id}/progress-notes`
- **What it does**:
  - Lists only `accepted` clients for the logged-in trainer (`_get_accepted_client` blocks unauthorized trainers with `403 Forbidden`).
  - Shows each client's membership status, today's workout progress, last completed workout date, attendance streak, and overall workout completion %.
  - In `ClientDetails.tsx`, trainers can review workout/attendance history and save body measurements & coaching notes (`body_measurements_json`, `notes` on `member_profiles`).

### Feature 4.4: Exercise Library & Custom Exercise Builder (`ExerciseLibrary.tsx`, `ExerciseBuilder.tsx`)
- **Endpoints**: `GET /trainer/exercises`, `POST /trainer/exercises`, `PUT /trainer/exercises/{exercise_id}`
- **What it does**:
  - Displays 10 seeded **Global** default exercises across 7 categories (`Chest`, `Back`, `Biceps`, `Triceps`, `Shoulders`, `Legs`, `Core`) plus the trainer's own **Custom** exercises.
  - Supports uploading GIF/MP4/WebM/PNG/JPG media or specifying a URL, plus default sets, reps, rest seconds, difficulty, equipment, and instructions.
- **Ownership Security**: Trainers can edit **only** custom exercises where `is_global == False` and `created_by_user_id == trainer.user_id`. Attempting to edit global defaults or another trainer's custom exercise returns `403 Forbidden`.

### Feature 4.5: Workout Templates & Workout Builder (`WorkoutBuilder.tsx`)
- **Endpoints**: `GET/POST /trainer/templates`, `DELETE /trainer/templates/{id}`, `POST /trainer/workouts`
- **Service**: `backend/app/services/workout_service.py` (`assign_daily_workout`)
- **What it does**:
  - Trainer selects an accepted client and date, optionally loads a saved **Workout Template** (or saves the current exercise list as a new template), reorders exercises, customizes sets/reps/rest/notes, or toggles **Planned Rest Day**.
  - **Connection & Immutability**:
    - Enforces `TrainerClient.status == 'accepted'` (`403 Forbidden` otherwise).
    - Snapshots each exercise's name, muscle group, equipment, difficulty, instructions, and media URL into `workout_exercises`, and generates individual `workout_sets` rows (`1..target_sets`). Editing the source exercise later never alters assigned workout history.
    - If scheduled as a Rest Day for today/past, immediately records `AttendanceLog(status='rest_day')`.
    - Sends an in-app notification to the member.

### Feature 4.6: Assigned Workouts (`AssignedWorkouts.tsx` → `GET /api/v1/trainer/workouts`)
- **What it does**: Filterable list (`assigned`, `in_progress`, `completed`) showing live set completion counts and exercise badges as members check off sets in real time.

---

## 5. Member Workspace — All Features & Connections

All Member pages live under `frontend/src/pages/member/` and call `/api/v1/member/*`, `/api/v1/payments`, `/api/v1/plans`, and `/api/v1/members/me/subscription` (`backend/app/routers/member.py`).

### Feature 5.1: Member Dashboard (`Dashboard.tsx` → `GET /api/v1/member/dashboard`)
- **What it shows**: Active membership status & expiry date, assigned trainer, Today's Workout progress card, current/longest streak, total completed workouts, attendance percentage, and available rewards.

### Feature 5.2: My Profile (`Profile.tsx` → `GET/PUT /api/v1/member/profile`)
- **What it does**: Update name, phone, fitness goal, date of birth, gender, height (cm), weight (kg), emergency contact, and upload profile photo.

### Feature 5.3: My Membership & Receipts (`Membership.tsx` → `GET /api/v1/members/me/subscription`)
- **What it does**: Shows current active/expired plan, validity dates, subscription history, payment history, and a printable receipt modal (`GNX-RCP-...`) for approved payments.

### Feature 5.4: Pay / Renew Membership (`Payments.tsx` → `POST /api/v1/payments`, `GET /api/v1/member/payments`)
- **What it does**:
  - Displays active membership plans from `Owner` along with the gym's GPay QR image, copyable UPI ID, and payment instructions from `GymSettings`.
  - Member pays externally via GPay/UPI and submits the UTR reference number.
  - Duplicate UTR numbers are rejected (`409 Conflict`). Submitted payments start as `pending` and notify the Owner.

### Feature 5.5: Find Trainer & My Trainer (`FindTrainer.tsx`, `MyTrainer.tsx`)
- **Endpoints**: `GET /member/trainers`, `POST /member/trainer-requests`, `GET /member/my-trainer`
- **What it does**:
  - Browse active trainers, inspect specialization/experience/bio, and send a coaching request with a custom message.
  - Once accepted by the trainer, **My Trainer** displays the coach's profile, contact details (if `allow_trainer_contact_to_member` is enabled in Owner Settings), and workouts assigned by that trainer.

### Feature 5.6: Today's Workout — Set-by-Set Execution (`TodayWorkout.tsx`)
- **Endpoints**:
  - `GET /api/v1/member/workouts/today`
  - `POST /api/v1/member/workouts/{workout_id}/sets/{set_id}/complete`
  - `POST /api/v1/member/workouts/{workout_id}/finish`
- **How it works & connects**:
  1. Shows every assigned exercise with demo media (`ExerciseMediaPreview`), instructions, target sets/reps, and rest interval.
  2. Tapping a set immediately persists `is_completed`, `actual_reps`, and `completed_at` to `workout_sets`, updates `workout_exercises.is_completed`, moves `daily_workouts.status` to `in_progress`, and starts a live rest countdown timer in the UI.
  3. Reloading or closing the app resumes from the exact saved set state.
  4. **Finish Workout** stays disabled until 100% of sets are completed, and the backend (`finish_member_workout`) independently rejects incomplete submissions (`400 Bad Request`).
  5. Finishing triggers an atomic chain: marks `daily_workouts.status = 'completed'`, writes `AttendanceLog(status='present')`, runs `calculate_streaks()`, runs `evaluate_streak_rewards()`, and notifies the Trainer.

### Feature 5.7: Workout History (`WorkoutHistory.tsx` → `GET /api/v1/member/workout-history`)
- **What it does**: Expandable archive of past workouts showing snapshot exercise details, sets completed, trainer name, and completion timestamp.

### Feature 5.8: Attendance Calendar & Streak Rules (`Attendance.tsx` → `GET /api/v1/member/attendance`)
- **Service**: `backend/app/services/attendance_service.py`
- **Exact Rules Enforced**:
  - **Timezone**: Evaluated in gym timezone (`Asia/Kolkata`).
  - **Present** (Green): Assigned workout completed (`status == 'completed'`, `is_rest_day == False`).
  - **Leave** (Red): Assigned workout still incomplete **strictly after** its date ends (`workout_date < today`). Incomplete workouts on `today` or future dates are **never** prematurely marked Leave.
  - **Rest Day** (Sky Blue): Planned rest day (`is_rest_day == True`). Preserves the streak without incrementing the streak counter.
  - **Unscheduled** (Neutral Grey): No workout assigned. Never automatically counted as Present.
  - **Uniqueness**: Database `UniqueConstraint("member_id", "attendance_date")` prevents duplicate attendance entries for the same member and date.

### Feature 5.9: Streak Rewards (`Rewards.tsx` → `GET /api/v1/member/rewards`, `POST /api/v1/member/rewards/{id}/redeem`)
- **Service**: `backend/app/services/reward_service.py`
- **Milestones**:
  - **7-day streak**: Bronze Consistency Badge (`achievement`)
  - **30-day streak**: 10% Renewal Discount or 500 Fit-Credits (`discount`, 90-day expiry)
  - **60-day streak**: 1000 Fit-Credits (`fit_credits`, 120-day expiry)
  - **90-day streak**: 20% Renewal Discount (`discount`, 180-day expiry)
- **Duplicate Prevention**: `UniqueConstraint("member_id", "milestone_days")` on `member_rewards` + pre-check ensures each milestone reward is generated at most once per member.

---

## 6. Cross-Module Connection Matrix (Database Foreign Keys & Events)

| Trigger / Action | Source Table(s) | Downstream Table(s) Updated | Downstream Role Impacted |
| :--- | :--- | :--- | :--- |
| Owner updates Gym Settings / QR | `gym_settings` | — | **Member** sees new QR & UPI ID on `/member/payments`; contact visibility on `/member/my-trainer` |
| Owner creates/edits Plan | `membership_plans` | — | **Member** sees active plans on `/member/payments` (old subscriptions keep snapshot) |
| Member submits UTR | `payments` (`pending`) | `notifications` | **Owner** receives notification and reviews on `/owner/payments` |
| Owner approves UTR | `payments` (`approved`) | `subscriptions` (`active`), `audit_logs`, `notifications` | **Member** receives receipt + active validity dates; **Owner** revenue charts update |
| Member requests Trainer | `trainer_clients` (`pending`) | `notifications` | **Trainer** sees profile & request on `/trainer/requests` |
| Trainer accepts Request | `trainer_clients` (`accepted`) | `notifications` | **Member** sees coach on `/member/my-trainer`; **Trainer** can assign workouts |
| Trainer assigns Workout | `exercises`, `workout_templates` | `daily_workouts`, `workout_exercises`, `workout_sets`, `notifications` | **Member** sees workout on `/member/today-workout` |
| Member completes Sets | `workout_sets` | `workout_exercises`, `daily_workouts` (`in_progress`) | **Trainer** sees live % progress on Dashboard & Assigned Workouts |
| Member finishes Workout | `daily_workouts` (`completed`) | `attendance_logs` (`present`), `member_rewards`, `notifications` | **Member** streak & rewards update; **Trainer** receives completion alert |
| Day ends with missed workout | `daily_workouts` (`workout_date < today`) | `attendance_logs` (`leave`) | **Member** streak resets; **Owner** & **Trainer** attendance stats reflect Leave |
