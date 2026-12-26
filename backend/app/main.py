from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import get_settings
from app.database.base import Base
from app.database.connection import engine
from app.database.session import SessionLocal
import app.models  # noqa: F401
from app.models.user import User
from app.routers import auth, common, fitmind, member, owner, scheduling, trainer
from app.services.seed_service import seed_demo_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    if settings.APP_ENV == "development":
        db = SessionLocal()
        try:
            if db.query(User).count() == 0:
                seed_demo_data(db)
        finally:
            db.close()
    yield


settings = get_settings()

app = FastAPI(
    title="GYMNEX API",
    description="Single Gym Management & Fitness Tracking Platform (v1.0)",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_origin_regex=r"https://.*\.onrender\.com",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

app.include_router(auth.router, prefix="/api/v1")
app.include_router(common.router, prefix="/api/v1")
app.include_router(owner.router, prefix="/api/v1")
app.include_router(trainer.router, prefix="/api/v1")
app.include_router(member.router, prefix="/api/v1")
app.include_router(fitmind.router, prefix="/api/v1")
app.include_router(scheduling.router, prefix="/api/v1")


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok", "app": settings.APP_NAME, "version": "1.0.0"}
