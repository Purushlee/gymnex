# GYMNEX REST API Reference

Base URL: `/api/v1` · Interactive Swagger UI: `http://localhost:8000/docs`

## Authentication & Common
- `POST /auth/login` — Rate-limited login returning JWT Bearer token
- `POST /auth/logout` — Increments `token_version` to invalidate existing tokens
- `GET /auth/me` — Current user summary
- `POST /auth/reset-password` — Development/test password reset
- `GET /gym-profile` — Gym info, UPI ID, GPay QR
- `GET /plans` — Active membership plans
- `GET /notifications`, `PATCH /notifications/{id}/read`, `POST /notifications/read-all`
- `POST /uploads/media` — Authenticated media upload with magic-byte verification

## Owner Endpoints (`/owner/*`, Owner Role Required)
- `GET /owner/dashboard` — Live metrics, charts, recent registrations, upcoming expiries
- `GET/POST /owner/members`, `GET/PUT /owner/members/{id}`
- `GET/POST /owner/trainers`, `GET/PUT /owner/trainers/{id}`
- `GET/POST /owner/plans`, `PUT /owner/plans/{id}`
- `GET /owner/payments`, `PATCH /owner/payments/{id}/approve`, `PATCH /owner/payments/{id}/reject`
- `GET /owner/subscriptions`, `PATCH /owner/subscriptions/{id}/correct`
- `GET /owner/attendance`
- `GET /owner/reports` (`?export=payments_csv` for CSV download)
- `GET/PUT /owner/settings`

## Trainer Endpoints (`/trainer/*`, Trainer Role Required)
- `GET /trainer/dashboard`
- `GET /trainer/clients`, `GET /trainer/clients/{member_id}`, `PUT /trainer/clients/{member_id}/progress-notes`
- `GET /trainer/requests`, `PATCH /trainer/requests/{request_id}`
- `GET/POST /trainer/exercises`, `PUT /trainer/exercises/{exercise_id}`
- `GET/POST /trainer/templates`, `DELETE /trainer/templates/{template_id}`
- `GET/POST /trainer/workouts`

## Member Endpoints (Member Role Required)
- `GET /member/dashboard`
- `GET/PUT /member/profile`
- `GET /members/me/subscription`
- `POST /payments`, `GET /member/payments`
- `GET /member/trainers`, `POST /member/trainer-requests`, `GET /member/my-trainer`
- `GET /member/workouts/today`, `POST /member/workouts/{id}/sets/{set_id}/complete`, `POST /member/workouts/{id}/finish`
- `GET /member/workout-history`
- `GET /member/attendance`
- `GET /member/rewards`, `POST /member/rewards/{id}/redeem`
