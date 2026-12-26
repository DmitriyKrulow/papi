# backend/src/presentation/http/routers/assets.py
import os
import io
import logging
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import text, func
from datetime import datetime
from decimal import Decimal
from typing import Optional, Any

logger = logging.getLogger(__name__)

from src.infrastructure.db.init_db import get_db
from src.infrastructure.db.models.asset import Asset
from src.infrastructure.db.models.asset_photo import AssetPhoto as AssetPhotoModel
from src.infrastructure.db.models.document import Document
from src.infrastructure.db.models.department import Department
from src.infrastructure.db.models.user import User
from src.presentation.http.dependencies.auth import get_current_user
from src.infrastructure.db.models.asset_type_config import AssetTypeConfig
from src.infrastructure.db.models.department import Department
from src.infrastructure.db.models.employee import Employee
from src.core.services.audit_service import AuditService, AuditAction
from src.core.services.asset_scope import (
    apply_asset_scope,
    asset_is_visible,
    build_employee_full_name,
    get_asset_scope,
)
from src.shared.utils import get_frontend_url

router = APIRouter(prefix="/assets", tags=["assets"])


def _room_location_variants(room) -> list[str]:
    """Варианты location_address, которыми помещение встречается в активах.

    Канонический формат — «Отдел - Название - Этаж (Корпус)» (см.
    employees._room_full_name), поэтому название помещения стоит не в начале
    строки, а в середине. Старые записи могли содержать только название,
    «Название - Этаж (Корпус)» или «Название (Отдел)» — перечисляем и их.
    """
    name = (room.name or "").strip()
    if not name:
        return []

    floor = (room.floor or "").strip()
    building = (room.building or "").strip()

    base = name
    if floor:
        base += f" - {floor}"
    if building:
        base += f" ({building})"

    dept = (room.department.name or "").strip() if room.department else ""

    variants = [base]
    if dept:
        variants.extend([f"{dept} - {base}", f"{name} ({dept})", name])
    else:
        variants.append(name)
    return variants


def apply_room_filter(query, db: Session, room_id: int):
    """Фильтрует активы по конкретному помещению.

    Основной ключ — прямая привязка Asset.room_id: она однозначна, поэтому
    помещения с одинаковым названием на разных этажах не смешиваются.

    Для старых записей без room_id location_address сравнивается целиком со
    всеми известными вариантами строки помещения (см. _room_location_variants):
    подстрока здесь недопустима, иначе «Холл» с разных этажей дал бы один
    и тот же результат.
    """
    from src.infrastructure.db.models.department import Room

    room = db.query(Room).filter(Room.id == room_id).first()
    if room is None:
        return query.filter(text("0=1"))

    linked = db.query(Asset.id).filter(Asset.room_id == room_id).first()
    if linked:
        return query.filter(Asset.room_id == room_id)

    variants = _room_location_variants(room)
    if not variants:
        return query.filter(text("0=1"))

    # Сравниваем нормализованно: в старых записях встречаются лишний пробел
    # в конце строки и другой регистр.
    normalized = func.lower(func.btrim(Asset.location_address))
    return query.filter(normalized.in_([v.lower() for v in variants]))


def safe_decimal_to_float(value: Optional[Any], default: float = 0.0) -> float:
    """Безопасно преобразует Decimal в float"""
    if value is None:
        return default
    try:
        if isinstance(value, (int, float, Decimal)):
            return float(value)
        return default
    except (TypeError, ValueError):
        return default


def safe_str(value: Optional[Any], default: str = "") -> str:
    """Безопасно преобразует в строку"""
    if value is None:
        return default
    try:
        return str(value)
    except (TypeError, ValueError):
        return default


def safe_isoformat(value: Optional[Any]) -> Optional[str]:
    """Безопасно преобразует дату в ISO формат"""
    if value is None:
        return None
    try:
        if hasattr(value, 'isoformat') and callable(getattr(value, 'isoformat')):
            return value.isoformat()
        return str(value)
    except (AttributeError, ValueError):
        return None


