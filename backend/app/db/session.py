import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Use same URL as docker-compose (or override with env var)
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://advo:password@db:5432/advo",
)

# Engine & session factory
engine = create_engine(DATABASE_URL, future=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


# FastAPI dependency
def get_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()