from typing import Annotated

from app.api.deps import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import (
    TokenOut,
    UserLogin,
    UserOut,
    UserProfileUpdate,
    UserRegister,
)
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

router = APIRouter(prefix="/auth", tags=["auth"])


def _normalize_vk_link(vk_link: str) -> str:
    cleaned = vk_link.strip()
    if cleaned and not cleaned.startswith(("http://", "https://")):
        cleaned = f"https://vk.ru/{cleaned.lstrip('@/')}"
    return cleaned


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(
    payload: UserRegister,
    db: Annotated[Session, Depends(get_db)],
) -> TokenOut:
    email_norm = payload.email.strip().lower()
    if "@" not in email_norm:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Некорректный формат email",
        )

    existing = db.query(User).filter(User.email == email_norm).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Пользователь с таким email уже зарегистрирован",
        )

    user = User(
        email=email_norm,
        name=payload.name.strip(),
        hashed_password=hash_password(payload.password),
        vk_link=_normalize_vk_link(payload.vk_link),
        dormitory=payload.dormitory.strip(),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id)
    return TokenOut(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=TokenOut)
def login(
    payload: UserLogin,
    db: Annotated[Session, Depends(get_db)],
) -> TokenOut:
    email_norm = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email_norm).first()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный email или пароль",
        )

    token = create_access_token(user.id)
    return TokenOut(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: Annotated[User, Depends(get_current_user)]) -> UserOut:
    return UserOut.model_validate(current_user)


@router.patch("/me", response_model=UserOut)
def update_me(
    payload: UserProfileUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> UserOut:
    if payload.name is not None:
        current_user.name = payload.name.strip()
    if payload.vk_link is not None:
        current_user.vk_link = _normalize_vk_link(payload.vk_link)
    if payload.dormitory is not None:
        current_user.dormitory = payload.dormitory.strip()

    db.commit()
    db.refresh(current_user)
    return UserOut.model_validate(current_user)
