from app.database.base import Base
from app.database.connection import engine
from app.database.session import SessionLocal
import app.models  # noqa: F401
from app.services.seed_service import seed_demo_data


def run() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        summary = seed_demo_data(db)
        print("GYMNEX demo seed completed successfully:")
        for key, value in summary.items():
            print(f"  - {key}: {value}")
    finally:
        db.close()


if __name__ == "__main__":
    run()
