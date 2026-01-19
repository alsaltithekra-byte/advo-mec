# backend/app/models/routes.py

from datetime import datetime

from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    Float,
    Boolean,
    DateTime,
    ForeignKey,
)
from sqlalchemy.orm import relationship

from app.db.base import Base


class Route(Base):
    """
    Simple hiking / driving route saved by an adventurer.
    """
    __tablename__ = "routes"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    name = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)

    gpx_url = Column(String(512), nullable=True)
    distance_km = Column(Float, nullable=True)
    difficulty = Column(String(50), nullable=True)  # easy / medium / hard

    is_public = Column(Boolean, nullable=False, default=True)

    created_at = Column(
        DateTime(timezone=True),
        default=datetime.utcnow,
        nullable=False,
    )

    # NOTE:
    # matches User.routes back_populates="owner"
    owner = relationship("User", back_populates="routes")
