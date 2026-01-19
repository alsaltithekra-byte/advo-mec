# backend/app/routers/routes.py

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, field_validator
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.models.routes import Route
from app.models.user import User
from app.core.security import get_token_subject

router = APIRouter(prefix="/routes", tags=["routes"])


class RouteIn(BaseModel):
    name: str
    description: Optional[str] = None
    gpx_url: Optional[str] = None
    distance_km: Optional[float] = None
    difficulty: Optional[str] = None
    is_public: bool = True

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name cannot be empty")
        return v


class RouteOut(BaseModel):
    id: int
    name: str
    description: Optional[str]
    gpx_url: Optional[str]
    distance_km: Optional[float]
    difficulty: Optional[str]
    is_public: bool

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


@router.post("/", response_model=RouteOut, status_code=status.HTTP_201_CREATED)
def create_route(
    payload: RouteIn,
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    route = Route(
        user_id=current_user.id,
        name=payload.name,
        description=payload.description,
        gpx_url=payload.gpx_url,
        distance_km=payload.distance_km,
        difficulty=payload.difficulty,
        is_public=payload.is_public,
    )
    db.add(route)
    db.commit()
    db.refresh(route)
    return route


@router.get("/", response_model=List[RouteOut])
def list_routes(
    user_id: Optional[int] = None,
    db: Session = Depends(get_session),
):
    """
    Public routes feed.

    - If user_id is provided → routes of that user (public only).
    - Otherwise → all public routes.
    """
    q = db.query(Route).filter(Route.is_public.is_(True))
    if user_id is not None:
        q = q.filter(Route.user_id == user_id)
    q = q.order_by(Route.created_at.desc())
    return q.all()


@router.get("/me", response_model=List[RouteOut])
def list_my_routes(
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    q = (
        db.query(Route)
        .filter(Route.user_id == current_user.id)
        .order_by(Route.created_at.desc())
    )
    return q.all()


@router.delete("/{route_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_route(
    route_id: int,
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    route = db.get(Route, route_id)
    if not route:
        raise HTTPException(status_code=404, detail="Route not found")
    if route.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not allowed to delete this route")

    db.delete(route)
    db.commit()
    return
