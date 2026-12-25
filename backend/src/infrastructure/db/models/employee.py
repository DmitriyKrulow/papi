from datetime import date, datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from . import Base


class Employee(Base):
    """?????? ??????????"""
    __tablename__ = "employees"

    id = Column(Integer, primary_key=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=True, index=True)

    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
    middle_name = Column(String(100), nullable=True)

    phone = Column(String(50), nullable=True)
    email = Column(String(255), nullable=True)

    position = Column(String(255), nullable=True)
    position_code = Column(String(50), nullable=True)

    employee_number = Column(String(50), nullable=True, unique=True)
    hire_date = Column(Date, nullable=True)
    termination_date = Column(Date, nullable=True)

    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, nullable=False, default=datetime.now)
    updated_at = Column(
        DateTime, nullable=False, default=datetime.now, onupdate=datetime.now
    )

    __table_args__ = (
        Index("idx_employees_department_id", "department_id"),
        Index("idx_employees_user_id", "user_id"),
        Index("idx_employees_hire_date", "hire_date"),
        Index("idx_employees_created_at", "created_at"),
    )

    department = relationship("Department", back_populates="employees")
    room = relationship("Room", foreign_keys="[Employee.room_id]")
    user = relationship(
        "User",
        foreign_keys="[Employee.user_id]",
        primaryjoin="Employee.user_id == foreign(User.id)",
        uselist=False,
    )
    inventory_checks = relationship("InventoryCheck", foreign_keys="[InventoryCheck.employee_id]", back_populates="assigned_employee")
    room_inventory_prints = relationship("RoomInventoryPrint", back_populates="employee")

    def __repr__(self) -> str:
        return f"<Employee(id={self.id}, name='{self.last_name} {self.first_name}', position='{self.position}')>"


