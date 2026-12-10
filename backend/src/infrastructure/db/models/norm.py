# src/infrastructure/db/models/norm.py
from datetime import datetime

from sqlalchemy import (
    Column,
    DateTime,
    Integer,
    String,
)

# Импортируем Base из __init__.py
from . import Base


class Norm(Base):
    __tablename__ = "norms"

    id = Column(Integer, primary_key=True)
    asset_type_code = Column(String(50), nullable=False, unique=True, index=True)
    norm_value = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, nullable=False, default=datetime.now)
    updated_at = Column(DateTime, nullable=False, default=datetime.now, onupdate=datetime.now)

    def __repr__(self) -> str:
        return f"<Norm(type_code='{self.asset_type_code}', norm_value={self.norm_value})>"
