import os
import uuid
from pathlib import Path
from typing import Annotated

from app.api.deps import get_current_user
from app.models.user import User
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

router = APIRouter(prefix="/uploads", tags=["uploads"])

MEDIA_DIR = Path(os.getenv("MEDIA_DIR", "media"))
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB
MAX_FILES = 5


@router.post("", status_code=status.HTTP_201_CREATED)
async def upload_images(
    files: Annotated[list[UploadFile], File(...)],
    _current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, list[str]]:
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Не выбраны файлы для загрузки",
        )
    if len(files) > MAX_FILES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Можно загрузить не более {MAX_FILES} фотографий",
        )

    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    saved_urls: list[str] = []

    for upload in files:
        ext = Path(upload.filename or "").suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Недопустимый формат файла: {ext or 'unknown'}. "
                    "Разрешены: jpg, png, webp, gif"
                ),
            )

        content = await upload.read()
        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Размер одного файла не должен превышать 5 МБ",
            )

        filename = f"{uuid.uuid4().hex}{ext}"
        file_path = MEDIA_DIR / filename
        file_path.write_bytes(content)
        saved_urls.append(f"/media/{filename}")

    return {"urls": saved_urls}
