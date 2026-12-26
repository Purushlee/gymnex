# GYMNEX Architecture (v1.0)

GYMNEX is built as a **Modular Monolith** serving a single gym across three role-scoped workspaces (**Owner**, **Trainer**, and **Member**).

## Layers

1. **Presentation Layer (`frontend/src/`)**: React 19 + TypeScript + Tailwind CSS + Recharts + Lucide icons. Role-based routing isolates `/owner/*`, `/trainer/*`, and `/member/*`.
2. **API Integration (`frontend/src/services/api.ts`)**: Typed fetch wrapper injecting JWT Bearer tokens and handling 401 session expiration cleanly.
3. **Backend API Layer (`backend/app/routers/`)**: FastAPI routers (`auth`, `common`, `owner`, `trainer`, `member`) enforcing Pydantic validation and strict role dependencies.
4. **Business Services (`backend/app/services/`)**: Domain logic isolated from HTTP handlers (`payment_service`, `workout_service`, `attendance_service`, `reward_service`, `notification_service`, `audit_service`, `seed_service`).
5. **Persistence (`backend/app/models/` & `backend/app/database/`)**: SQLAlchemy 2.x ORM backed by SQLite (WAL mode + foreign keys enabled) for local/single-gym deployment and PostgreSQL-ready for production.
6. **Media Storage (`backend/uploads/`)**: Validated file uploads (magic bytes + extension + size check) served via `/uploads`.

## Future Multi-Gym Readiness

Core tables carry `gym_id` (default `1`). Backend authorization always derives `gym_id` from the authenticated `User` record rather than trusting client-supplied parameters.
