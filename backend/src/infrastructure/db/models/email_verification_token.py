# src/infrastructure/db/models/email_verification_token.py
from datetime import datetime

from sqlalchemy import Column, DateTime, Index, Integer, String, Text
from sqlalchemy.orm import declarative_base

from . import Base


class EmailVerificationToken(Base):
    """Токен для подтверждения email адреса пользователя"""
    __tablename__ = "email_verification_tokens"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, nullable=False, index=True, comment="ID пользователя")
    email = Column(String(255), nullable=False, comment="Email для подтверждения")
    token = Column(String(255), nullable=False, unique=True, index=True, comment="Уникальный токен подтверждения")
    expires_at = Column(DateTime, nullable=False, comment="Срок действия токена (1 час)")
    used = Column(Integer, nullable=False, default=0, comment="Использован ли токен (0=нет, 1=да)")
    created_at = Column(DateTime, nullable=False, default=datetime.now)

    __table_args__ = (
        # Индекс для быстрого поиска по user_id и статусу used
        Index("idx_email_verification_user", "user_id", "used"),
    )

    def __repr__(self) -> str:
        return f"<EmailVerificationToken(user_id={self.user_id}, email={self.email}, used={self.used})>"
