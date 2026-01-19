from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.models.expeditions import Expedition   # NOTE: plural file
from app.models.user import User
from app.core.security import get_token_subject

router = APIRouter(prefix="/expeditions", tags=["expeditions"])


class ExpeditionIn(BaseModel):
    title: str
    starts_at: Optional[datetime] = None
    location: Optional[str] = None
    notes: Optional[str] = None
    seat_limit: Optional[int] = None


class ExpeditionOut(BaseModel):
    id: int
    title: str
    starts_at: Optional[datetime]
    location: Optional[str]
    notes: Optional[str]
    seat_limit: Optional[int] = None

    class Config:
        from_attributes = True


def _get_current_user(
    token: str = Query(..., description="JWT token (?token=...)"),
    db: Session = Depends(get_session),
) -> User:
    user_id = get_token_subject(token)
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    return user


@router.get("/me", response_model=List[ExpeditionOut])
def list_my_expeditions(
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    """
    Adventurer: list only my expeditions.
    """
    q = (
        db.query(Expedition)
        .filter(Expedition.user_id == current_user.id)
        .order_by(Expedition.starts_at.is_(None), Expedition.starts_at.asc())
    )
    return q.all()


@router.post("/me", response_model=ExpeditionOut, status_code=status.HTTP_201_CREATED)
def create_expedition(
    payload: ExpeditionIn,
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    """
    Adventurer: create a new expedition (trip).
    """
    if not payload.title or not payload.title.strip():
        raise HTTPException(status_code=400, detail="Title is required")

    expedition = Expedition(
        user_id=current_user.id,
        title=payload.title.strip(),
        starts_at=payload.starts_at,
        location=(payload.location or "").strip() or None,
        notes=(payload.notes or "").strip() or None,
        seat_limit=payload.seat_limit,
    )
    db.add(expedition)
    db.commit()
    db.refresh(expedition)
    return expedition


@router.get("", response_model=List[ExpeditionOut])
def list_all_expeditions(
    db: Session = Depends(get_session),
):
    """
    Public/visitor feed: list all expeditions.
    Later you can add filters (date range, location, guide, etc.).
    """
    q = (
        db.query(Expedition)
        .order_by(Expedition.starts_at.is_(None), Expedition.starts_at.asc())
    )
    return q.all()