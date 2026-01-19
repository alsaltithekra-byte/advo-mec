from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel, field_validator
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.models.user import User
from app.models.posts import Post
from app.models.follow import Follow
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    get_token_subject,
)

router = APIRouter()


# ---------- Schemas ----------

class RegisterRequest(BaseModel):
    username: str
    email: str
    password: str
    role: str = "visitor"  # "visitor" or "adventurer"

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        v = v.strip()
        if "@" not in v or "." not in v:
            raise ValueError("Invalid email format")
        return v

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 6:
            raise ValueError("Password must be at least 6 characters")
        return v


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserMe(BaseModel):
    id: int
    username: str
    email: str
    role: str
    bio: Optional[str] = ""

    adventures: int = 0
    followers: int = 0
    following: int = 0

    class Config:
        from_attributes = True


class UpdateMe(BaseModel):
    bio: Optional[str] = None


# ---------- Helpers ----------

def _get_user_by_id(user_id: int, db: Session) -> User:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    return user


def _build_user_me(user: User, db: Session) -> UserMe:
    adventures_count = db.query(Post).filter(Post.user_id == user.id).count()
    followers_count = db.query(Follow).filter(Follow.following_id == user.id).count()
    following_count = db.query(Follow).filter(Follow.follower_id == user.id).count()

    return UserMe(
        id=user.id,
        username=user.username,
        email=user.email,
        role=user.role,
        bio=user.bio or "",
        adventures=adventures_count,
        followers=followers_count,
        following=following_count,
    )


# ---------- Routes ----------

@router.post("/register", response_model=UserMe)
def register(payload: RegisterRequest, db: Session = Depends(get_session)):
    existing = (
        db.query(User)
        .filter((User.email == payload.email) | (User.username == payload.username))
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=400,
            detail="User with this email or username already exists",
        )

    user = User(
        username=payload.username,
        email=payload.email,
        hashed_password=hash_password(payload.password),
        role=payload.role,
        bio="",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return _build_user_me(user, db)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_session)):
    user = db.query(User).filter(User.email == payload.email).first()

    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Incorrect email or password")

    token = create_access_token({"sub": str(user.id)})

    return TokenResponse(access_token=token)


@router.get("/me", response_model=UserMe)
def me(
    token: str = Query(..., description="JWT token (?token=...)"),
    db: Session = Depends(get_session),
):
    user_id = get_token_subject(token)
    user = _get_user_by_id(user_id, db)
    return _build_user_me(user, db)


@router.patch("/me", response_model=UserMe)
def update_me(
    update: UpdateMe,
    token: str = Query(..., description="JWT token (?token=...)"),
    db: Session = Depends(get_session),
):
    user_id = get_token_subject(token)
    user = _get_user_by_id(user_id, db)

    if update.bio is not None:
        user.bio = update.bio

    db.commit()
    db.refresh(user)

    return _build_user_me(user, db)
