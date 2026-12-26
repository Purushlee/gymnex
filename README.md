# GYMNEX — Single Gym Management & Fitness Tracking Platform (v1.0)

GYMNEX brings gym owners, trainers, and members into one unified web application:
- **Owner Workspace**: Live analytics dashboard, member & trainer management, membership plans, GPay QR & manual UTR verification, subscription management, attendance overview, CSV/printable reports, and gym settings.
- **Trainer Workspace**: Client requests, active clients, global & custom exercise library, reusable workout templates, daily workout builder (with Rest Day scheduling), assigned workouts, and client progress tracking.
- **Member Workspace**: Mobile-friendly daily workout execution with set-by-set persistence, exercise media previews, GPay QR + UTR payment submission, trainer discovery, monthly attendance calendar, and streak milestone rewards (7 / 30 / 60 / 90 days).

## Tech Stack
- **Frontend**: React, TypeScript, Vite, Tailwind CSS, Lucide Icons, Recharts
- **Backend**: Python FastAPI, SQLAlchemy, Pydantic, Alembic, JWT (`PyJWT`), Argon2 (`argon2-cffi`)
- **Database**: SQLite (dev/single-gym) · PostgreSQL-ready

## Quick Start
See [docs/setup.md](docs/setup.md) for full setup instructions, demo credentials, and test commands.
- Backend API & Swagger: `http://localhost:8000/docs`
- Frontend App: `http://localhost:5173`
