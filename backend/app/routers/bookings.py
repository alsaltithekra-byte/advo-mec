from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.db.session import get_session
from app.models.booking import Booking
from app.models.expeditions import Expedition
from app.models.user import User
from app.core.security import get_token_subject

router = APIRouter(prefix="/bookings", tags=["bookings"])


# ---------- Schemas ----------

class BookingOut(BaseModel):
    id: int
    expedition_id: int
    visitor_id: int
    visitor_username: str
    status: str

    class Config:
        from_attributes = True


class BookingStatusUpdate(BaseModel):
    status: str  # confirmed | cancelled | paid


# ---------- Helpers ----------

def get_current_user(token: str, db: Session) -> User:
    user_id = get_token_subject(token)
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ---------- Routes ----------

@router.post("/join/{expedition_id}", response_model=BookingOut)
def join_expedition(
    expedition_id: int,
    token: str = Query(...),
    db: Session = Depends(get_session),
):
    """
    Visitor joins an expedition.
    Returns the created booking as BookingOut.
    """
    user = get_current_user(token, db)

    if user.role != "visitor":
        raise HTTPException(
            status_code=403,
            detail="Only visitors can join expeditions",
        )

    expedition = db.get(Expedition, expedition_id)
    if not expedition:
        raise HTTPException(status_code=404, detail="Expedition not found")

    existing = (
        db.query(Booking)
        .filter(
            Booking.expedition_id == expedition_id,
            Booking.visitor_id == user.id,
        )
        .first()
    )

    if existing:
        raise HTTPException(
            status_code=400,
            detail="You already joined this expedition",
        )

    booking = Booking(
        expedition_id=expedition_id,
        visitor_id=user.id,
        status="confirmed",
    )

    db.add(booking)
    db.commit()
    db.refresh(booking)

    return BookingOut(
        id=booking.id,
        expedition_id=booking.expedition_id,
        visitor_id=booking.visitor_id,
        visitor_username=user.username,
        status=booking.status,
    )


@router.get("/me", response_model=List[BookingOut])
def list_my_bookings(
    token: str = Query(...),
    db: Session = Depends(get_session),
):
    """
    Visitor: list all my bookings.
    Used by the visitor "My Bookings" tab.
    """
    user = get_current_user(token, db)

    bookings = (
        db.query(Booking)
        .filter(Booking.visitor_id == user.id)
        .order_by(Booking.created_at.desc())
        .all()
    )

    return [
        BookingOut(
            id=b.id,
            expedition_id=b.expedition_id,
            visitor_id=b.visitor_id,
            visitor_username=b.visitor.username,
            status=b.status,
        )
        for b in bookings
    ]


@router.get("/expedition/{expedition_id}", response_model=List[BookingOut])
def list_participants(
    expedition_id: int,
    token: str = Query(...),
    db: Session = Depends(get_session),
):
    """
    Adventurer: list all visitors who joined a given expedition.
    Used by "Bookings (Who Joined)" tab.
    """
    user = get_current_user(token, db)

    expedition = db.get(Expedition, expedition_id)
    if not expedition:
        raise HTTPException(status_code=404, detail="Expedition not found")

    if expedition.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your expedition")

    bookings = (
        db.query(Booking)
        .filter(Booking.expedition_id == expedition_id)
        .all()
    )

    return [
        BookingOut(
            id=b.id,
            expedition_id=b.expedition_id,
            visitor_id=b.visitor_id,
            visitor_username=b.visitor.username,
            status=b.status,
        )
        for b in bookings
    ]


@router.patch("/status/{booking_id}", response_model=BookingOut)
def update_booking_status(
    booking_id: int,
    payload: BookingStatusUpdate,
    token: str = Query(...),
    db: Session = Depends(get_session),
):
    """
    Used by Adventurer to:
      - approve (set status="confirmed")
      - reject (status="cancelled")
      - mark paid/unpaid (status="paid" or "confirmed")
    """
    user = get_current_user(token, db)

    booking = db.get(Booking, booking_id)
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    expedition = db.get(Expedition, booking.expedition_id)
    if not expedition:
        raise HTTPException(status_code=404, detail="Expedition not found")

    if expedition.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your expedition")

    if payload.status not in ("confirmed", "cancelled", "paid"):
        raise HTTPException(status_code=400, detail="Invalid status value")

    booking.status = payload.status
    db.commit()
    db.refresh(booking)

    return BookingOut(
        id=booking.id,
        expedition_id=booking.expedition_id,
        visitor_id=booking.visitor_id,
        visitor_username=booking.visitor.username,
        status=booking.status,
    )