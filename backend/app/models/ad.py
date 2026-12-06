from datetime import datetime

from app.db.session import Base
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship


class Ad(Base):
    __tablename__ = "ads"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    title: Mapped[str] = mapped_column(String(200), index=True)
    description: Mapped[str] = mapped_column(Text)
    price: Mapped[int] = mapped_column(Integer, default=0, index=True)
    deal_type: Mapped[str] = mapped_column(String(20), default="sale", index=True)
    condition: Mapped[str] = mapped_column(String(20), default="used")
    dormitory: Mapped[str] = mapped_column(String(100), default="", index=True)
    vk_link: Mapped[str] = mapped_column(String(255), default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
    )

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"))

    owner = relationship("User", back_populates="ads")
    category = relationship("Category", back_populates="ads")
    images = relationship(
        "AdImage",
        back_populates="ad",
        cascade="all, delete-orphan",
        order_by="AdImage.position",
    )


class AdImage(Base):
    __tablename__ = "ad_images"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    ad_id: Mapped[int] = mapped_column(ForeignKey("ads.id", ondelete="CASCADE"))
    image_url: Mapped[str] = mapped_column(String(500))
    position: Mapped[int] = mapped_column(Integer, default=0)

    ad = relationship("Ad", back_populates="images")
