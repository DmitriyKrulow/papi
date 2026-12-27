import os
from dotenv import load_dotenv

# Загружаем .env как можно раньше
_env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))), '.env')
if os.path.exists(_env_path):
    load_dotenv(_env_path)

from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from sqlalchemy.orm import Session

from src.infrastructure.db.models.user import User
from src.infrastructure.db.session import SessionLocal

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

SECRET_KEY = os.getenv("SECRET_KEY")

if not SECRET_KEY:
    raise RuntimeError(
        "SECRET_KEY environment variable is not set. "
        "Please add SECRET_KEY to your .env file."
    )
ALGORITHM = "HS256"


def get_db() -> Session:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(db: Session = Depends(get_db), token: str = Depends(oauth2_scheme)) -> User:
    credentials_exception = HTTPException(
        status_code=401,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not token or token == "NO TOKEN":
        raise credentials_exception
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError as e:
        raise credentials_exception
    user = db.query(User).filter(User.username == username).first()
    if user is None:
        raise credentials_exception
    return user


def get_current_admin(db: Session = Depends(get_db), token: str = Depends(oauth2_scheme)) -> User:
    user = get_current_user(db, token)
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


def get_current_admin_or_responsible(
    db: Session = Depends(get_db), token: str = Depends(oauth2_scheme)
) -> User:
    """
    Доступ для администратора или ответственного.
    Используется для справочников, которые нужны странице активов обеим ролям.
    """
    user = get_current_user(db, token)
    if user.role not in ("admin", "responsible"):
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


def get_current_user_email_verified(db: Session = Depends(get_db), token: str = Depends(oauth2_scheme)) -> User:
    """
    Зависимость для проверки авторизованного пользователя с подтверждённым email.
    Если email не подтверждён — возвращает 403 с сообщением о необходимости подтвердить email.
    """
    user = get_current_user(db, token)
    if not user.email_verified:
        raise HTTPException(
            status_code=403,
            detail="Email не подтверждён. Подтвердите email для доступа к разделам.",
        )
    return user
