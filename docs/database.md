# GYMNEX Database Schema

GYMNEX uses 18 normalized relational tables managed via SQLAlchemy ORM and Alembic (`backend/alembic/`).

| # | Table | Purpose |
|---|-------|---------|
| 1 | `users` | Authentication credentials, role (`owner`, `trainer`, `member`), `is_active`, `token_version` |
| 2 | `gym_settings` | Single gym configuration, logo, UPI ID, GPay QR path, timezone (`Asia/Kolkata`) |
| 3 | `member_profiles` | Member ID (`GNX-M001`), fitness goal, DOB, gender, height/weight, measurements |
| 4 | `trainer_profiles` | Trainer ID (`GNX-T001`), specialization, experience years, bio |
| 5 | `membership_plans` | Configurable gym plans (`name`, `duration_days`, `amount` as `Numeric(10,2)`) |
| 6 | `subscriptions` | Member subscriptions storing plan snapshots (`plan_name_snapshot`, `duration_days_snapshot`, `amount_snapshot`) |
| 7 | `payments` | Manual UTR submissions (`utr_number` unique), approval status, generated `receipt_number` |
| 8 | `trainer_clients` | Connection requests (`pending`, `accepted`, `rejected`, `disconnected`) |
| 9 | `exercises` | Global defaults (`is_global=True`) and trainer custom exercises (`created_by_user_id`) |
| 10 | `workout_templates` | Reusable trainer workout templates |
| 11 | `workout_template_exercises` | Ordered exercises inside a template |
| 12 | `daily_workouts` | Assigned workout or rest day per `(member_id, workout_date)` |
| 13 | `workout_exercises` | Exercise snapshot at assignment time (preserves history even if source exercise is edited) |
| 14 | `workout_sets` | Individual set completion (`is_completed`, `actual_reps`, `weight_kg`, `completed_at`) |
| 15 | `attendance_logs` | Daily attendance with unique `(member_id, attendance_date)` constraint |
| 16 | `member_rewards` | Streak milestone rewards with unique `(member_id, milestone_days)` constraint |
| 17 | `notifications` | In-app notifications for payment, trainer requests, workouts, and rewards |
| 18 | `audit_logs` | Immutable administrative audit trail for payment decisions, subscription corrections, and settings |