def asset_to_dict(asset, db: Optional[Session] = None):
    """Преобразует объект Asset в словарь"""
    from datetime import date as date_type
    from datetime import timedelta

    asset_type_value = getattr(asset, 'asset_type', None)
    if not asset_type_value and hasattr(asset, 'asset_type_config') and asset.asset_type_config:
        asset_type_value = asset.asset_type_config.code
    
    department_name = None
    assigned_employee_name = None
    assigned_inventory_checker_name = None
    
    if getattr(asset, 'employee_id', None) and db is not None:
        emp = db.query(Employee).filter(Employee.id == asset.employee_id).first()
        if emp:
            assigned_employee_name = build_employee_full_name(emp)
            # Получаем подразделение назначенного сотрудника
            if db is not None:
                dept = db.query(Department).filter(Department.id == emp.department_id).first()
                if dept:
                    department_name = f"{dept.name} ({dept.code})"
    elif db and getattr(asset, 'department_code', None):
        dept = db.query(Department).filter(
            (Department.code == asset.department_code) | (Department.name == asset.department_code),
            Department.is_active == True
        ).first()
        if dept:
            department_name = f"{dept.name} ({dept.code})"

    if getattr(asset, 'last_inventory_by_id', None) and db is not None:
        checker = db.query(User).filter(User.id == asset.last_inventory_by_id).first()
        if checker:
            # Логин проверяющего — показываем в UI вместо числового ID
            assigned_inventory_checker_name = checker.username or checker.full_name

    # Складская локация: полный адрес вида "Склад → Зона → Стеллаж"
    storage_addr = getattr(asset, 'storage_address', None)
    storage_address_name = storage_addr.get_full_address() if storage_addr else None

    # Фотографии актива
    photos = []
    if db is not None:
        asset_photos = db.query(AssetPhotoModel).filter(
            AssetPhotoModel.asset_id == asset.id
        ).order_by(
            AssetPhotoModel.sort_order,
            AssetPhotoModel.uploaded_at.desc()
        ).all()
        for photo in asset_photos:
            doc = db.query(Document).filter(Document.id == photo.document_id).first() if photo.document_id else None  # type: ignore[operator]
            if doc:
                photos.append({
                    "id": photo.id,
                    "photo_url": f"/api/asset-photos/{photo.id}/download",
                    "photo_category": photo.photo_category,
                    "description": photo.description,
                    "stage": photo.stage,
                    "uploaded_at": photo.uploaded_at.isoformat() if photo.uploaded_at else None,  # type: ignore[operator]
                    "uploaded_by": photo.uploaded_by,
                    "is_before": photo.is_before,
                    "is_after": photo.is_after,
                })

    # Срок полезного использования — расчёт на основе commissioning_date + depreciation_years
    useful_life_expired = False
    useful_life_expiry_date = None
    useful_life_remaining_days = None
    commissioning_date_val = getattr(asset, 'commissioning_date', None)
    depreciation_years_val = getattr(asset, 'depreciation_years', None)

    if commissioning_date_val and depreciation_years_val:
        try:
            if isinstance(commissioning_date_val, str):
                commissioning_date_val = datetime.strptime(commissioning_date_val, "%Y-%m-%d").date()
            expiry_date = commissioning_date_val + timedelta(days=int(depreciation_years_val) * 365)
            useful_life_expiry_date = expiry_date.isoformat()
            today = date_type.today()
            delta = expiry_date - today
            useful_life_remaining_days = delta.days
            useful_life_expired = delta.days < 0
        except (ValueError, TypeError):
            pass

    return {
        "id": getattr(asset, 'id', None),
        "inventory_number": safe_str(getattr(asset, 'inventory_number', None)),
        "name": safe_str(getattr(asset, 'name', None)),
        "description": safe_str(getattr(asset, 'description', None)),
        "model": safe_str(getattr(asset, 'model', None)),
        "asset_type": safe_str(asset_type_value),
        "status": safe_str(getattr(asset, 'status', None)),
        "purchase_price": safe_decimal_to_float(getattr(asset, 'purchase_price', None)),
        "current_value": safe_decimal_to_float(getattr(asset, 'current_value', None)),
        "quantity": getattr(asset, 'quantity', 1),
        "department_code": safe_str(getattr(asset, 'department_code', None)),
        "department_name": safe_str(department_name),
        "responsible_person": safe_str(getattr(asset, 'responsible_person', None)),
        "employee_name": safe_str(assigned_employee_name),
        "assigned_employee_id": getattr(asset, 'employee_id', None),
        "location_address": safe_str(getattr(asset, 'location_address', None)),
        "manufacturer_code": safe_str(getattr(asset, 'manufacturer_code', None)),
        "manufacturer_name": safe_str(getattr(asset, 'manufacturer_name', None)),
        "purchase_date": safe_isoformat(getattr(asset, 'purchase_date', None)),
        "commissioning_date": safe_isoformat(getattr(asset, 'commissioning_date', None)),
        "warranty_expiry": safe_isoformat(getattr(asset, 'warranty_expiry', None)),
        "serial_number": safe_str(getattr(asset, 'serial_number', None)),
        "capacity": safe_decimal_to_float(getattr(asset, 'capacity', None)),
        "power": safe_str(getattr(asset, 'power', None)),
        "weight": safe_str(getattr(asset, 'weight', None)),
        "consumable_type": safe_str(getattr(asset, 'consumable_type', None)),
        "crypto_wallet_address": safe_str(getattr(asset, 'crypto_wallet_address', None)),
        "crypto_token_symbol": safe_str(getattr(asset, 'crypto_token_symbol', None)),
        "depreciation_years": getattr(asset, 'depreciation_years', None),
        "next_maintenance_date": safe_isoformat(getattr(asset, 'next_maintenance_date', None)),
        "created_at": safe_isoformat(getattr(asset, 'created_at', None)),
        "updated_at": safe_isoformat(getattr(asset, 'updated_at', None)),
        "is_active": getattr(asset, 'is_active', True),
        # Поля инвентаризации
        "last_inventory_date": safe_isoformat(getattr(asset, 'last_inventory_date', None)),
        "last_inventory_by_id": getattr(asset, 'last_inventory_by_id', None),
        "last_inventory_by_name": safe_str(assigned_inventory_checker_name) if assigned_inventory_checker_name else None,
        "last_inventory_confirmed": getattr(asset, 'last_inventory_confirmed', False),
        "last_inventory_source": getattr(asset, 'last_inventory_source', None),
        "rfid_tag": safe_str(getattr(asset, 'rfid_tag', None)),
        "storage_address_id": getattr(asset, 'storage_address_id', None),
        "storage_address_name": safe_str(storage_address_name),
        # Фотографии
        "asset_photos": photos,
        # Срок полезного использования
        "useful_life_expired": useful_life_expired,
        "useful_life_expiry_date": useful_life_expiry_date,
        "useful_life_remaining_days": useful_life_remaining_days,
    }



