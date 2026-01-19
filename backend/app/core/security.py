# backend/app/core/security.py

from datetime import datetime, timedelta
from typing import Optional, Dict, Any
import os

from fastapi import HTTPException
from jose import jwt, JWTError
from passlib.context import CryptContext

# One source of truth for JWT
SECRET_KEY = os.getenv("SECRET_KEY", "CHANGE_ME_SUPER_SECRET_KEY")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days

# IMPORTANT:
# - New hashes will be Argon2
# - Old hashes that were bcrypt will still be verified
pwd_context = CryptContext(
    schemes=["argon2", "bcrypt"],
    default="argon2",
    deprecated="auto",
)


def hash_password(password: str) -> str:
    """
    Hash a plain password (argon2 by default).
    """
    try:
        return pwd_context.hash(password)
    except Exception as e:
        # Don't leak details to the client
        raise HTTPException(
            status_code=500,
            detail="Password hashing failed. Please contact support.",
        ) from e


def verify_password(plain: str, hashed: str) -> bool:
    """
    Verify a plain password against a stored hash.
    Supports both argon2 and older bcrypt hashes.
    """
    return pwd_context.verify(plain, hashed)


def create_access_token(
    data: Dict[str, Any],
    expires_delta: Optional[timedelta] = None,
) -> str:
    """
    Create a JWT access token.
    """
    to_encode = data.copy()
    if expires_delta is None:
        expires_delta = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)

    expire = datetime.utcnow() + expires_delta
    to_encode.update({"exp": expire})

    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> Dict[str, Any]:
    """
    Decode a JWT token and return its payload.
    """
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])


def get_token_subject(token: str) -> int:
    """
    Convenience helper to read the "sub" (user id) from a token.
    Raises HTTP 401 if invalid.
    """
    try:
        payload = decode_token(token)
        sub = payload.get("sub")
        if sub is None:
            raise HTTPException(status_code=401, detail="Invalid token payload")
        return int(sub)
    except (ValueError, TypeError, JWTError):
        raise HTTPException(
            status_code=401,
            detail="Could not validate credentials",
        )
