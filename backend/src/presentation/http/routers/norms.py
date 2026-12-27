# backend/src/presentation/http/routers/norms.py
"""Положенность — нормы обеспеченности по типам имущества и фактическое наличие."""
import logging
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import func, or_, text

from src.infrastructure.db.init_db import get_db
from src.infrastructure.db.models.asset import Asset
from src.infrastructure.db.models.asset_type_config import AssetTypeConfig
from src.infrastructure.db.models.repair_request import RepairRequest, RepairStatus
from src.infrastructure.db.models.norm import Norm
from src.infrastructure.db.models.user import User
from src.presentation.http.dependencies.auth import get_current_admin

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/norms", tags=["norms"])

# Заявки, по которым имущество фактически находилось в ремонте
IN_REPAIR_STATUSES = [
    RepairStatus.APPROVED.value,
    RepairStatus.IN_PROGRESS.value,
    RepairStatus.COMPLETED.value,
]


class NormUpdate(BaseModel):
    """Тело запроса на обновление нормы положенности."""

    norm_value: int = Field(..., ge=0, description="Нормативное количество по типу имущества")


@router.get("/")
async def get_norms_data(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """
    Данные о положенности по типам активов.

    Возвращает список типов с нормой, фактом, расхождением, процентом отклонения,
    количеством выработавших срок эксплуатации и количеством побывавших в ремонте,
    а также сводную статистику по всем типам.

    Доступ только администратору: цифры считаются по всей базе, без области
    видимости активов, поэтому не-админу они были бы завышены. Страница
    «Положенность» на фронте тоже закрыта AdminRoute.
    """
    try:
        asset_types = (
            db.query(AssetTypeConfig)
            .filter(AssetTypeConfig.is_active == True)  # noqa: E712
            .order_by(AssetTypeConfig.name)
            .all()
        )

        # Нормы одним запросом
        norms_by_code = {
            n.asset_type_code: n.norm_value or 0
            for n in db.query(Norm).all()
        }

        # Фактическое количество (сумма quantity) по типам
        actual_by_type = dict(
            db.query(Asset.asset_type, func.sum(Asset.quantity))
            .filter(Asset.is_active == True, Asset.asset_type.isnot(None))  # noqa: E712
            .group_by(Asset.asset_type)
            .all()
        )

        # Активы, превысившие срок эксплуатации: commissioning_date + depreciation_years < сегодня
        overdue_by_type = dict(
            db.query(Asset.asset_type, func.sum(Asset.quantity))
            .filter(
                Asset.is_active == True,  # noqa: E712
                Asset.asset_type.isnot(None),
                Asset.commissioning_date.isnot(None),
                Asset.depreciation_years.isnot(None),
                text(
                    "CURRENT_DATE > commissioning_date + make_interval(years => depreciation_years)"
                ),
            )
            .group_by(Asset.asset_type)
            .all()
        )

        # Активы, которые были в ремонте (уникальные активы по типам)
        repaired_by_type = dict(
            db.query(Asset.asset_type, func.count(func.distinct(RepairRequest.asset_id)))
            .join(RepairRequest, RepairRequest.asset_id == Asset.id)
            .filter(
                Asset.is_active == True,  # noqa: E712
                Asset.asset_type.isnot(None),
                RepairRequest.status.in_(IN_REPAIR_STATUSES),
            )
            .group_by(Asset.asset_type)
            .all()
        )

        # Активы, не попавшие ни в одну строку таблицы: без типа, с пустым типом
        # или с типом, отсутствующим в активном справочнике. Без этого итог на
        # вкладке расходился с числом активов в системе.
        active_codes = [at.code for at in asset_types]
        unclassified_filter = (
            [Asset.asset_type.is_(None), Asset.asset_type == ""]
            if not active_codes
            else [Asset.asset_type.is_(None), Asset.asset_type == "", ~Asset.asset_type.in_(active_codes)]
        )
        unclassified_rows, unclassified_units = db.query(
            func.count(Asset.id), func.coalesce(func.sum(Asset.quantity), 0)
        ).filter(Asset.is_active == True, or_(*unclassified_filter)).one()  # noqa: E712

        # Всего активов в системе — тем же способом, что и в списке активов
        total_records, total_units = db.query(
            func.count(Asset.id), func.coalesce(func.sum(Asset.quantity), 0)
        ).filter(Asset.is_active == True).one()  # noqa: E712

        norms_list = []
        total_overdue = 0
        total_repaired = 0
        types_with_norm = 0
        types_equipped = 0

        for at in asset_types:
            norm_value = int(norms_by_code.get(at.code, 0) or 0)
            actual_count = int(actual_by_type.get(at.code, 0) or 0)
            overdue_count = int(overdue_by_type.get(at.code, 0) or 0)
            repaired_count = int(repaired_by_type.get(at.code, 0) or 0)

            discrepancy = actual_count - norm_value
            if norm_value > 0:
                percentage = round(discrepancy / norm_value * 100, 1)
            else:
                percentage = 0.0

            total_overdue += overdue_count
            total_repaired += repaired_count
            if norm_value > 0:
                types_with_norm += 1
                if actual_count >= norm_value:
                    types_equipped += 1

            norms_list.append(
                {
                    "type_code": at.code,
                    "type_name": at.name,
                    "type_icon": at.icon,
                    "norm_value": norm_value,
                    "actual_count": actual_count,
                    "discrepancy": discrepancy,
                    "percentage": percentage,
                    "overdue_count": overdue_count,
                    "repaired_count": repaired_count,
                }
            )

        equipment_percentage = (
            round(types_equipped / types_with_norm * 100, 1) if types_with_norm else 0.0
        )

        return {
            "norms": norms_list,
            "summary": {
                # Число записей активов — как на странице активов и в аналитике
                "total_assets": int(total_records or 0),
                # То же в единицах (с учётом quantity > 1)
                "total_units": int(total_units or 0),
                # Из них не привязано ни к одному активному типу
                "unclassified_assets": int(unclassified_rows or 0),
                "unclassified_units": int(unclassified_units or 0),
                "total_overdue": total_overdue,
                "total_repaired": total_repaired,
                "equipment_percentage": equipment_percentage,
                "total_types": len(asset_types),
                "types_with_norm": types_with_norm,
            },
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Ошибка получения данных положенности")
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/update-norm/{type_code}")
async def update_norm(
    type_code: str,
    payload: NormUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """Обновить норму положенности для типа имущества."""
    try:
        at = db.query(AssetTypeConfig).filter(AssetTypeConfig.code == type_code).first()
        if not at:
            raise HTTPException(status_code=404, detail=f"Тип актива '{type_code}' не найден")

        existing = db.query(Norm).filter(Norm.asset_type_code == type_code).first()
        if existing:
            existing.norm_value = payload.norm_value
            existing.updated_at = datetime.now()
        else:
            db.add(
                Norm(
                    asset_type_code=type_code,
                    norm_value=payload.norm_value,
                    created_at=datetime.now(),
                    updated_at=datetime.now(),
                )
            )

        db.commit()

        return {
            "message": "Норма обновлена",
            "type_code": type_code,
            "norm_value": payload.norm_value,
        }

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.exception("Ошибка обновления нормы для типа %s", type_code)
        raise HTTPException(status_code=500, detail=str(e))
