from pydantic import BaseModel, EmailStr

class UserMe(BaseModel):
    id: int
    username: str
    email: EmailStr
    role: str
    followers: int
    following: int
    adventures: int

    class Config:
        orm_mode = True