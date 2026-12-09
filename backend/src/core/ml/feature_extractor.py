# src/core/ml/feature_extractor.py
"""
Выгрузка признаков для ML-моделей.
SQL-запрос собирает «снимок» актива: возраст, стоимость, износ,
число ремонтов за год, статус, простои.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass, field, asdict
from datetime import datetime, date, timedelta
from typing import Optional

from sqlalchemy.orm import Session
import pandas as pd

logger = logging.getLogger(__name__)


@dataclass
class AssetFeatures:
    """Признаки одного актива для ML-модели."""
    # Идентификатор
    asset_id: int = 0
    inventory_number: str = ""
    asset_name: str = ""

    # Возраст (дни с даты ввода в эксплуатацию)
    age_days: float = 0.0

    # Стоимость
    purchase_price: float = 0.0
    current_value: float = 0.0

    # Износ (доля от первоначальной стоимости)
    wear_ratio: float = 0.0

    # Количество ремонтов за последний год
    repairs_last_year: int = 0

    # Количество ремонтов всего
    total_repairs: int = 0

    # Статус (one-hot encoded)
    status_active: float = 0.0
    status_maintenance: float = 0.0
    status_reserved: float = 0.0
    status_decommissioned: float = 0.0
    status_lost: float = 0.0
    status_written_off: float = 0.0

    # Простой (дней без активности)
    idle_days: float = 0.0

    # Амортизация за год (руб)
    depreciation_per_year: float = 0.0

    # Остаточный срок службы (дни)
    remaining_life_days: float = 0.0

    def to_dict(self) -> dict:
        return asdict(self)

    def to_feature_vector(self) -> list[float]:
        """Возвращает вектор признаков для ML-модели (без ID)."""
        return [
            self.age_days,
            self.purchase_price,
            self.current_value,
            self.wear_ratio,
            self.repairs_last_year,
            self.total_repairs,
            self.status_active,
            self.status_maintenance,
            self.status_reserved,
            self.status_decommissioned,
            self.status_lost,
            self.status_written_off,
            self.idle_days,
            self.depreciation_per_year,
            self.remaining_life_days,
        ]


class FeatureExtractor:
    """Извлекает признаки активов из БД для ML-моделей."""

    # Статусы для one-hot encoding
    STATUS_MAP = {
        "active": "status_active",
        "maintenance": "status_maintenance",
        "reserved": "status_reserved",
        "decommissioned": "status_decommissioned",
        "lost": "status_lost",
        "written_off": "status_written_off",
    }

    def __init__(self, db: Session):
        self.db = db

    def extract_all(self) -> list[AssetFeatures]:
        """
        Собирает «снимок» всех активных активов.
        Возвращает список AssetFeatures.
        """
        from src.infrastructure.db.models.asset import Asset
        from src.infrastructure.db.models.repair_request import RepairRequest
        from src.infrastructure.db.models.maintenance_event import MaintenanceEvent

        assets = (
            self.db.query(Asset)
            .filter(Asset.is_active == True)
            .all()
        )

        today = datetime.now().date()
        one_year_ago = today - timedelta(days=365)

        features: list[AssetFeatures] = []

        for asset in assets:
            feat = AssetFeatures(
                asset_id=asset.id,
                inventory_number=asset.inventory_number or "",
                asset_name=asset.name or "",
            )

            # --- Возраст ---
            if asset.commissioning_date:
                feat.age_days = (today - asset.commissioning_date).days
            elif asset.purchase_date:
                feat.age_days = (today - asset.purchase_date).days
            elif asset.created_at:
                # Fallback: используем дату создания записи
                created_date = asset.created_at.date() if hasattr(asset.created_at, 'date') else today
                feat.age_days = max(0, (today - created_date).days)

            # --- Стоимость ---
            feat.purchase_price = self._safe_float(asset.purchase_price)
            feat.current_value = self._safe_float(asset.current_value)

            # --- Износ ---
            if feat.purchase_price > 0 and feat.current_value is not None:
                calculated_wear = (
                    (feat.purchase_price - feat.current_value) / feat.purchase_price
                )
                if calculated_wear > 0:
                    feat.wear_ratio = max(0.0, min(1.0, calculated_wear))
                elif feat.age_days > 0 and asset.depreciation_years and asset.depreciation_years > 0:
                    # Если purchase_price == current_value, оцениваем износ по возрасту
                    total_life_days = asset.depreciation_years * 365
                    feat.wear_ratio = min(1.0, feat.age_days / total_life_days)
                elif feat.age_days > 0:
                    # Fallback: предполагаем 5 лет срока службы
                    feat.wear_ratio = min(1.0, feat.age_days / (5 * 365))

            # --- Амортизация за год ---
            if feat.purchase_price > 0 and asset.depreciation_years and asset.depreciation_years > 0:
                feat.depreciation_per_year = feat.purchase_price / (asset.depreciation_years * 365)

            # --- Остаточный срок службы ---
            if asset.depreciation_years and asset.depreciation_years > 0:
                if asset.commissioning_date:
                    used_days = (today - asset.commissioning_date).days
                    total_life_days = asset.depreciation_years * 365
                    feat.remaining_life_days = max(0, total_life_days - used_days)

            # --- Статус (one-hot) ---
            status_col = self.STATUS_MAP.get(asset.status or "")
            if status_col:
                setattr(feat, status_col, 1.0)

            # --- Ремонты ---
            if asset.id:
                repairs = (
                    self.db.query(RepairRequest)
                    .filter(RepairRequest.asset_id == asset.id)
                    .all()
                )
                feat.total_repairs = len(repairs)
                feat.repairs_last_year = sum(
                    1 for r in repairs
                    if r.created_at and r.created_at.date() >= one_year_ago
                )

            # --- Простой ---
            # Считаем дни с последней инвентаризации
            if asset.last_inventory_date:
                inv_date = asset.last_inventory_date.date() if hasattr(asset.last_inventory_date, 'date') else today
                feat.idle_days = max(0, (today - inv_date).days)
            elif asset.created_at:
                # Если нет инвентаризации, считаем с даты создания
                created_date = asset.created_at.date() if hasattr(asset.created_at, 'date') else today
                feat.idle_days = max(0, (today - created_date).days)

            features.append(feat)

        logger.info(f"Extracted features for {len(features)} assets")
        return features

    def extract_as_dataframe(self) -> pd.DataFrame:
        """Возвращает признаки как DataFrame для обучения/инференса."""
        features = self.extract_all()
        if not features:
            return pd.DataFrame()

        records = [f.to_feature_vector() for f in features]
        feature_names = [
            "age_days", "purchase_price", "current_value", "wear_ratio",
            "repairs_last_year", "total_repairs",
            "status_active", "status_maintenance", "status_reserved",
            "status_decommissioned", "status_lost", "status_written_off",
            "idle_days", "depreciation_per_year", "remaining_life_days",
        ]

        df = pd.DataFrame(records, columns=feature_names)
        df["asset_id"] = [f.asset_id for f in features]
        df["inventory_number"] = [f.inventory_number for f in features]
        return df

    def extract_single(self, asset_id: int) -> Optional[AssetFeatures]:
        """Извлекает признаки одного актива."""
        all_features = self.extract_all()
        for feat in all_features:
            if feat.asset_id == asset_id:
                return feat
        return None

    @staticmethod
    def _safe_float(value) -> float:
        if value is None:
            return 0.0
        try:
            return float(value)
        except (TypeError, ValueError):
            return 0.0
