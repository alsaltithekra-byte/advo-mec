from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime
from sqlalchemy.orm import relationship
from app.db.base import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)

    username = Column(String(100), unique=True, index=True, nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)

    # "visitor" | "adventurer"
    role = Column(String(20), nullable=False, default="visitor")

    bio = Column(Text, nullable=True)

    # ✅ NEW – what makes adventurer unique
    specialty = Column(String(100), nullable=True)       # hiking, climbing, wadis
    experience_years = Column(Integer, nullable=True)    # years
    location = Column(String(100), nullable=True)        # Oman / Muscat / etc

    created_at = Column(
        DateTime(timezone=True),
        default=datetime.utcnow,
        nullable=False,
    )

    # ---------- Relationships ----------
    posts = relationship("Post", back_populates="user", cascade="all, delete-orphan")
    routes = relationship("Route", back_populates="owner", cascade="all, delete-orphan")
    expeditions = relationship("Expedition", back_populates="user", cascade="all, delete-orphan")
    gear_items = relationship("GearItem", back_populates="user", cascade="all, delete-orphan")

    following = relationship(
        "Follow",
        foreign_keys="Follow.follower_id",
        back_populates="follower",
        cascade="all, delete-orphan",
    )

    followers = relationship(
        "Follow",
        foreign_keys="Follow.following_id",
        back_populates="following",
        cascade="all, delete-orphan",
    )
