import os
import time
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from app.db.base import Base
from app.db.session import engine

# ✅ IMPORT ROUTERS DIRECTLY (NOT FROM app.routers)
from app.routers.auth import router as auth_router
from app.routers.posts import router as posts_router
from app.routers.users import router as users_router
from app.routers.gear import router as gear_router
from app.routers.routes import router as routes_router
from app.routers.expeditions import router as expeditions_router
from app.routers.follow import router as follow_router
from app.routers.bookings import router as bookings_router  # bookings

app = FastAPI(title="ADVO Backend")

# ---------------- CORS ----------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------- MEDIA ----------------
MEDIA_DIR = "media"
os.makedirs(MEDIA_DIR, exist_ok=True)
app.mount("/media", StaticFiles(directory=MEDIA_DIR), name="media")


# ---------------- DB WAIT ----------------
def wait_for_db(max_retries: int = 20, delay_sec: float = 1.5) -> None:
    for attempt in range(1, max_retries + 1):
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            print(f"[DB] Connected on attempt {attempt}")
            return
        except OperationalError as e:
            print(f"[DB] Not ready (attempt {attempt}/{max_retries}): {e}")
            time.sleep(delay_sec)

    raise RuntimeError("Database not ready after retries")


wait_for_db()
Base.metadata.create_all(bind=engine)

# ---------------- ROUTERS ----------------
app.include_router(auth_router, prefix="/auth", tags=["auth"])
app.include_router(posts_router, tags=["posts"])
app.include_router(users_router, tags=["users"])          # was prefix="/users"
app.include_router(gear_router, tags=["gear"])            # was prefix="/gear"
app.include_router(routes_router, tags=["routes"])        # was prefix="/routes"
app.include_router(expeditions_router, tags=["expeditions"])  # was prefix="/expeditions"
app.include_router(follow_router, tags=["follow"])
app.include_router(bookings_router, tags=["bookings"])    # was prefix="/bookings"

# ---------------- HEALTH ----------------
@app.get("/health")
def health():
    return {"status": "ok"}