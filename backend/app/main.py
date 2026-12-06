from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from app.db.session import engine, Base, SessionLocal
# Обязательно импортируем все модели до вызова create_all, чтобы SQLAlchemy их зарегистрировал
from app.models.category import Category  # noqa: F401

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
    # Создаем все таблицы
    Base.metadata.create_all(bind=engine)

    # Проверяем, пуста ли таблица categories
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

# Настройка CORS для локальной разработки фронтенда (React, Vue, Vite и т.д.)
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
