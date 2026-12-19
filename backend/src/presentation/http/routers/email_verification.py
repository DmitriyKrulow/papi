# backend/src/presentation/http/routers/email_verification.py
"""Подтверждение email адреса пользователя"""
import logging
import os
import secrets
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from src.infrastructure.db.init_db import get_db
from src.infrastructure.db.models.user import User
from src.infrastructure.db.models.email_verification_token import EmailVerificationToken
from src.presentation.http.dependencies.auth import get_current_user
from src.core.services.notification_service import NotificationService

router = APIRouter(prefix="/email-verification", tags=["email-verification"])
logger = logging.getLogger(__name__)


def _get_frontend_url() -> str:
    """Получает базовый URL фронтенда для генерации ссылки подтверждения."""
    from src.shared.utils import get_frontend_url
    return get_frontend_url()


def _generate_token() -> str:
    """Генерирует криптографически безопасный токен."""
    return secrets.token_urlsafe(32)


def _get_notification_service() -> NotificationService:
    """Создаёт экземпляр NotificationService из настроек."""
    return NotificationService(
        smtp_host=os.getenv("SMTP_HOST") or os.getenv("MAIL_SERVER", ""),
        smtp_port=int(os.getenv("SMTP_PORT") or os.getenv("MAIL_PORT", "587")),
        smtp_user=os.getenv("SMTP_USER") or os.getenv("MAIL_USERNAME", ""),
        smtp_password=os.getenv("SMTP_PASSWORD") or os.getenv("MAIL_PASSWORD", ""),
        sender_email=os.getenv("SENDER_EMAIL") or os.getenv("MAIL_DEFAULT_SENDER", ""),
        system_name=os.getenv("SYSTEM_NAME") or "PAPI Система",
        max_api_url=os.getenv("MAX_API_URL", ""),
        max_api_token=os.getenv("MAX_API_TOKEN", ""),
        mail_use_tls=bool(os.getenv("MAIL_USE_TLS", "1") == "1"),
        mail_use_ssl=bool(os.getenv("MAIL_USE_SSL", "0") == "1"),
    )


@router.post("/send")
def send_verification_email(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Отправляет письмо с подтверждением email на указанный адрес.
    Если email уже подтверждён — возвращает 200 без отправки.
    """
    # Если email уже подтверждён — ничего не делаем
    if current_user.email_verified:
        return {
            "message": "Email уже подтверждён",
            "email_verified": True,
        }

    # Удаляем старые неиспользованные токены
    db.query(EmailVerificationToken).filter(
        EmailVerificationToken.user_id == current_user.id,
        EmailVerificationToken.used == 0,
    ).delete()
    db.commit()

    # Генерируем новый токен
    token_str = _generate_token()
    expires_at = datetime.now() + timedelta(hours=1)

    # Сохраняем токен
    verification_token = EmailVerificationToken(
        user_id=current_user.id,
        email=current_user.email,
        token=token_str,
        expires_at=expires_at,
    )
    db.add(verification_token)
    db.commit()
    db.refresh(verification_token)

    # Генерируем ссылку подтверждения
    frontend_url = _get_frontend_url()
    verify_url = f"{frontend_url}/verify-email?token={token_str}"

    # Отправляем email
    try:
        service = _get_notification_service()
        subject = "Подтверждение email — PAPI Система"
        body = f"""Добрый день!

Для завершения регистрации подтвердите ваш email адрес, перейдя по ссылке:
{verify_url}

Ссылка действительна в течение 1 часа.

Если это weren вы, проигнорируйте это письмо.

С уважением,
PAPI Система"""

        service.send_email(
            to_email=current_user.email,
            subject=subject,
            body=body,
        )
        logger.info(f"Verification email sent to {current_user.email}")
    except Exception as e:
        logger.error(f"Failed to send verification email to {current_user.email}: {e}")
        # Не блокируем пользователя, если email не отправился
        # Токен всё равно создан и может быть использован

    return {
        "message": "Письмо с подтверждением отправлено",
        "email": current_user.email,
        "expires_in_minutes": 60,
    }


@router.post("/verify/{token}")
def verify_email(
    token: str,
    db: Session = Depends(get_db),
):
    """
    Подтверждает email по токену.
    Публичный endpoint — не требует авторизации.
    """
    # Ищем токен
    verification_token = db.query(EmailVerificationToken).filter(
        EmailVerificationToken.token == token,
        EmailVerificationToken.used == 0,
    ).first()

    if not verification_token:
        raise HTTPException(
            status_code=404,
            detail="Токен не найден или уже использован",
        )

    # Проверяем срок действия
    if datetime.now() > verification_token.expires_at:
        raise HTTPException(
            status_code=400,
            detail="Срок действия токена истёк",
        )

    # Находим пользователя
    user = db.query(User).filter(User.id == verification_token.user_id).first()
    if not user:
        raise HTTPException(
            status_code=404,
            detail="Пользователь не найден",
        )

    # Подтверждаем email
    user.email_verified = True
    verification_token.used = 1
    user.updated_at = datetime.now()
    db.commit()

    logger.info(f"Email verified for user {user.username} ({user.email})")

    return {
        "message": "Email успешно подтверждён",
        "email_verified": True,
    }


@router.get("/status")
def get_email_verification_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Возвращает статус подтверждения email текущего пользователя.
    """
    return {
        "email": current_user.email,
        "email_verified": current_user.email_verified,
    }
