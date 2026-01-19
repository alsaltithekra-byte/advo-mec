# backend/app/routers/schedule.py

from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, field_validator
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.models.schedule import ScheduleAdventure
from app.models.user import User
from app.core.security import get_token_subject

router = APIRouter(prefix="/schedule", tags=["schedule"])


class ScheduleIn(BaseModel):
    title: str
    notes: Optional[str] = None
    planned_for: datetime  # ISO string from frontend

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Title cannot be empty")
        return v


class ScheduleOut(BaseModel):
    id: int
    title: str
    notes: Optional[str]
    planned_for: datetime
    status: str

    class Config:
        from_attributes = True


def _get_current_user(
    token: str = Query(..., description="JWT token (?token=...)"),
    db: Session = Depends(get_session),
) -> User:
    user_id = get_token_subject(token)
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


@router.post("/", response_model=ScheduleOut, status_code=status.HTTP_201_CREATED)
def create_schedule(
    payload: ScheduleIn,
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    item = ScheduleAdventure(
        user_id=current_user.id,
        title=payload.title,
        notes=payload.notes,
        planned_for=payload.planned_for,
        status="planned",
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.get("/me", response_model=List[ScheduleOut])
def list_my_schedule(
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    q = (
        db.query(ScheduleAdventure)
        .filter(ScheduleAdventure.user_id == current_user.id)
        .order_by(ScheduleAdventure.planned_for.asc())
    )
    return q.all()


@router.get("/next", response_model=Optional[ScheduleOut])
def get_next_schedule(
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    item = (
        db.query(ScheduleAdventure)
        .filter(
            ScheduleAdventure.user_id == current_user.id,
            ScheduleAdventure.status == "planned",
        )
        .order_by(ScheduleAdventure.planned_for.asc())
        .first()
    )
    return item
