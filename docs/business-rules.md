# GYMNEX Business Rules

## 1. Payment & Subscription Integrity
- Payments use external GPay/UPI + manual UTR verification in v1.0.
- Duplicate `utr_number` values are rejected (`409 Conflict`).
- Approving a payment runs atomically: generates `GNX-RCP-...` receipt, marks payment `approved`, activates/extends `Subscription` using purchase-time plan snapshots, records an `AuditLog`, and notifies the member.
- Editing a `MembershipPlan` never mutates existing subscriptions or payment records.

## 2. Trainer-Client & Exercise Rules
- Trainers can assign workouts **only** to members with an `accepted` `TrainerClient` connection.
- Trainers can edit only their own custom exercises; global default exercises and other trainers' custom exercises return `403 Forbidden`.
- Assigned workouts store an immutable snapshot of exercise name, muscle group, equipment, difficulty, instructions, and media URLs.

## 3. Set-Level Completion, Attendance & Streak Rewards
- Completing a set persists immediately in `workout_sets`.
- `POST /member/workouts/{id}/finish` validates that **every** set in **every** exercise is completed before finalizing.
- Attendance rules evaluated in `Asia/Kolkata` timezone:
  - Assigned workout completed -> `present`
  - Assigned workout incomplete **after** its date ends (`workout_date < today`) -> `leave` (never marked Leave before day end)
  - Planned rest day (`is_rest_day=True`) -> `rest_day` (preserves streak without incrementing)
  - No workout assigned -> `unscheduled` (never counted as Present)
- Streaks unlock rewards once per `(member_id, milestone_days)`:
  - **7 days**: Achievement Badge
  - **30 days**: 10% Renewal Discount or 500 Fit-Credits
  - **60 days**: 1000 Fit-Credits
  - **90 days**: 20% Renewal Discount
