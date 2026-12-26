# GYMNEX Setup & Run Guide

## Prerequisites
- Python 3.11+ (tested on Python 3.14)
- Node.js 20+ / npm 10+

## 1. Backend Setup
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
python seed.py
uvicorn app.main:app --reload --port 8000
```
- Swagger API Docs: http://localhost:8000/docs

## 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
- Web Application: http://localhost:5173

## 3. Demo Accounts (Password: `Gymnex@123`)
- **Owner**: `owner@gymnex.com`
- **Trainer 1**: `trainer@gymnex.com`
- **Trainer 2**: `trainer2@gymnex.com`
- **Member 1** (29-day streak + today's workout ready to finish for 30-day reward): `member1@gymnex.com`
- **Member 2**: `member2@gymnex.com`

## 4. Running Automated Tests
```bash
cd backend
.venv/bin/pytest -v
```
