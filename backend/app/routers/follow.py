# backend/app/routers/follow.py

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.core.security import get_token_subject
from app.models.user import User
from app.models.follow import Follow

router = APIRouter(prefix="/follow", tags=["follow"])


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


class FollowStateOut(BaseModel):
    target_user_id: int
    is_following: bool
    followers: int
    following: int


@router.get("/state", response_model=FollowStateOut)
def follow_state(
    target_user_id: int,
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    if current_user.id == target_user_id:
        # You cannot follow yourself, but return stats
        followers_count = db.query(Follow).filter(Follow.following_id == target_user_id).count()
        following_count = db.query(Follow).filter(Follow.follower_id == target_user_id).count()
        return FollowStateOut(
            target_user_id=target_user_id,
            is_following=False,
            followers=followers_count,
            following=following_count,
        )

    is_following = (
        db.query(Follow)
        .filter(
            Follow.follower_id == current_user.id,
            Follow.following_id == target_user_id,
        )
        .first()
        is not None
    )

    followers_count = db.query(Follow).filter(Follow.following_id == target_user_id).count()
    following_count = db.query(Follow).filter(Follow.follower_id == target_user_id).count()

    return FollowStateOut(
        target_user_id=target_user_id,
        is_following=is_following,
        followers=followers_count,
        following=following_count,
    )


@router.post("", response_model=FollowStateOut, status_code=201)
def follow_user(
    target_user_id: int,
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    if current_user.id == target_user_id:
        raise HTTPException(status_code=400, detail="You cannot follow yourself")

    target = db.get(User, target_user_id)
    if not target:
        raise HTTPException(status_code=404, detail="Target user not found")

    existing = (
        db.query(Follow)
        .filter(
            Follow.follower_id == current_user.id,
            Follow.following_id == target_user_id,
        )
        .first()
    )

    if not existing:
        db.add(Follow(follower_id=current_user.id, following_id=target_user_id))
        db.commit()

    followers_count = db.query(Follow).filter(Follow.following_id == target_user_id).count()
    following_count = db.query(Follow).filter(Follow.follower_id == target_user_id).count()

    return FollowStateOut(
        target_user_id=target_user_id,
        is_following=True,
        followers=followers_count,
        following=following_count,
    )


@router.delete("", response_model=FollowStateOut)
def unfollow_user(
    target_user_id: int,
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    if current_user.id == target_user_id:
        raise HTTPException(status_code=400, detail="You cannot unfollow yourself")

    existing = (
        db.query(Follow)
        .filter(
            Follow.follower_id == current_user.id,
            Follow.following_id == target_user_id,
        )
        .first()
    )

    if existing:
        db.delete(existing)
        db.commit()

    followers_count = db.query(Follow).filter(Follow.following_id == target_user_id).count()
    following_count = db.query(Follow).filter(Follow.follower_id == target_user_id).count()

    return FollowStateOut(
        target_user_id=target_user_id,
        is_following=False,
        followers=followers_count,
        following=following_count,
    )
