from datetime import datetime
from sqlalchemy import Column, Integer, ForeignKey, DateTime, String
from sqlalchemy.orm import relationship
from app.db.base import Base


class Booking(Base):
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True, index=True)

    expedition_id = Column(Integer, ForeignKey("expeditions.id", ondelete="CASCADE"))
    visitor_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"))

    # status values you are already using:
    #  - confirmed  (approved, not yet paid)
    #  - cancelled  (rejected)
    #  - paid       (approved + paid)
    status = Column(String(20), default="confirmed")  # confirmed | cancelled | paid
    created_at = Column(DateTime, default=datetime.utcnow)

    expedition = relationship("Expedition", back_populates="bookings")
    visitor = relationship("User")