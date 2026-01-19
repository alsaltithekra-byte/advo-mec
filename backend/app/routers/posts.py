# backend/app/routers/posts.py

import os
import time
from typing import List, Optional

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status,
    Query,
    UploadFile,
    File,
    Form,
)
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.models.posts import Post          # <- PLURAL
from app.models.user import User
from app.core.security import get_token_subject

router = APIRouter(prefix="/posts", tags=["posts"])


# ---------- Schemas ----------

class PostOut(BaseModel):
    id: int
    title: str
    description: Optional[str]
    image_url: Optional[str]
    user_id: int

    class Config:
        # pydantic v2: from_attributes replaces orm_mode
        from_attributes = True


# ---------- Helpers ----------

def _get_current_user(
    token: str = Query(..., description="JWT token (?token=...)"),
    db: Session = Depends(get_session),
) -> User:
    """
    Read the user from a ?token=... query parameter.
    """
    user_id = get_token_subject(token)
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    return user


def _save_image_file(image: UploadFile, user_id: int) -> str:
    """
    Save uploaded image to media/posts and return the relative URL
    (e.g. /media/posts/user1_1700000000.jpg).
    """
    if not image:
        return ""

    if not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image uploads are allowed")

    # Safe extension
    _, ext = os.path.splitext(image.filename or "")
    if not ext:
        ext = ".jpg"

    filename = f"user{user_id}_{int(time.time())}{ext}"
    folder = os.path.join("media", "posts")
    os.makedirs(folder, exist_ok=True)

    file_path = os.path.join(folder, filename)
    with open(file_path, "wb") as f:
        f.write(image.file.read())

    # What the frontend will use in <img src="...">
    return f"/media/posts/{filename}"


# ---------- Routes ----------

@router.post("/", response_model=PostOut)
async def create_post(
    title: str = Form(...),
    description: Optional[str] = Form(None),
    image: UploadFile | None = File(None),
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    """
    Create a new post for the logged-in user.

    Frontend should send multipart/form-data:
      - title
      - description (optional)
      - image (optional file)
    and put token in the query string: /posts?token=JWT
    """
    image_url = _save_image_file(image, current_user.id) if image else None

    post = Post(
        title=title,
        description=description,
        image_url=image_url,
        user_id=current_user.id,
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    return post


@router.get("/", response_model=List[PostOut])
def list_posts(
    user_id: Optional[int] = None,
    skip: int = 0,
    limit: int = 20,
    db: Session = Depends(get_session),
):
    """
    Public feed.
    - If user_id is provided, return posts for that user.
    - Otherwise return latest posts.
    This also makes existing calls like /posts?user_id=5 work.
    """
    q = db.query(Post)
    if user_id:
        q = q.filter(Post.user_id == user_id)

    q = q.order_by(Post.created_at.desc()).offset(skip).limit(limit)
    return q.all()


@router.get("/me", response_model=List[PostOut])
def list_my_posts(
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    """
    Posts created by the logged-in user – used for the profile gallery.
    """
    q = (
        db.query(Post)
        .filter(Post.user_id == current_user.id)
        .order_by(Post.created_at.desc())
    )
    return q.all()


@router.delete("/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_post(
    post_id: int,
    current_user: User = Depends(_get_current_user),
    db: Session = Depends(get_session),
):
    """
    Delete one of the user's own posts.
    """
    post = db.get(Post, post_id)
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    if post.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not allowed to delete this post")

    db.delete(post)
    db.commit()
    return
