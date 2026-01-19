# backend/app/routers/gear.py

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.models.user import User
from app.models.gear import GearItem
from app.core.security import get_token_subject

router = APIRouter(prefix="/gear", tags=["gear"])


class GearCreate(BaseModel):
    name: str
    notes: str | None = None


class GearOut(BaseModel):
    id: int
    name: str
    notes: str | None = None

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
            status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found"
        )
    return user


@router.get("/me", response_model=list[GearOut])
def list_my_gear(
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    items = (
        db.query(GearItem)
        .filter(GearItem.user_id == current_user.id)
        .order_by(GearItem.created_at.desc())
        .all()
    )
    return items


@router.post("/me", response_model=GearOut, status_code=201)
def add_gear_item(
    payload: GearCreate,
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    item = GearItem(
        user_id=current_user.id,
        name=payload.name.strip(),
        notes=(payload.notes or "").strip() or None,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item
