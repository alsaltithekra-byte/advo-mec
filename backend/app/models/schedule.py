# backend/app/models/schedule.py

from datetime import datetime

from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship

from app.db.base import Base


class ScheduleAdventure(Base):
    __tablename__ = "adventure_schedules"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    title = Column(String(200), nullable=False)
    notes = Column(Text, nullable=True)

    planned_for = Column(DateTime(timezone=True), nullable=False)

    status = Column(String(20), nullable=False, default="planned")

    created_at = Column(
        DateTime(timezone=True),
        default=datetime.utcnow,
        nullable=False,
    )

    user = relationship("User", back_populates="schedules")
