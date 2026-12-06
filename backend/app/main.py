import os
from contextlib import asynccontextmanager
from pathlib import Path

from app.api.v1.ads import router as ads_router
from app.api.v1.auth import router as auth_router
from app.api.v1.uploads import router as uploads_router
from app.db.init_db import init_db
from app.db.session import SessionLocal
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

MEDIA_DIR = Path(os.getenv("MEDIA_DIR", "media"))
MEDIA_DIR.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db = SessionLocal()
    try:
        init_db(db)
    finally:
        db.close()
    yield


app = FastAPI(title="Политех Маркет API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(auth_router, prefix="/api/v1")
app.include_router(ads_router, prefix="/api/v1")
app.include_router(uploads_router, prefix="/api/v1")

app.mount("/media", StaticFiles(directory=str(MEDIA_DIR)), name="media")

FRONTEND_CANDIDATES = (
    Path("/app/frontend"),
    Path(__file__).resolve().parents[2] / "frontend",
)
for candidate in FRONTEND_CANDIDATES:
    if candidate.is_dir():
        app.mount(
            "/",
            StaticFiles(directory=str(candidate), html=True),
            name="frontend",
        )
        break
