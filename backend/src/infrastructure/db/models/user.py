# src/infrastructure/db/models/user.py
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import declarative_base, relationship

# Импортируем Base из __init__.py
from . import Base


class User(Base):
    """Модель пользователя"""
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    username = Column(String(50), nullable=False, unique=True, index=True)
    email = Column(String(255), nullable=False, unique=True, index=True)
    full_name = Column(String(100), nullable=True)
    phone = Column(String(50), nullable=True)

    password_hash = Column(String(255), nullable=True)
    last_password_change = Column(DateTime, nullable=True, comment="Дата последней смены пароля (для принудительной смены раз в 2 месяца)")

    # ID пользователя для MAX chat
    max_user_id = Column(String(100), nullable=True, comment="Идентификатор пользователя в MAX chat")

    role = Column(String(50), nullable=False, default="user")
    is_active = Column(Boolean, nullable=False, default=True)
    email_verified = Column(Boolean, nullable=False, default=False, comment="Подтверждён ли email пользователя")
    allowed_ips = Column(Text, nullable=True, comment="JSON-список разрешённых IP для администраторов (whitelist)")
    
    # Связь пользователя с сотрудником (один-к-одному)
    linked_employee_id = Column(
        Integer, ForeignKey("employees.id"), nullable=True,
        comment="ID сотрудника, привязанного к пользователю"
    )

    created_at = Column(DateTime, nullable=False, default=datetime.now)
    updated_at = Column(
        DateTime, nullable=False, default=datetime.now, onupdate=datetime.now
    )

    __table_args__ = (
        Index("idx_users_email", "email"),
        Index("idx_users_username", "username"),
        Index("idx_users_created_at", "created_at"),
        Index("idx_users_linked_employee_id", "linked_employee_id"),
    )

    created_repairs = relationship("RepairRequest", foreign_keys="RepairRequest.created_by", back_populates="creator")
    assigned_repairs = relationship("RepairRequest", foreign_keys="RepairRequest.assigned_to", back_populates="assignee")
    inventory_checks = relationship("InventoryCheck", foreign_keys="[InventoryCheck.responsible_id]", back_populates="responsible")
    created_inventory_checks = relationship("InventoryCheck", foreign_keys="[InventoryCheck.created_by]", back_populates="creator")
    employees = relationship(
        "Employee",
        foreign_keys="[Employee.user_id]",
        primaryjoin="User.id == foreign(Employee.user_id)",
        uselist=True,
    )
    linked_employee = relationship(
        "Employee", foreign_keys=[linked_employee_id], backref="linked_user"
    )
    asset_photos = relationship("AssetPhoto", back_populates="uploaded_by_user")
    documents = relationship("Document", foreign_keys="Document.uploaded_by", back_populates="uploader")
    notifications = relationship("Notification", foreign_keys="Notification.user_id", back_populates="user", cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return f"<User(id={self.id}, username='{self.username}', email='{self.email}')>"