def build_assets_query(
    db: Session,
    current_user: User,
    *,
    status: Optional[str] = None,
    asset_type: Optional[str] = None,
    search: Optional[str] = None,
    location: Optional[str] = None,
    room_id: Optional[int] = None,
    department: Optional[str] = None,
    responsible: Optional[str] = None,
    employee: Optional[str] = None,
    storage_address: Optional[int] = None,
    recursive_storage: bool = True,
    include_hidden: bool = False,
    expired: bool = False,
    empty_department: bool = False,
    empty_location: bool = False,
    empty_responsible: bool = False,
    empty_serial_number: bool = False,
    empty_model: bool = False,
    empty_purchase_date: bool = False,
    empty_warranty_expiry: bool = False,
):
    """Собрать запрос активов с областью видимости и фильтрами.

    Используется и списком активов, и экспортом в Excel, чтобы выгрузка
    всегда содержала ровно те активы, которые пользователь видит на странице.
    """
    query = db.query(Asset).options(joinedload(Asset.asset_type_config))

    # Область видимости: для не-админов — только своё имущество
    query = apply_asset_scope(query, get_asset_scope(db, current_user))

    if not include_hidden:
        query = query.filter(Asset.is_active == True)

    if status:
        query = query.filter(Asset.status == status)

    if asset_type:
        query = query.filter(Asset.asset_type == asset_type)

    if expired:
        query = query.filter(
            Asset.commissioning_date.isnot(None),
            Asset.depreciation_years.isnot(None),
            text(
                "CURRENT_DATE > commissioning_date + make_interval(years => depreciation_years)"
            ),
        )

    if search:
        search_pattern = f"%{search}%"
        query = query.filter(
            (Asset.name.ilike(search_pattern)) |
            (Asset.inventory_number.ilike(search_pattern)) |
            (Asset.responsible_person.ilike(search_pattern))
        )

    if room_id:
        query = apply_room_filter(query, db, room_id)

    if location:
        query = query.filter(Asset.location_address.ilike(f"%{location}%"))

    if department:
        query = query.filter(Asset.department_code.ilike(f"%{department}%"))

    if responsible:
        query = query.filter(Asset.responsible_person.ilike(f"%{responsible}%"))

    if employee:
        emp_match = db.query(Employee).filter(
            (Employee.first_name.ilike(f"%{employee}%")) |
            (Employee.last_name.ilike(f"%{employee}%"))
        ).first()
        if emp_match:
            query = query.filter(
                (Asset.responsible_person.ilike(f"%{emp_match.last_name}%")) |
                (Asset.responsible_person.ilike(f"%{emp_match.first_name}%"))
            )
        else:
            # Со страницы активов приходит полное ФИО сотрудника —
            # ищем его напрямую в поле ответственного актива.
            query = query.filter(Asset.responsible_person.ilike(f"%{employee}%"))

    # Фильтр по адресу хранения (storage_address_id)
    if storage_address:
        # Если recursive=True, собираем все дочерние ID
        if recursive_storage:
            all_ids = [storage_address]
            queue = [storage_address]
            while queue:
                current = queue.pop(0)
                # Получаем children через StorageAddress model
                from src.infrastructure.db.models.storage_address import StorageAddress
                sa_children = db.query(StorageAddress).filter(
                    StorageAddress.parent_id == current,
                    StorageAddress.is_active == True,
                ).all()
                for child in sa_children:
                    if child.id not in all_ids:
                        all_ids.append(child.id)
                        queue.append(child.id)
            query = query.filter(Asset.storage_address_id.in_(all_ids))
        else:
            query = query.filter(Asset.storage_address_id == storage_address)

    # Фильтры по пустым полям — ищем записи где поле IS NULL или пустая строка
    if empty_department:
        query = query.filter(
            (Asset.department_code.is_(None)) | (Asset.department_code == '')
        )

    if empty_location:
        query = query.filter(
            (Asset.location_address.is_(None)) | (Asset.location_address == '')
        )

    if empty_responsible:
        query = query.filter(
            (Asset.responsible_person.is_(None)) | (Asset.responsible_person == '')
        )

    if empty_serial_number:
        query = query.filter(
            (Asset.serial_number.is_(None)) | (Asset.serial_number == '')
        )

    if empty_model:
        query = query.filter(
            (Asset.model.is_(None)) | (Asset.model == '')
        )

    if empty_purchase_date:
        query = query.filter(Asset.purchase_date.is_(None))

    if empty_warranty_expiry:
        query = query.filter(Asset.warranty_expiry.is_(None))

    return query


