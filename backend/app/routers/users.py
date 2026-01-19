from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import or_, func

from app.db.session import get_session
from app.models.user import User
from app.models.posts import Post
from app.models.follow import Follow
from app.core.security import get_token_subject

router = APIRouter(prefix="/users", tags=["users"])


# =========================================================
# Schemas
# =========================================================

class UserStats(BaseModel):
    id: int
    username: str
    adventures: int
    followers: int
    following: int
    is_following: bool = False

    class Config:
        from_attributes = True


class PublicUser(BaseModel):
    id: int
    username: str
    bio: str | None = None
    location: str | None = None
    role: str

    class Config:
        from_attributes = True


# =========================================================
# Helpers
# =========================================================

def _get_user(user_id: int, db: Session) -> User:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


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


def _build_stats(
    target: User,
    db: Session,
    current_user_id: int | None = None,
) -> UserStats:
    """
    Build full stats object for a user:
    - adventures = number of posts
    - followers = count of followers
    - following = count of following
    - is_following = whether current user follows target
    """
    adventures_count = db.query(Post).filter(Post.user_id == target.id).count()
    followers_count = (
        db.query(Follow).filter(Follow.following_id == target.id).count()
    )
    following_count = (
        db.query(Follow).filter(Follow.follower_id == target.id).count()
    )

    is_following = False
    if current_user_id is not None and current_user_id != target.id:
        is_following = (
            db.query(Follow)
            .filter(
                Follow.follower_id == current_user_id,
                Follow.following_id == target.id,
            )
            .first()
            is not None
        )

    return UserStats(
        id=target.id,
        username=target.username,
        adventures=adventures_count,
        followers=followers_count,
        following=following_count,
        is_following=is_following,
    )


# =========================================================
# Routes – Lookup by username (PUBLIC)
# =========================================================

@router.get("/by-username/{username}", response_model=PublicUser)
def get_user_by_username(
    username: str,
    db: Session = Depends(get_session),
):
    """
    Public: get basic info for a user by their username.
    Used by the visitor profile page (/a/[username]).
    Case-insensitive match.
    """
    user = (
        db.query(User)
        .filter(func.lower(User.username) == username.lower())
        .first()
    )
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.get("/by-username/{username}/stats", response_model=UserStats)
def get_user_stats_by_username(
    username: str,
    token: str | None = Query(None, description="Optional JWT token (?token=...)"),
    db: Session = Depends(get_session),
):
    """
    Public: get stats for a user by username.
    If token is provided, will also compute is_following.
    Case-insensitive match.
    """
    target = (
        db.query(User)
        .filter(func.lower(User.username) == username.lower())
        .first()
    )
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    current_user_id: int | None = None
    if token:
        try:
            current_user_id = get_token_subject(token)
        except Exception:
            current_user_id = None

    return _build_stats(target, db, current_user_id)


# =========================================================
# Routes – Stats
# =========================================================

@router.get("/{user_id}/stats", response_model=UserStats)
def get_user_stats(
    user_id: int,
    token: str | None = Query(None, description="Optional JWT token (?token=...)"),
    db: Session = Depends(get_session),
):
    """
    Get stats for any user.
    If token provided, will also calculate is_following.
    """
    target = _get_user(user_id, db)

    current_user_id: int | None = None
    if token:
        try:
            current_user_id = get_token_subject(token)
        except Exception:
            current_user_id = None

    return _build_stats(target, db, current_user_id)


# =========================================================
# Routes – List Adventurers (Guides)
# =========================================================

@router.get("/guides", response_model=list[UserStats])
def list_guides(
    search: str | None = Query(
        None,
        description="Optional search term (username, specialty, location)",
        alias="search",
    ),
    token: str | None = Query(
        None,
        description="Optional token to compute is_following",
    ),
    db: Session = Depends(get_session),
):
    """
    List all adventurers (guides).
    If ?search= is provided, filter by username/specialty/location.

    Matches the frontend:
      - without search: /users/guides?token=...
      - with search:    /users/guides?search=thek&token=...
    """
    current_user_id: int | None = None
    if token:
        try:
            current_user_id = get_token_subject(token)
        except Exception:
            current_user_id = None

    query = db.query(User).filter(User.role == "adventurer")

    if search and search.strip():
        q = search.strip()
        query = query.filter(
            or_(
                User.username.ilike(f"%{q}%"),
                User.specialty.ilike(f"%{q}%"),
                User.location.ilike(f"%{q}%"),
            )
        )

    guides = query.order_by(User.created_at.desc()).all()
    return [_build_stats(u, db, current_user_id) for u in guides]


# =========================================================
# Routes – Search Adventurers (legacy/alternative)
# =========================================================

@router.get("/adventurers/search", response_model=list[UserStats])
def search_adventurers(
    q: str = Query("", description="Search by username, specialty or location"),
    token: str | None = Query(None, description="Optional token for follow status"),
    db: Session = Depends(get_session),
):
    """
    Search adventurers by:
    - username
    - specialty (e.g. hiking, climbing)
    - location (e.g. Muscat, Salalah)
    """
    current_user_id: int | None = None
    if token:
        try:
            current_user_id = get_token_subject(token)
        except Exception:
            current_user_id = None

    query = db.query(User).filter(User.role == "adventurer")

    if q and q.strip():
        query = query.filter(
            or_(
                User.username.ilike(f"%{q}%"),
                User.specialty.ilike(f"%{q}%"),
                User.location.ilike(f"%{q}%"),
            )
        )

    adventurers = query.order_by(User.created_at.desc()).all()
    return [_build_stats(u, db, current_user_id) for u in adventurers]


# =========================================================
# Routes – Follow / Unfollow
# =========================================================

@router.post("/{user_id}/follow", response_model=UserStats)
def follow_user(
    user_id: int,
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    """
    Follow an adventurer.
    """
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot follow yourself")

    target = _get_user(user_id, db)

    existing = (
        db.query(Follow)
        .filter(
            Follow.follower_id == current_user.id,
            Follow.following_id == target.id,
        )
        .first()
    )

    if not existing:
        link = Follow(
            follower_id=current_user.id,
            following_id=target.id,
        )
        db.add(link)
        db.commit()

    return _build_stats(target, db, current_user.id)


@router.delete("/{user_id}/follow", response_model=UserStats)
def unfollow_user(
    user_id: int,
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    """
    Unfollow an adventurer.
    """
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot unfollow yourself")

    target = _get_user(user_id, db)

    db.query(Follow).filter(
        Follow.follower_id == current_user.id,
        Follow.following_id == target.id,
    ).delete()

    db.commit()

    return _build_stats(target, db, current_user.id)