from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class UserRegister(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=4, max_length=100)
    name: str = Field(default="Студент ТПУ", min_length=2, max_length=100)
    vk_link: str = Field(..., min_length=5, max_length=255)
    dormitory: str = Field(default="Общежитие №12", max_length=100)


class UserLogin(BaseModel):
    email: str
    password: str


class UserProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    vk_link: str | None = Field(default=None, min_length=5, max_length=255)
    dormitory: str | None = Field(default=None, min_length=2, max_length=100)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    name: str
    vk_link: str
    dormitory: str
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
