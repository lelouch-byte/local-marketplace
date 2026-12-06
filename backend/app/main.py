from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from app.db.session import Base, SessionLocal, engine
from app.models.category import Category

DEFAULT_CATEGORIES = [
    "Мебель",
    "Бытовая техника",
    "Электроника",
    "Книги и учеба",
    "Одежда и обувь",
    "Спорт и отдых",
    "Другое",
]


def init_db(db: Session) -> None:
    Base.metadata.create_all(bind=engine)

    if db.query(Category).first() is None:
        categories = [Category(name=name) for name in DEFAULT_CATEGORIES]
        db.add_all(categories)
        db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    db = SessionLocal()
    try:
        init_db(db)
    finally:
        db.close()
    yield


app = FastAPI(title="Backend API", lifespan=lifespan)

origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    return {"status": "ok"}