def apply_assets_sorting(query, sort_by: Optional[str], sort_dir: Optional[str]):
    """Применить сортировку списка активов (как в таблице на странице)."""
    if not sort_by:
        return query
    reverse = sort_dir == "desc"
    sort_field = getattr(Asset, sort_by, None)
    if sort_field is not None:
        if reverse:
            query = query.order_by(sort_field.desc())
        else:
            query = query.order_by(sort_field.asc())
    else:
        # Fallback: сортировка по inventory_number
        if reverse:
            query = query.order_by(Asset.inventory_number.desc())
        else:
            query = query.order_by(Asset.inventory_number.asc())
    return query


@router.get("/")
async def list_assets(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=10000),
    status: Optional[str] = None,
    asset_type: Optional[str] = None,
    search: Optional[str] = None,
    location: Optional[str] = None,
    room_id: Optional[int] = Query(None, description="ID помещения для точного фильтра"),
    department: Optional[str] = None,
    responsible: Optional[str] = None,
    employee: Optional[str] = None,
    storage_address: Optional[int] = Query(None, description="ID storage_address для фильтра"),
    recursive_storage: bool = Query(True, description="Рекурсивно включать дочерние локации"),
    include_hidden: bool = False,
    expired: bool = Query(False, description="Только активы с истёкшим сроком эксплуатации"),
    sort_by: Optional[str] = Query(None, pattern="^(inventory_number|name|status|current_value|department_name|responsible_person|location_address|employee_name|asset_type)$"),
    sort_dir: Optional[str] = Query(None, pattern="^(asc|desc)$"),
    # Фильтры по пустым полям
    empty_department: bool = Query(False),
    empty_location: bool = Query(False),
    empty_responsible: bool = Query(False),
    empty_serial_number: bool = Query(False),
    empty_model: bool = Query(False),
    empty_purchase_date: bool = Query(False),
    empty_warranty_expiry: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Получить список активов с пагинацией и фильтрацией.
    Фильтры и сортировка применяются на сервере ко ВСЕМ активам.
    Не-администраторам видны только закреплённые за ними активы.
    """
    try:
        query = build_assets_query(
            db,
            current_user,
            status=status,
            asset_type=asset_type,
            search=search,
            location=location,
            room_id=room_id,
            department=department,
            responsible=responsible,
            employee=employee,
            storage_address=storage_address,
            recursive_storage=recursive_storage,
            include_hidden=include_hidden,
            expired=expired,
            empty_department=empty_department,
            empty_location=empty_location,
            empty_responsible=empty_responsible,
            empty_serial_number=empty_serial_number,
            empty_model=empty_model,
            empty_purchase_date=empty_purchase_date,
            empty_warranty_expiry=empty_warranty_expiry,
        )

        # Сортировка на сервере
        query = apply_assets_sorting(query, sort_by, sort_dir)

        total = query.count()
        assets = query.offset(skip).limit(limit).all()
        
        return {
            "items": [asset_to_dict(asset, db) for asset in assets],
            "total": total,
            "skip": skip,
            "limit": limit,
        }
        
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{asset_id}")
async def get_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Получить актив по ID. Не-администраторам видны только закреплённые за ними активы.
    """
    try:
        asset = db.query(Asset).options(joinedload(Asset.asset_type_config)).filter(Asset.id == asset_id).first()
        if not asset:
            raise HTTPException(status_code=404, detail="Asset not found")

        if not asset_is_visible(db, asset, current_user):
            raise HTTPException(status_code=403, detail="Актив закреплён за другим работником")

        return asset_to_dict(asset, db)
        
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        import traceback
        print(f"ERROR updating asset {asset_id}: {e}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/")
