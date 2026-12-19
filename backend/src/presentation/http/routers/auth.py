from datetime import datetime, timedelta
import logging
import os
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import OAuth2PasswordRequestForm
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from src.infrastructure.db.init_db import get_db
from src.core.value_objects.password_hash import PasswordHash
from src.infrastructure.db.models.user import User
from ..schemas.auth import UserLogin as LoginRequest, UserCreate as RegisterRequest
from ..schemas.auth import UserToken, UserResponse, ProfileUpdate, ChangePasswordRequest
from ..dependencies.auth import get_current_user, SECRET_KEY, ALGORITHM
from src.use_cases.auth.login_user import (
    LoginUser,
    BruteForceException,
    AccountPermanentlyLockedException,
)

router = APIRouter(prefix="/auth", tags=["auth"])
ACCESS_TOKEN_EXPIRE_MINUTES = 30
REFRESH_TOKEN_EXPIRE_DAYS = 7


def _get_client_ip(request: Request) -> str:
    """Извлекает IP адрес клиента из запроса."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "127.0.0.1"


def _create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Создаёт JWT токен."""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=15)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


@router.post("/register")
def register(user: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.username == user.username).first():
        raise HTTPException(status_code=400, detail="Пользователь с таким именем уже зарегистрирован")
    if db.query(User).filter(User.email == user.email).first():
        raise HTTPException(status_code=400, detail="Пользователь с такой электронной почтой уже зарегистрирован")
    password_hash = PasswordHash.from_plain_password(user.password)
    new_user = User(
        username=user.username,
        email=user.email,
        full_name=user.full_name,
        phone=user.phone,
        password_hash=str(password_hash),
        role="user",
        is_active=False,
        email_verified=False,
        last_password_change=datetime.now(),
        created_at=datetime.now(),
        updated_at=datetime.now(),
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = _create_access_token(
        data={"sub": new_user.username, "role": new_user.role},
        expires_delta=access_token_expires,
    )
    
    # Генерируем refresh token
    refresh_expires = timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    refresh_token = _create_access_token(
        data={"sub": new_user.username, "type": "refresh"},
        expires_delta=refresh_expires,
    )
    
    return UserToken(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
    )


@router.post("/login", response_model=UserToken)
def login(
    credentials: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    logger = logging.getLogger(__name__)
    ip_address = _get_client_ip(request)
    logger.info(f"[Auth] Login attempt for username: {credentials.username} from IP: {ip_address}")

    try:
        user = LoginUser()(
            username=credentials.username,
            password=credentials.password,
            db=db,
            ip_address=ip_address,
        )
    except BruteForceException as e:
        logger.warning(
            f"[Auth] BruteForce lockout for user: {credentials.username}, "
            f"IP: {ip_address}, remaining: {e.remaining_seconds}s"
        )
        raise HTTPException(
            status_code=429,
            detail=str(e),
            headers={"Retry-After": str(e.remaining_seconds)},
        )
    except AccountPermanentlyLockedException as e:
        logger.warning(
            f"[Auth] Account permanently locked for user: {credentials.username}, IP: {ip_address}"
        )
        raise HTTPException(status_code=403, detail=str(e))
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Authentication error: {str(e)}")

    # Проверяем истечение пароля (2 месяца = 60 дней)
    PASSWORD_EXPIRE_DAYS = 60
    password_expired = False
    if user.last_password_change:
        days_since_change = (datetime.now() - user.last_password_change).days
        if days_since_change >= PASSWORD_EXPIRE_DAYS:
            password_expired = True
    
    # Проверяем подтверждение email
    email_verified = bool(user.email_verified)
    
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = _create_access_token(
        data={"sub": user.username, "role": user.role},
        expires_delta=access_token_expires,
    )
    
    # Генерируем refresh token
    refresh_expires = timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    refresh_token = _create_access_token(
        data={"sub": user.username, "type": "refresh"},
        expires_delta=refresh_expires,
    )
    
    logger.info(f"[Auth] Login successful for user: {user.username}, password_expired: {password_expired}")
    
    # Логирование в аудит
    try:
        from src.core.services.audit_service import AuditService
        audit_service = AuditService(db)
        audit_service.log_login(user.id, ip_address)
    except Exception:
        pass  # Аудит не должен ломать вход
    
    return UserToken(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        password_expired=password_expired,
        email_verified=email_verified,
    )


@router.post("/refresh", response_model=UserToken)
async def refresh_token(
    request: Request,
    db: Session = Depends(get_db),
):
    """Обновляет access token с помощью refresh token из body."""
    form_data = OAuth2PasswordRequestForm(username="", password="")
    # Получаем refresh token из body
    try:
        body = await request.json()
        refresh_token_value = body.get("refresh_token")
        if not refresh_token_value:
            raise HTTPException(status_code=401, detail="Refresh token is required")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid request body")

    try:
        payload = jwt.decode(refresh_token_value, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        token_type: str = payload.get("type")
        if username is None or token_type != "refresh":
            raise HTTPException(status_code=401, detail="Invalid refresh token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")

    user = db.query(User).filter(User.username == username).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found or inactive")

    # Генерируем новый access token
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    new_access_token = _create_access_token(
        data={"sub": user.username, "role": user.role},
        expires_delta=access_token_expires,
    )

    # Генерируем новый refresh token
    refresh_expires = timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    new_refresh_token = _create_access_token(
        data={"sub": user.username, "type": "refresh"},
        expires_delta=refresh_expires,
    )

    return UserToken(access_token=new_access_token, token_type="bearer")


@router.post("/change-password", response_model=UserResponse)
def change_password(
    change_request: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Меняет пароль текущего пользователя."""
    user = db.query(User).filter(User.id == current_user.id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Проверяем старый пароль
    if not PasswordHash.verify(change_request.old_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Incorrect old password")

    # Устанавливаем новый пароль
    new_hash = PasswordHash.from_plain_password(change_request.new_password)
    user.password_hash = str(new_hash)
    user.last_password_change = datetime.now()
    user.updated_at = datetime.now()
    db.commit()
    db.refresh(user)

    return UserResponse(
        id=user.id,
        username=user.username,
        email=user.email,
        full_name=user.full_name,
        phone=user.phone,
        role=user.role,
        is_active=user.is_active,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    import logging
    logger = logging.getLogger(__name__)
    logger.info(f"[Auth] get_me called for user: {current_user.username}")
    
    # Проверяем истечение пароля (2 месяца = 60 дней)
    PASSWORD_EXPIRE_DAYS = 60
    password_expired = False
    if current_user.last_password_change:
        days_since_change = (datetime.now() - current_user.last_password_change).days
        if days_since_change >= PASSWORD_EXPIRE_DAYS:
            password_expired = True
    
    # Prepare linked_employee data
    linked_employee_data = None
    if current_user.linked_employee:
        emp = current_user.linked_employee
        linked_employee_data = {
            "id": emp.id,
            "first_name": emp.first_name,
            "last_name": emp.last_name,
            "middle_name": emp.middle_name or "",
            "full_name": f"{emp.last_name} {emp.first_name} {emp.middle_name}".strip() if emp.middle_name else f"{emp.last_name} {emp.first_name}",
            "position": emp.position or "",
            "department_name": emp.department.name if emp.department else "",
        }
    
    return UserResponse(
        id=current_user.id,
        username=current_user.username,
        email=current_user.email,
        full_name=current_user.full_name,
        phone=current_user.phone,
        role=current_user.role,
        is_active=current_user.is_active,
        linked_employee_id=current_user.linked_employee_id,
        linked_employee=linked_employee_data,
        created_at=current_user.created_at,
        updated_at=current_user.updated_at,
        password_expired=password_expired,
        email_verified=bool(current_user.email_verified),
    )


@router.put("/profile", response_model=UserResponse)
def update_profile(
    profile: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Обновляет профиль текущего пользователя."""
    import logging
    logger = logging.getLogger(__name__)
    
    # Загружаем пользователя заново в текущей сессии
    user = db.query(User).filter(User.id == current_user.id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Пользователь не найден")
    
    # Проверяем, не занят ли новый username
    if profile.username and profile.username != user.username:
        existing = db.query(User).filter(User.username == profile.username).first()
        if existing:
            raise HTTPException(status_code=400, detail="Username already taken")
        user.username = profile.username
        logger.info(f"[Auth] Username changed for user {user.id}")
    
    # Проверяем, не занят ли новый email
    if profile.email and profile.email != user.email:
        existing = db.query(User).filter(User.email == profile.email).first()
        if existing:
            raise HTTPException(status_code=400, detail="Email already taken")
        user.email = profile.email
        logger.info(f"[Auth] Email changed for user {user.id}")
    
    if profile.full_name is not None:
        user.full_name = profile.full_name
    if profile.phone is not None:
        user.phone = profile.phone
    
    user.updated_at = datetime.now()
    db.commit()
    db.refresh(user)
    
    return UserResponse(
        id=user.id,
        username=user.username,
        email=user.email,
        full_name=user.full_name,
        phone=user.phone,
        role=user.role,
        is_active=user.is_active,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )
