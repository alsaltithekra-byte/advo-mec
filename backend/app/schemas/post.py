from pydantic import BaseModel, HttpUrl
from typing import Optional
from datetime import datetime

class PostCreate(BaseModel):
    image_url: HttpUrl
    description: Optional[str] = None

class PostOut(BaseModel):
    id: int
    image_url: str
    description: Optional[str]
    views: int
    created_at: datetime

    class Config:
        orm_mode = True