from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str


class OwnerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    vk_link: str
    dormitory: str


class AdImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    image_url: str
    position: int


class AdCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=5, max_length=2000)
    price: int = Field(default=0, ge=0)
    deal_type: Literal["sale", "free", "exchange"] = "sale"
    condition: Literal["new", "used"] = "used"
    category: str = Field(..., min_length=1, max_length=100)
    dormitory: str = Field(default="", max_length=100)
    vk_link: str = Field(default="", max_length=255)
    image_urls: list[str] = Field(default_factory=list, max_length=5)

    @model_validator(mode="after")
    def normalize_deal_type(self) -> "AdCreate":
        if self.deal_type in ("free", "exchange"):
            self.price = 0
        elif self.deal_type == "sale" and self.price == 0:
            self.deal_type = "free"
        return self


class AdUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, min_length=5, max_length=2000)
    price: int | None = Field(default=None, ge=0)
    deal_type: Literal["sale", "free", "exchange"] | None = None
    is_active: bool | None = None


class AdOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    price: int
    deal_type: str
    condition: str
    dormitory: str
    vk_link: str
    is_active: bool
    created_at: datetime
    user_id: int
    category: CategoryOut
    owner: OwnerOut
    images: list[AdImageOut] = Field(default_factory=list)


class AdListResponse(BaseModel):
    items: list[AdOut]
    total: int
    page: int
    page_size: int
    pages: int
