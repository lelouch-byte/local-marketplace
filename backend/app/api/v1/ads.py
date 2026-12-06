import math
from typing import Annotated

from app.api.deps import get_current_user
from app.db.init_db import CATEGORY_DEFAULT_IMAGES, DEFAULT_VK_LINK
from app.db.session import get_db
from app.models import Ad, AdImage, Category, User
from app.schemas.ad import AdCreate, AdListResponse, AdOut, AdUpdate, CategoryOut
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload, selectinload

router = APIRouter(tags=["ads"])


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Annotated[Session, Depends(get_db)]) -> list[CategoryOut]:
    categories = db.query(Category).order_by(Category.id.asc()).all()
    return [CategoryOut.model_validate(cat) for cat in categories]


@router.get("/ads", response_model=AdListResponse)
def list_ads(
    db: Annotated[Session, Depends(get_db)],
    search: Annotated[str | None, Query()] = None,
    category: Annotated[str | None, Query()] = None,
    deal_type: Annotated[str | None, Query()] = None,
    dormitory: Annotated[str | None, Query()] = None,
    price_min: Annotated[int | None, Query(ge=0)] = None,
    price_max: Annotated[int | None, Query(ge=0)] = None,
    sort: Annotated[str, Query()] = "newest",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=50)] = 8,
) -> AdListResponse:
    query = (
        db.query(Ad)
        .options(
            joinedload(Ad.category),
            joinedload(Ad.owner),
            selectinload(Ad.images),
        )
        .filter(Ad.is_active.is_(True))
    )

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(Ad.title.ilike(pattern), Ad.description.ilike(pattern))
        )

    if category and category != "all":
        query = query.join(Category).filter(Category.slug == category)

    if deal_type and deal_type != "all":
        query = query.filter(Ad.deal_type == deal_type)

    if dormitory and dormitory != "all":
        query = query.filter(Ad.dormitory == dormitory)

    if price_min is not None:
        query = query.filter(Ad.price >= price_min)

    if price_max is not None:
        query = query.filter(Ad.price <= price_max)

    total = query.count()

    if sort == "price_asc":
        query = query.order_by(Ad.price.asc(), Ad.created_at.desc())
    elif sort == "price_desc":
        query = query.order_by(Ad.price.desc(), Ad.created_at.desc())
    else:
        query = query.order_by(Ad.created_at.desc())

    offset = (page - 1) * page_size
    ads = query.offset(offset).limit(page_size).all()
    pages = max(1, math.ceil(total / page_size))

    return AdListResponse(
        items=[AdOut.model_validate(ad) for ad in ads],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.get("/ads/my", response_model=list[AdOut])
def list_my_ads(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[AdOut]:
    ads = (
        db.query(Ad)
        .options(
            joinedload(Ad.category),
            joinedload(Ad.owner),
            selectinload(Ad.images),
        )
        .filter(Ad.user_id == current_user.id)
        .order_by(Ad.created_at.desc())
        .all()
    )
    return [AdOut.model_validate(ad) for ad in ads]


@router.get("/ads/{ad_id}", response_model=AdOut)
def get_ad(ad_id: int, db: Annotated[Session, Depends(get_db)]) -> AdOut:
    ad = (
        db.query(Ad)
        .options(
            joinedload(Ad.category),
            joinedload(Ad.owner),
            selectinload(Ad.images),
        )
        .filter(Ad.id == ad_id)
        .first()
    )
    if ad is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Объявление не найдено",
        )
    return AdOut.model_validate(ad)


@router.post("/ads", response_model=AdOut, status_code=status.HTTP_201_CREATED)
def create_ad(
    payload: AdCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AdOut:
    cat = db.query(Category).filter(Category.slug == payload.category).first()
    if cat is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Категория не найдена",
        )

    vk_link = current_user.vk_link or payload.vk_link.strip() or DEFAULT_VK_LINK
    if vk_link and not vk_link.startswith(("http://", "https://")):
        vk_link = f"https://vk.ru/{vk_link.lstrip('@/')}"

    dormitory = current_user.dormitory or payload.dormitory.strip() or "Общежитие №12"

    new_ad = Ad(
        title=payload.title.strip(),
        description=payload.description.strip(),
        price=payload.price,
        deal_type=payload.deal_type,
        condition=payload.condition,
        dormitory=dormitory,
        vk_link=vk_link,
        is_active=True,
        user_id=current_user.id,
        category_id=cat.id,
    )
    db.add(new_ad)
    db.flush()

    clean_urls = [u.strip() for u in payload.image_urls[:5] if u.strip()]
    if not clean_urls:
        default_img = CATEGORY_DEFAULT_IMAGES.get(cat.slug, "/assets/demo-other.svg")
        clean_urls = [default_img]

    for idx, url in enumerate(clean_urls):
        db.add(AdImage(ad_id=new_ad.id, image_url=url, position=idx))

    db.commit()

    created = (
        db.query(Ad)
        .options(
            joinedload(Ad.category),
            joinedload(Ad.owner),
            selectinload(Ad.images),
        )
        .filter(Ad.id == new_ad.id)
        .first()
    )
    return AdOut.model_validate(created)


@router.patch("/ads/{ad_id}", response_model=AdOut)
def update_ad(
    ad_id: int,
    payload: AdUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AdOut:
    ad = (
        db.query(Ad)
        .options(
            joinedload(Ad.category),
            joinedload(Ad.owner),
            selectinload(Ad.images),
        )
        .filter(Ad.id == ad_id)
        .first()
    )
    if ad is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Объявление не найдено",
        )
    if ad.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Нет прав на изменение чужого объявления",
        )

    if payload.title is not None:
        ad.title = payload.title.strip()
    if payload.description is not None:
        ad.description = payload.description.strip()
    if payload.price is not None:
        ad.price = payload.price
    if payload.deal_type is not None:
        ad.deal_type = payload.deal_type
    if payload.is_active is not None:
        ad.is_active = payload.is_active

    db.commit()
    db.refresh(ad)
    return AdOut.model_validate(ad)


@router.delete("/ads/{ad_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_ad(
    ad_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Response:
    ad = db.query(Ad).filter(Ad.id == ad_id).first()
    if ad is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Объявление не найдено",
        )
    if ad.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Нет прав на удаление чужого объявления",
        )

    db.delete(ad)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