async def create_asset(
    asset_data: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Создать новый актив.
    """
    try:
        # Проверяем, что инвентарный номер уникален
        existing = db.query(Asset).filter(
            Asset.inventory_number == asset_data.get("inventory_number")
        ).first()
        if existing:
            raise HTTPException(
                status_code=400, 
                detail=f"Asset with inventory number '{asset_data.get('inventory_number')}' already exists"
            )
        
        # Преобразуем даты
        purchase_date = None
        if asset_data.get("purchase_date"):
            try:
                purchase_date = datetime.strptime(asset_data["purchase_date"], "%Y-%m-%d").date()
            except:
                purchase_date = datetime.fromisoformat(asset_data["purchase_date"]).date()
        
        commissioning_date = None
        if asset_data.get("commissioning_date"):
            try:
                commissioning_date = datetime.strptime(asset_data["commissioning_date"], "%Y-%m-%d").date()
            except:
                commissioning_date = datetime.fromisoformat(asset_data["commissioning_date"]).date()
        
        warranty_expiry = None
        if asset_data.get("warranty_expiry"):
            try:
                warranty_expiry = datetime.strptime(asset_data["warranty_expiry"], "%Y-%m-%d").date()
            except:
                warranty_expiry = datetime.fromisoformat(asset_data["warranty_expiry"]).date()
        
        next_maintenance_date = None
        if asset_data.get("next_maintenance_date"):
            try:
                next_maintenance_date = datetime.strptime(asset_data["next_maintenance_date"], "%Y-%m-%d").date()
            except:
                next_maintenance_date = datetime.fromisoformat(asset_data["next_maintenance_date"]).date()

        # Создаем актив
        asset = Asset(
            inventory_number=asset_data.get("inventory_number"),
            name=asset_data.get("name"),
            description=asset_data.get("description"),
            model=asset_data.get("model"),
            asset_type=asset_data.get("asset_type"),
            status=asset_data.get("status", "active"),
            purchase_price=Decimal(str(asset_data.get("purchase_price", 0))),
            current_value=Decimal(str(asset_data.get("current_value", 0))),
            quantity=int(asset_data.get("quantity", 1)),
            department_code=asset_data.get("department_code"),
            responsible_person=asset_data.get("responsible_person"),
            location_address=asset_data.get("location_address"),
            manufacturer_code=asset_data.get("manufacturer_code"),
            manufacturer_name=asset_data.get("manufacturer_name"),
            purchase_date=purchase_date,
            commissioning_date=commissioning_date,
            warranty_expiry=warranty_expiry,
            serial_number=asset_data.get("serial_number"),
            capacity=Decimal(str(asset_data.get("capacity", 0))) if asset_data.get("capacity") else None,
            power=asset_data.get("power"),
            weight=asset_data.get("weight"),
            consumable_type=asset_data.get("consumable_type"),
            crypto_wallet_address=asset_data.get("crypto_wallet_address"),
            crypto_token_symbol=asset_data.get("crypto_token_symbol"),
            depreciation_years=asset_data.get("depreciation_years"),
            next_maintenance_date=next_maintenance_date,
            employee_id=asset_data.get("employee_id"),
            created_at=datetime.now(),
            updated_at=datetime.now(),
        )
        
        db.add(asset)
        db.commit()
        db.refresh(asset)
        
        # Логирование в аудит
        try:
            audit_service = AuditService(db)
            audit_service.log_asset_create(
                int(asset.id),  # type: ignore[arg-type]
                asset_to_dict(asset, db),
                user_id=int(current_user.id) if hasattr(current_user, 'id') and current_user.id else None,  # type: ignore[arg-type]
            )
        except Exception as e:
            logger.warning(f"Audit logging failed for asset create: {e}")
        
        return asset_to_dict(asset, db)
        
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{asset_id}")
async def update_asset(
    asset_id: int,
    asset_data: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Обновить актив. Не-администраторам доступно только закреплённое за ними имущество.
    """
    try:
        asset = db.query(Asset).filter(Asset.id == asset_id).first()
        if not asset:
            raise HTTPException(status_code=404, detail="Asset not found")

        if not asset_is_visible(db, asset, current_user):
            raise HTTPException(status_code=403, detail="Актив закреплён за другим работником")
        
        # Преобразуем даты
        if "purchase_date" in asset_data and asset_data["purchase_date"]:
            try:
                asset.purchase_date = datetime.strptime(asset_data["purchase_date"], "%Y-%m-%d").date()  # type: ignore[assignment]
            except:
                asset.purchase_date = datetime.fromisoformat(asset_data["purchase_date"]).date()  # type: ignore[assignment]
        elif "purchase_date" in asset_data:
            asset.purchase_date = None  # type: ignore[assignment]
            
        if "commissioning_date" in asset_data and asset_data["commissioning_date"]:
            try:
                asset.commissioning_date = datetime.strptime(asset_data["commissioning_date"], "%Y-%m-%d").date()  # type: ignore[assignment]
            except:
                asset.commissioning_date = datetime.fromisoformat(asset_data["commissioning_date"]).date()  # type: ignore[assignment]
        elif "commissioning_date" in asset_data:
            asset.commissioning_date = None  # type: ignore[assignment]
            
        if "warranty_expiry" in asset_data and asset_data["warranty_expiry"]:
            try:
                asset.warranty_expiry = datetime.strptime(asset_data["warranty_expiry"], "%Y-%m-%d").date()  # type: ignore[assignment]
            except:
                asset.warranty_expiry = datetime.fromisoformat(asset_data["warranty_expiry"]).date()  # type: ignore[assignment]
        elif "warranty_expiry" in asset_data:
            asset.warranty_expiry = None  # type: ignore[assignment]
            
        if "next_maintenance_date" in asset_data and asset_data["next_maintenance_date"]:
            try:
                asset.next_maintenance_date = datetime.strptime(asset_data["next_maintenance_date"], "%Y-%m-%d").date()  # type: ignore[assignment]
            except:
                asset.next_maintenance_date = datetime.fromisoformat(asset_data["next_maintenance_date"]).date()  # type: ignore[assignment]
        elif "next_maintenance_date" in asset_data:
            asset.next_maintenance_date = None  # type: ignore[assignment]

        # Обновляем только переданные поля
        if "name" in asset_data:
            asset.name = asset_data["name"]
        if "description" in asset_data:
            asset.description = asset_data["description"]
        if "model" in asset_data:
            asset.model = asset_data["model"]
        if "asset_type" in asset_data:
            asset.asset_type = asset_data["asset_type"]
        if "status" in asset_data:
            asset.status = asset_data["status"]
        if "purchase_price" in asset_data:
            asset.purchase_price = Decimal(str(asset_data["purchase_price"])) if asset_data["purchase_price"] is not None else None  # type: ignore[assignment]
        if "current_value" in asset_data:
            asset.current_value = Decimal(str(asset_data["current_value"])) if asset_data["current_value"] is not None else None  # type: ignore[assignment]
        if "quantity" in asset_data:
            asset.quantity = int(asset_data["quantity"]) if asset_data["quantity"] is not None else 1  # type: ignore[assignment]
        if "department_code" in asset_data:
            asset.department_code = asset_data["department_code"]
        if "responsible_person" in asset_data:
            asset.responsible_person = asset_data["responsible_person"]
        if "location_address" in asset_data:
            asset.location_address = asset_data["location_address"]
        if "manufacturer_code" in asset_data:
            asset.manufacturer_code = asset_data["manufacturer_code"]
        if "manufacturer_name" in asset_data:
            asset.manufacturer_name = asset_data["manufacturer_name"]
        if "serial_number" in asset_data:
            asset.serial_number = asset_data["serial_number"]
        if "capacity" in asset_data:
            asset.capacity = Decimal(str(asset_data["capacity"])) if asset_data["capacity"] is not None else None  # type: ignore[assignment]
        if "power" in asset_data:
            asset.power = asset_data["power"]
        if "weight" in asset_data:
            asset.weight = asset_data["weight"]
        if "consumable_type" in asset_data:
            asset.consumable_type = asset_data["consumable_type"]
        if "crypto_wallet_address" in asset_data:
            asset.crypto_wallet_address = asset_data["crypto_wallet_address"]
        if "crypto_token_symbol" in asset_data:
            asset.crypto_token_symbol = asset_data["crypto_token_symbol"]
        if "depreciation_years" in asset_data:
            asset.depreciation_years = asset_data["depreciation_years"] if asset_data["depreciation_years"] is not None else None  # type: ignore[assignment]
        if "employee_id" in asset_data:
            asset.employee_id = asset_data["employee_id"] if asset_data["employee_id"] is not None else None  # type: ignore[assignment]
        if "rfid_tag" in asset_data:
            # Нормализация: убираем пробелы и приводим к верхнему регистру
            raw_tag = asset_data["rfid_tag"]
            if raw_tag is not None:
                raw_tag = str(raw_tag).strip().upper() or None
            logger.info(f"[Asset Update] Setting rfid_tag for asset {asset_id}: {raw_tag!r}")
            asset.rfid_tag = raw_tag  # type: ignore[assignment]
        if "storage_address_id" in asset_data:
            new_storage_id = asset_data["storage_address_id"] or None
            # Смена складской локации отвязывает актив от кабинета
            if new_storage_id:
                asset.room_id = None
            asset.storage_address_id = new_storage_id  # type: ignore[assignment]
            logger.info(f"[Asset Update] Setting storage_address_id for asset {asset_id}: {new_storage_id!r}")
        
        asset.updated_at = datetime.now()  # type: ignore[assignment]
        
        # Сохраняем old values до коммита для аудита
        old_data = asset_to_dict(asset, db)
        # Перечитываем из БД до изменений (берём до commit)
        old_snapshot = {
            "name": asset.name,
            "status": asset.status,
            "department_code": asset.department_code,
            "responsible_person": asset.responsible_person,
            "location_address": asset.location_address,
            "purchase_price": float(asset.purchase_price) if asset.purchase_price else None,  # type: ignore[arg-type]
            "current_value": float(asset.current_value) if asset.current_value else None,  # type: ignore[arg-type]
            "employee_id": asset.employee_id,  # type: ignore[arg-type]
        }
        
        db.commit()
        db.refresh(asset)
        
        # Логирование в аудит
        try:
            audit_service = AuditService(db)
            audit_service.log_asset_update(
                int(asset.id),  # type: ignore[arg-type]
                old_snapshot,
                asset_to_dict(asset, db),
                user_id=int(current_user.id) if hasattr(current_user, 'id') and current_user.id else None,  # type: ignore[arg-type]
            )
        except Exception as e:
            logger.warning(f"Audit logging failed for asset update: {e}")
        
        return asset_to_dict(asset, db)
        
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{asset_id}")
async def delete_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Скрыть актив (soft delete). Статус меняется на 'written_off'.
    """
    try:
        asset = db.query(Asset).filter(Asset.id == asset_id).first()
        if not asset:
            raise HTTPException(status_code=404, detail="Asset not found")

        if not asset_is_visible(db, asset, current_user):
            raise HTTPException(status_code=403, detail="Актив закреплён за другим работником")
        
        # Сохраняем для аудита
        old_snapshot = {
            "name": asset.name,
            "status": asset.status,
            "is_active": asset.is_active,
        }
        
        asset.is_active = False  # type: ignore[assignment]
        asset.status = "written_off"  # type: ignore[assignment]
        asset.updated_at = datetime.now()  # type: ignore[assignment]
        db.commit()
        
        # Логирование в аудит
        try:
            audit_service = AuditService(db)
            audit_service.log_asset_delete(
                int(asset.id),  # type: ignore[arg-type]
                old_snapshot,
                user_id=int(current_user.id) if hasattr(current_user, 'id') and current_user.id else None,  # type: ignore[arg-type]
            )
        except Exception as e:
            logger.warning(f"Audit logging failed for asset hide: {e}")
        
        return {"message": "Asset hidden successfully"}
        
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{asset_id}/hard")
async def hard_delete_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Полностью удалить актив (hard delete). Только для администраторов.
    Также удаляются связанные заявки на ремонт и события обслуживания.
    """
    if current_user.role != "admin":  # type: ignore[operator]
        raise HTTPException(status_code=403, detail="Только администратор может полностью удалять активы")
    
    try:
        asset = db.query(Asset).filter(Asset.id == asset_id).first()
        if not asset:
            raise HTTPException(status_code=404, detail="Asset not found")
        
        # Удаляем фотографии и связанные документы
        photos = db.query(AssetPhotoModel).filter(AssetPhotoModel.asset_id == asset_id).all()
        for photo in photos:
            doc = db.query(Document).filter(Document.id == photo.document_id).first()
            if doc:
                if os.path.exists(doc.file_path):  # type: ignore[arg-type]
                    os.remove(doc.file_path)  # type: ignore[arg-type]
                db.delete(doc)
            db.delete(photo)
        
        # Удаляем связанные заявки на ремонт
        from src.infrastructure.db.models.repair_request import RepairRequest
        db.query(RepairRequest).filter(RepairRequest.asset_id == asset_id).delete()
        
        # Удаляем связанные события обслуживания
        from src.infrastructure.db.models.maintenance_event import MaintenanceEvent
        db.query(MaintenanceEvent).filter(MaintenanceEvent.asset_id == asset_id).delete()
        
        # Удаляем сам актив
        db.delete(asset)
        db.commit()
        
        # Логирование в аудит
        try:
            audit_service = AuditService(db)
            audit_service.log_asset_delete(
                int(asset_id),  # type: ignore[arg-type]
                {"name": asset.name, "inventory_number": asset.inventory_number},
                user_id=int(current_user.id) if hasattr(current_user, 'id') and current_user.id else None,  # type: ignore[arg-type]
            )
        except Exception as e:
            logger.warning(f"Audit logging failed for asset delete: {e}")
        
        return {"message": "Asset permanently deleted", "deleted_id": asset_id}
        
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{asset_id}/restore")
async def restore_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Восстановить скрытый актив.
    """
    try:
        asset = db.query(Asset).filter(Asset.id == asset_id).first()
        if not asset:
            raise HTTPException(status_code=404, detail="Asset not found")
        
        asset.is_active = True  # type: ignore[assignment]
        asset.status = "active"  # type: ignore[assignment]
        asset.updated_at = datetime.now()  # type: ignore[assignment]
        db.commit()
        db.refresh(asset)
        
        return asset_to_dict(asset, db)
        
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{asset_id}/repair-history")
async def get_asset_repair_history(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Получить историю ремонтов для актива.
    Возвращает только одобренные, выполняемые и завершённые заявки.
    Для скрытых (списанных) активов доступно только администраторам.
    """
    try:
        asset = db.query(Asset).filter(Asset.id == asset_id).first()
        if not asset:
            raise HTTPException(status_code=404, detail="Asset not found")
        
        # Скрытые активы видны только администраторам
        if not asset.is_active and current_user.role != "admin":  # type: ignore[operator]
            raise HTTPException(status_code=403, detail="Актив скрыт. Доступно только администраторам")
        
        from src.infrastructure.db.models.repair_request import RepairRequest
        
        repairs = db.query(RepairRequest).options(
            joinedload(RepairRequest.creator),
            joinedload(RepairRequest.assignee)
        ).filter(
            RepairRequest.asset_id == asset_id,
            RepairRequest.status.in_(["approved", "in_progress", "completed"])
        ).order_by(RepairRequest.updated_at.desc()).all()
        
        def safe_str(val):
            if val is None:
                return None
            return str(val)
        
        def safe_isoformat(val):
            if val is None:
                return None
            if hasattr(val, 'isoformat') and callable(getattr(val, 'isoformat')):
                return val.isoformat()
            return str(val)
        
        def safe_decimal_to_float(val, default=0.0):
            if val is None:
                return default
            try:
                return float(val)
            except (TypeError, ValueError):
                return default
        
        items = []
        for r in repairs:
            items.append({
                "id": r.id,
                "asset_id": r.asset_id,
                "title": safe_str(r.title),
                "description": safe_str(r.description),
                "priority": r.priority.value if r.priority else "medium",  # type: ignore[operator]
                "status": r.status.value if r.status else "draft",  # type: ignore[operator]
                "created_by": r.created_by,
                "creator_name": safe_str(r.creator.username) if r.creator else None,
                "created_at": safe_isoformat(r.created_at),
                "assigned_to": r.assigned_to,
                "assigned_at": safe_isoformat(r.assigned_at),
                "actual_completion_date": safe_isoformat(r.actual_completion_date),
                "actual_cost": safe_decimal_to_float(r.actual_cost) if r.actual_cost else None,  # type: ignore[operator]
                "completion_notes": safe_str(r.completion_notes),
                "rejection_reason": safe_str(r.rejection_reason),
                "updated_at": safe_isoformat(r.updated_at),
                "assigned_to_name": safe_str(r.assignee.username) if r.assignee else None,
                "desired_completion_date": safe_isoformat(r.desired_completion_date),
                "deadline": safe_isoformat(r.deadline),
                "estimated_cost": safe_decimal_to_float(r.estimated_cost) if r.estimated_cost else None,  # type: ignore[operator]
            })
        
        return {
            "items": items,
            "total": len(items),
        }
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{asset_id}/photos")
async def get_asset_photos(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Получить все фотографии актива.
    """
    try:
        asset = db.query(Asset).filter(Asset.id == asset_id).first()
        if not asset:
            raise HTTPException(status_code=404, detail="Asset not found")
        
        photos = db.query(AssetPhotoModel).filter(
            AssetPhotoModel.asset_id == asset_id
        ).order_by(AssetPhotoModel.sort_order, AssetPhotoModel.uploaded_at.desc()).all()
        
        items = []
        for photo in photos:
            doc = db.query(Document).filter(Document.id == photo.document_id).first() if photo.document_id else None  # type: ignore[operator]
            items.append({
                "id": photo.id,
                "asset_id": photo.asset_id,
                "document_id": photo.document_id,
                "photo_url": f"/api/asset-photos/{photo.id}/download",
                "uploaded_by": photo.uploaded_by,
                "stage": photo.stage,
                "photo_category": photo.photo_category,
                "description": photo.description,
                "is_before": photo.is_before,
                "is_after": photo.is_after,
                "sort_order": photo.sort_order,
                "uploaded_at": photo.uploaded_at.isoformat() if photo.uploaded_at else None,  # type: ignore[operator]
                "filename": doc.filename if doc else None,
                "file_size": doc.file_size if doc else None,
                "mime_type": doc.mime_type if doc else None,
            })
        
        return {"items": items, "total": len(items)}
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{asset_id}/qr-image")
async def get_asset_qr_image(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Сгенерировать QR-код актива как PNG (локально, без внешних сервисов).

    QR содержит ссылку на страницу актива. Генерация на бэкенде убирает
    утечку инвентарных данных во сторонний сервис и зависимость от его доступности.
    """
    try:
        import qrcode
    except ImportError:
        raise HTTPException(
            status_code=500,
            detail="Библиотека qrcode не установлена. Выполните: pip install qrcode[pil]"
        )

    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Актив не найден")

    base_url = get_frontend_url(db) or "http://localhost:5173"
    qr_text = f"{base_url}/assets/{asset_id}"

    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=2,
    )
    qr.add_data(qr_text)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    return Response(
        content=buf.getvalue(),
        media_type="image/png",
        headers={
            "Content-Disposition": f'attachment; filename="asset_{asset_id}_qr.png"'
        },
    )