# backend/src/presentation/http/routers/inventory_schedule.py
"""Расписание проверок — помещения, активы, безопасность, СИЗ, учения"""
import logging
from bisect import bisect_left
from calendar import monthrange
from datetime import datetime, timedelta, date
from typing import Dict, Optional, List

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import func

from src.infrastructure.db.init_db import get_db
from src.infrastructure.db.models.inventory_schedule import InventorySchedule, ReconciliationRecord
from src.infrastructure.db.models.inventory_check import InventoryCheck
from src.infrastructure.db.models.department import Room
from src.infrastructure.db.models.user import User
from src.presentation.http.dependencies.auth import get_current_user, get_current_admin
from src.shared.holidays import is_working_day, get_next_working_day

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/inventory-schedule", tags=["inventory-schedule"])

# ======================== Pydantic models ========================

class ScheduleCreate(BaseModel):
    name: str
    check_category: str = "room"
    check_type: str = "room"
    target_id: Optional[int] = None
    target_type: Optional[str] = "room"
    target_name: Optional[str] = None
    scheduled_date: str
    responsible_id: Optional[int] = None
    comment: str = ""

class ScheduleUpdate(BaseModel):
    scheduled_date: Optional[str] = None
    status: Optional[str] = None
    comment: Optional[str] = None
    responsible_id: Optional[int] = None


class ScheduleStatusUpdate(BaseModel):
    status: str  # completed, cancelled
    comment: str = ""

class ScheduleBulkUpdate(BaseModel):
    schedule_ids: List[int]
    new_date: str  # ISO format

class AutoGenerateRequest(BaseModel):
    category: str = "room"
    check_type: str = "room"
    target_type: str = "room"
    months: int = 6  # Распределять на N месяцев
    start_date: Optional[str] = None  # ISO format, по умолчанию сегодня
    max_events_per_day: int = 2  # Максимум событий на один рабочий день


class ScheduleDeleteRequest(BaseModel):
    schedule_ids: List[int]  # IDs для удаления

# Минимальный интервал между проверками (в месяцах) для каждого типа
# room = 0 означает равномерное распределение по всем рабочим дням (без интервала)
MIN_CHECK_INTERVALS = {
    "room": 0,                    # Помещения — равномерное по всем рабочим дням
    "flash_drive": 1,             # Флеш-накопители — раз в месяц
    "token": 1,                   # Электронные токены — раз в месяц
    "signature": 3,               # Электронные подписи (ЭЦП) — раз в квартал
    "seal_stamp": 2,              # Печати и штампы — раз в 2 месяца
    "vehicle": 1,                 # Автомобили — раз в месяц
    "fire_extinguisher": 3,       # Огнетушители — раз в квартал
    "ppe": 3,                     # СИЗ — раз в квартал
    "security_drill": 6,          # Учения по ИБ — раз в полгода
    "fire_safety": 6,             # Учения по пожарной безопасности — раз в полгода
    "employee_appearance": 3,     # Проверка внешнего вида — раз в квартал
}

CHECK_TYPE_LABELS = {
    "room": "Проверка помещения",
    "flash_drive": "Проверка флеш-накопителей",
    "token": "Проверка электронных токенов",
    "signature": "Проверка электронных подписей (ЭЦП)",
    "seal_stamp": "Проверка печатей и штампов",
    "vehicle": "Проверка автомобилей",
    "fire_extinguisher": "Проверка огнетушителей",
    "ppe": "Проверка СИЗ",
    "security_drill": "Учения по ИБ",
    "fire_safety": "Учения по пожарной безопасности",
    "employee_appearance": "Проверка внешнего вида сотрудников",
}

# Mapping category -> default check_type for auto-generation
AUTO_GEN_CATEGORIES = [
    {"id": "room", "name": "Помещения", "check_type": "room", "target_type": "room"},
    {"id": "flash_drive", "name": "Флеш-накопители", "check_type": "flash_drive", "target_type": "room", "min_interval_months": 1},
    {"id": "token", "name": "Электронные токены", "check_type": "token", "target_type": "room", "min_interval_months": 1},
    {"id": "signature", "name": "Электронные подписи (ЭЦП)", "check_type": "signature", "target_type": "room", "min_interval_months": 3},
    {"id": "seal_stamp", "name": "Печати и штампы", "check_type": "seal_stamp", "target_type": "room", "min_interval_months": 2},
    {"id": "fire_extinguisher", "name": "Огнетушители", "check_type": "fire_extinguisher", "target_type": "room", "min_interval_months": 3},
    {"id": "ppe", "name": "СИЗ", "check_type": "ppe", "target_type": "room", "min_interval_months": 3},
    {"id": "security_drill", "name": "Учения по ИБ", "check_type": "security_drill", "target_type": "room", "min_interval_months": 6},
    {"id": "fire_safety", "name": "Учения по пожарной безопасности", "check_type": "fire_safety", "target_type": "room", "min_interval_months": 6},
]

# ======================== Endpoints ========================

@router.get("/calendar")
async def get_calendar(
    month: Optional[int] = Query(None, description="Месяц (1-12)"),
    year: Optional[int] = Query(None, description="Год"),
    check_category: Optional[str] = Query(None, description="Фильтр по категории"),
    check_type: Optional[str] = Query(None, description="Фильтр по типу"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Получить календарь проверок (доступно всем авторизованным)"""
    query = db.query(InventorySchedule).filter(
        InventorySchedule.status.in_(["scheduled", "in_progress", "overdue"])
    )
    
    if check_category:
        query = query.filter(InventorySchedule.check_category == check_category)
    if check_type:
        query = query.filter(InventorySchedule.check_type == check_type)
    
    if month and year:
        start = datetime(year, month, 1)
        end = datetime(year + 1, 1, 1) if month == 12 else datetime(year, month + 1, 1)
        query = query.filter(
            InventorySchedule.scheduled_date >= start,
            InventorySchedule.scheduled_date < end,
        )
    elif month:
        current_year = datetime.now().year
        start = datetime(current_year, month, 1)
        end = datetime(current_year + 1, 1, 1) if month == 12 else datetime(current_year, month + 1, 1)
        query = query.filter(
            InventorySchedule.scheduled_date >= start,
            InventorySchedule.scheduled_date < end,
        )
    
    schedules = query.order_by(InventorySchedule.scheduled_date).all()
    
    # Группировка по датам
    calendar = {}
    for s in schedules:
        date_key = s.scheduled_date.strftime("%Y-%m-%d") if s.scheduled_date else "unknown"
        if date_key not in calendar:
            calendar[date_key] = []
        calendar[date_key].append({
            "id": s.id,
            "name": s.name,
            "check_category": s.check_category,
            "check_type": s.check_type,
            "target_type": s.target_type,
            "target_id": s.target_id,
            "target_name": s.target_name,
            "scheduled_date": s.scheduled_date.isoformat() if s.scheduled_date else None,
            "status": s.status,
            "responsible_id": s.responsible_id,
            "responsible_name": f"{s.responsible.full_name}" if s.responsible and s.responsible.full_name else (s.responsible.username if s.responsible else "Не назначен"),
            "comment": s.comment,
        })
    
    return {
        "calendar": calendar,
        "total": len(schedules),
    }


@router.get("/types")
async def get_check_types(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Получить список всех типов проверок"""
    return {
        "categories": [
            {"id": "room", "name": "Проверка помещений", "types": ["room"]},
            {"id": "it_assets", "name": "IT-активы", "types": ["flash_drive", "token", "signature"]},
            {"id": "security", "name": "Безопасность", "types": ["seal_stamp", "vehicle"]},
            {"id": "safety", "name": "Пожарная безопасность и СИЗ", "types": ["fire_extinguisher", "ppe"]},
            {"id": "training", "name": "Учения и проверки", "types": ["security_drill", "fire_safety", "employee_appearance"]},
        ],
        "type_labels": CHECK_TYPE_LABELS,
    }


@router.get("/holidays")
async def get_holidays(
    year: Optional[int] = Query(None, description="Год"),
    month: Optional[int] = Query(None, description="Месяц (1-12)"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Получить информацию о праздничных и выходных днях.
    
    Возвращает множество дат, которые являются праздниками или выходными в РФ.
    """
    from src.shared.holidays import (
        is_working_day,
        get_working_days_in_month,
        RU_FIXED_HOLIDAYS,
        _get_holiday_transfers,
    )
    
    if year is None:
        year = datetime.now().year
    
    result = {
        "year": year,
        "fixed_holidays": [
            {"month": m, "day": d, "name": _get_holiday_name(m, d)}
            for (m, d) in sorted(RU_FIXED_HOLIDAYS)
        ],
        "transferred_days": [],
    }
    
    transfers = _get_holiday_transfers(year)
    for d in sorted(transfers):
        result["transferred_days"].append({
            "year": d.year,
            "month": d.month,
            "day": d.day,
        })
    
    if month:
        working_days = get_working_days_in_month(year, month)
        all_days = []
        days_in_month = date(year, month, 1).replace(
            month=month + 1 if month < 12 else 1,
            year=year + 1 if month == 12 else year
        )
        days_count = (date(year, month + 1 if month < 12 else 1, 1)
                      if month < 12
                      else date(year + 1, 1, 1)) - timedelta(days=1)
        days_count = days_count.day
        
        for day in range(1, days_count + 1):
            d = date(year, month, day)
            all_days.append({
                "day": day,
                "is_working": is_working_day(d),
                "is_weekend": d.weekday() >= 5,
                "is_holiday": not is_working_day(d) and d.weekday() < 5,
            })
        
        result["working_days"] = [d.isoformat() for d in working_days]
        result["all_days"] = all_days
    
    return result


def _get_holiday_name(month: int, day: int) -> str:
    """Получить название праздника по месяцу и дню."""
    holiday_names = {
        (1, 1): "Новый год",
        (1, 2): "Новогодние каникулы",
        (1, 3): "Новогодние каникулы",
        (1, 4): "Новогодние каникулы",
        (1, 5): "Новогодние каникулы",
        (1, 6): "Новогодние каникулы",
        (1, 7): "Рождество Христово",
        (1, 8): "Новогодние каникулы",
        (2, 23): "День защитника Отечества",
        (3, 8): "Международный женский день",
        (5, 1): "Праздник Весны и Труда",
        (5, 9): "День Победы",
        (6, 12): "День России",
        (11, 4): "День народного единства",
    }
    return holiday_names.get((month, day), "Праздничный день")


@router.post("")
async def create_schedule(
    body: ScheduleCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """Создать расписание проверки (админ)"""
    try:
        sched_date = datetime.fromisoformat(body.scheduled_date.replace('Z', '+00:00').split('+')[0])
    except ValueError:
        raise HTTPException(status_code=400, detail="Неверный формат даты")
    
    new_schedule = InventorySchedule(
        name=body.name,
        check_category=body.check_category,
        check_type=body.check_type,
        target_id=body.target_id,
        target_type=body.target_type,
        target_name=body.target_name or "",
        scheduled_date=sched_date,
        responsible_id=body.responsible_id,
        comment=body.comment,
    )
    
    db.add(new_schedule)
    db.commit()
    db.refresh(new_schedule)
    
    return {
        "success": True,
        "id": new_schedule.id,
        "name": new_schedule.name,
        "scheduled_date": new_schedule.scheduled_date.isoformat(),
    }


@router.put("/{schedule_id}")
async def update_schedule(
    schedule_id: int,
    body: ScheduleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """Обновить расписание (сдвинуть дату, изменить статус)"""
    schedule = db.query(InventorySchedule).filter(
        InventorySchedule.id == schedule_id
    ).first()
    
    if not schedule:
        raise HTTPException(status_code=404, detail="Расписание не найдено")
    
    if body.scheduled_date:
        try:
            schedule.scheduled_date = datetime.fromisoformat(body.scheduled_date.replace('Z', '+00:00').split('+')[0])
        except ValueError:
            raise HTTPException(status_code=400, detail="Неверный формат даты")
    
    if body.status:
        schedule.status = body.status
    
    if body.comment is not None:
        schedule.comment = body.comment
    
    if body.responsible_id is not None:
        schedule.responsible_id = body.responsible_id
    
    db.commit()
    db.refresh(schedule)
    
    return {
        "success": True,
        "id": schedule.id,
        "scheduled_date": schedule.scheduled_date.isoformat(),
        "status": schedule.status,
    }


@router.put("/{schedule_id}/status")
async def update_schedule_status(
    schedule_id: int,
    body: ScheduleStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Изменить статус события (выполнено/отменено) — доступно всем"""
    schedule = db.query(InventorySchedule).filter(
        InventorySchedule.id == schedule_id
    ).first()
    
    if not schedule:
        raise HTTPException(status_code=404, detail="Расписание не найдено")
    
    if body.status not in ("completed", "cancelled"):
        raise HTTPException(status_code=400, detail="Допустимые статусы: completed, cancelled")
    
    schedule.status = body.status
    
    if body.comment:
        schedule.comment = body.comment
    
    if body.status == "completed":
        schedule.completed_date = datetime.now()
    
    db.commit()
    db.refresh(schedule)
    
    return {
        "success": True,
        "id": schedule.id,
        "status": schedule.status,
        "message": f"Статус изменён на '{STATUS_CONFIG.get(body.status, {}).get('label', body.status)}'",
    }


@router.post("/manual-create")
async def manual_create_schedule(
    body: ScheduleCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Ручное создание события в календаре — доступно всем авторизованным"""
    try:
        sched_date = datetime.fromisoformat(body.scheduled_date.replace('Z', '+00:00').split('+')[0])
    except ValueError:
        raise HTTPException(status_code=400, detail="Неверный формат даты")
    
    new_schedule = InventorySchedule(
        name=body.name,
        check_category=body.check_category,
        check_type=body.check_type,
        target_id=body.target_id,
        target_type=body.target_type,
        target_name=body.target_name,
        scheduled_date=sched_date,
        status="scheduled",
        comment=f"Вручную создано {datetime.now().strftime('%Y-%m-%d')}",
    )
    
    db.add(new_schedule)
    db.commit()
    db.refresh(new_schedule)
    
    return {
        "success": True,
        "id": new_schedule.id,
        "name": new_schedule.name,
        "scheduled_date": new_schedule.scheduled_date.isoformat(),
    }


@router.post("/bulk-update")
async def bulk_update_schedules(
    body: ScheduleBulkUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """Массово обновить даты проверок (админ)"""
    try:
        new_date = datetime.fromisoformat(body.new_date.replace('Z', '+00:00').split('+')[0])
    except ValueError:
        raise HTTPException(status_code=400, detail="Неверный формат даты")
    
    updated = 0
    for sched_id in body.schedule_ids:
        schedule = db.query(InventorySchedule).filter(
            InventorySchedule.id == sched_id
        ).first()
        if schedule and schedule.status == "scheduled":
            schedule.scheduled_date = new_date
            updated += 1
    
    db.commit()
    
    return {
        "success": True,
        "updated_count": updated,
        "message": f"Обновлено {updated} проверок",
    }


@router.get("/auto-generate-categories")
async def get_auto_generate_categories(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """Получить список категорий для автогенерации (только админ)"""
    return {"categories": AUTO_GEN_CATEGORIES}


class AutoGenerateAllRequest(BaseModel):
    months: int = 6  # Распределять на N месяцев
    start_date: Optional[str] = None  # ISO format, по умолчанию сегодня
    max_events_per_day: int = 2  # Максимум событий на один рабочий день


# ======================== Автогенерация: вспомогательные функции ========================


def _add_months(d: date, months: int) -> date:
    """Прибавляет месяцы к дате, ограничивая день длиной целевого месяца."""
    total = d.year * 12 + (d.month - 1) + months
    year, month = divmod(total, 12)
    month += 1
    return date(year, month, min(d.day, monthrange(year, month)[1]))


def _working_days(start: datetime, end: datetime) -> List[date]:
    """Все рабочие дни РФ в диапазоне [start; end]."""
    days: List[date] = []
    cur = start.date() if isinstance(start, datetime) else start
    last = end.date() if isinstance(end, datetime) else end
    while cur <= last:
        if is_working_day(cur):
            days.append(cur)
        cur += timedelta(days=1)
    return days


def _horizon_end(start: datetime, months: int) -> datetime:
    """Конец горизонта планирования: ровно через months календарных месяцев."""
    return datetime.combine(_add_months(start.date(), months), datetime.min.time())


def _loads_by_day(schedules: list) -> tuple[Dict[date, int], Dict[date, int], Dict[date, int]]:
    """Общая загрузка + по room / non-room."""
    total: Dict[date, int] = {}
    room: Dict[date, int] = {}
    other: Dict[date, int] = {}
    for s in schedules:
        if not s.scheduled_date:
            continue
        d = s.scheduled_date.date() if hasattr(s.scheduled_date, "date") else s.scheduled_date
        total[d] = total.get(d, 0) + 1
        if s.check_type == "room":
            room[d] = room.get(d, 0) + 1
        else:
            other[d] = other.get(d, 0) + 1
    return total, room, other


def _check_name(check_type: str, target_name: str) -> str:
    if check_type == "room":
        return f"Инвентаризация: {target_name}"
    return f"{CHECK_TYPE_LABELS.get(check_type, 'Проверка')}: {target_name}"


def _place_events(
    *,
    db: Session,
    check_type: str,
    category_id: str,
    target_type: str,
    targets: List[dict],
    working_days: List[date],
    total_load: Dict[date, int],
    type_load: Dict[date, int],
    max_events_per_day: int,
    max_type_per_day: int,
    min_interval_months: int,
    months: int,
) -> int:
    """
    Единый расстановщик проверок одного типа.

    Правила:
      1. Не больше max_events_per_day проверок в день (все типы)
         и не больше max_type_per_day одного типа в день.
      2. Интервал — «не чаще чем»: следующая проверка ставится не раньше,
         чем через min_interval_months после предыдущей этого типа.
      3. Если ближайший день уже занят (другим типом) — берётся следующий
         свободный рабочий день, тем самым снижая нагрузку.
      4. Для типов без интервала (room) события растягиваются по горизонту
         с целевым шагом spread_step.
    """
    if not working_days or not targets:
        return 0

    # Сколько событий этого типа нужно за горизонт
    occurrences = max(1, months // min_interval_months) if min_interval_months > 0 else 1
    plan = [t for _ in range(occurrences) for t in targets]
    total_events = len(plan)

    # Шаг растягивания для типов без интервала (помещения)
    spread_step = max(1, len(working_days) // total_events) if min_interval_months == 0 else 0

    created = 0
    scan_from = 0
    last_placed: Optional[date] = None

    for target in plan:
        # Определяем самую раннюю дату для этого события
        if last_placed is None:
            earliest: Optional[date] = None
        elif min_interval_months > 0:
            earliest = _add_months(last_placed, min_interval_months)
        else:
            earliest = last_placed + timedelta(days=spread_step)

        # Начинаем поиск с текущего указателя + от earliest
        start_idx = scan_from
        if earliest is not None:
            start_idx = max(start_idx, bisect_left(working_days, earliest))

        chosen_idx: Optional[int] = None
        for idx in range(start_idx, len(working_days)):
            day = working_days[idx]
            if total_load.get(day, 0) >= max_events_per_day:
                continue
            if type_load.get(day, 0) >= max_type_per_day:
                continue
            chosen_idx = idx
            break

        if chosen_idx is None:
            logger.warning(
                f"Не удалось разместить '{check_type}' ({target['name']}): "
                f"нет свободных дней после {earliest or working_days[0]} "
                f"(лимит {max_events_per_day} событий/день)"
            )
            break

        day = working_days[chosen_idx]
        db.add(InventorySchedule(
            name=_check_name(check_type, target["name"]),
            check_category=category_id,
            check_type=check_type,
            target_id=target["id"],
            target_type=target_type,
            target_name=target["name"],
            frequency="semi_annual",
            scheduled_date=datetime.combine(day, datetime.min.time()),
            status="scheduled",
            comment=(
                f"Автоматически сгенерировано {datetime.now().strftime('%Y-%m-%d')}"
                + (f" | Не чаще 1 раза в {min_interval_months} мес." if min_interval_months > 0 else "")
            ),
        ))
        total_load[day] = total_load.get(day, 0) + 1
        type_load[day] = type_load.get(day, 0) + 1
        last_placed = day
        scan_from = chosen_idx + 1
        created += 1

    return created


def _generate_single_type(
    check_type: str,
    category_id: str,
    db: Session,
    start_date: datetime,
    end_date: datetime,
    months: int,
    max_events_per_day: int = 2,
):
    """Генерация расписания для одного типа (синхронная)."""
    targets = []
    if check_type == "room":
        rooms = db.query(Room).filter(Room.is_active == True).all()
        targets = [{"id": r.id, "name": r.name, "type": "room"} for r in rooms]
    else:
        targets = [{"id": None, "name": CHECK_TYPE_LABELS.get(check_type, check_type), "type": "global"}]

    if not targets:
        return {"check_type": check_type, "created_count": 0, "target_count": 0}

    working_days = _working_days(start_date, end_date)
    if not working_days:
        return {"check_type": check_type, "created_count": 0, "target_count": 0, "error": "Нет рабочих дней"}

    # Загрузка дня: все типы конкурируют за общие слоты (max_events_per_day),
    # но каждый тип ограничен одним слотом в день
    existing_in_range = db.query(InventorySchedule).filter(
        InventorySchedule.scheduled_date >= start_date,
        InventorySchedule.scheduled_date <= end_date,
    ).all()
    total_load, room_load, other_load = _loads_by_day(existing_in_range)

    max_type_per_day = 1
    type_load = room_load if check_type == "room" else other_load

    min_interval_months = MIN_CHECK_INTERVALS.get(check_type, 1)

    created_count = _place_events(
        db=db,
        check_type=check_type,
        category_id=category_id,
        target_type="room",
        targets=targets,
        working_days=working_days,
        total_load=total_load,
        type_load=type_load,
        max_events_per_day=max_events_per_day,
        max_type_per_day=max_type_per_day,
        min_interval_months=min_interval_months,
        months=months,
    )

    return {"check_type": check_type, "created_count": created_count, "target_count": len(targets)}


@router.post("/auto-generate-all")
async def auto_generate_all(
    body: AutoGenerateAllRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """
    Автогенерация всех типов проверок за один раз.
    """
    # Парсим дату
    if body.start_date:
        try:
            start_date = datetime.fromisoformat(body.start_date.replace('Z', '+00:00').split('+')[0])
        except ValueError:
            raise HTTPException(status_code=400, detail="Неверный формат даты")
    else:
        start_date = datetime.now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    end_date = _horizon_end(start_date, body.months)

    results = []
    total_created = 0

    for cat in AUTO_GEN_CATEGORIES:
        check_type = cat["check_type"]
        category_id = cat["id"]

        # Удаляем старые генерации этого типа
        existing = db.query(InventorySchedule).filter(
            InventorySchedule.check_type == check_type,
        ).all()
        for ex in existing:
            db.delete(ex)

        # Генерируем синхронно
        result = _generate_single_type(
            check_type=check_type,
            category_id=category_id,
            db=db,
            start_date=start_date,
            end_date=end_date,
            months=body.months,
            max_events_per_day=body.max_events_per_day,
        )
        results.append(result)
        total_created += result["created_count"]

        # Важно: коммитим после каждого типа, чтобы база видела добавленные события
        # для корректного расчёта max_per_day при следующем типе
        db.commit()

    return {
        "success": True,
        "total_created": total_created,
        "categories": results,
        "message": f"Создано {total_created} проверок для {len(results)} категорий на {body.months} месяцев",
    }


@router.post("/auto-generate")
async def auto_generate_schedule(
    body: AutoGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """
    Автоматически сгенерировать график проверок на N месяцев.

    Логика:
    - Для room: берёт все помещения и распределяет равномерно по горизонту
    - Для остальных типов: ставит нужное число проверок (горизонт / интервал)
    - Интервал понимается как «не чаще чем»: если ближайший рабочий день уже
      занят проверкой другого типа, берётся следующий свободный день
    - Учитываются рабочие дни РФ (выходные и праздники исключаются)
    - Не больше body.max_events_per_day событий на один день (по умолчанию 2)
    """
    # Парсим даты
    if body.start_date:
        try:
            start_date = datetime.fromisoformat(body.start_date.replace('Z', '+00:00').split('+')[0])
        except ValueError:
            raise HTTPException(status_code=400, detail="Неверный формат даты начала")
    else:
        start_date = datetime.now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    
    end_date = _horizon_end(start_date, body.months)
    
    # Определяем целевые объекты
    targets = []
    
    if body.check_type == "room":
        # Помещения — по одному событию на помещение
        rooms = db.query(Room).filter(Room.is_active == True).all()
        targets = [
            {"id": r.id, "name": r.name, "type": "room"}
            for r in rooms
        ]
    else:
        # Остальные типы — проверка типа в целом, без привязки к помещениям
        targets = [
            {"id": None, "name": CHECK_TYPE_LABELS.get(body.check_type, body.check_type), "type": "global"}
        ]
    
    if not targets:
        raise HTTPException(status_code=400, detail="Нет объектов для проверки")
    
    # Удаляем старые генерации этого типа
    existing = db.query(InventorySchedule).filter(
        InventorySchedule.check_type == body.check_type,
        InventorySchedule.scheduled_date >= start_date,
    ).all()
    
    if existing:
        for ex in existing:
            db.delete(ex)
        db.commit()
    
    working_days = _working_days(start_date, end_date)
    
    if not working_days:
        raise HTTPException(status_code=400, detail="Рабочие дни в указанном диапазоне не найдены")
    
    min_interval_months = MIN_CHECK_INTERVALS.get(body.check_type, 1)
    
    # Загрузка дней по всем типам — чтобы не ставить лишнего в занятый день
    existing_in_range = db.query(InventorySchedule).filter(
        InventorySchedule.scheduled_date >= start_date,
        InventorySchedule.scheduled_date <= end_date,
    ).all()
    total_load, room_load, other_load = _loads_by_day(existing_in_range)
    
    max_per_day = body.max_events_per_day
    # Для room не больше одного помещения в день, для периодических типов —
    # не больше одной проверки типа в день
    max_type_per_day = 1
    type_load = room_load if body.check_type == "room" else other_load
    
    created_count = _place_events(
        db=db,
        check_type=body.check_type,
        category_id=body.category,
        target_type=body.target_type,
        targets=targets,
        working_days=working_days,
        total_load=total_load,
        type_load=type_load,
        max_events_per_day=max_per_day,
        max_type_per_day=max_type_per_day,
        min_interval_months=min_interval_months,
        months=body.months,
    )
    
    db.commit()
    
    return {
        "success": True,
        "created_count": created_count,
        "target_count": len(targets),
        "remaining_targets": max(0, len(targets) - created_count),
        "months": body.months,
        "message": f"Создано {created_count} проверок на {body.months} месяцев",
    }


@router.post("/{schedule_id}/start")
async def start_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """Начать проверку по расписанию"""
    schedule = db.query(InventorySchedule).filter(
        InventorySchedule.id == schedule_id,
        InventorySchedule.status == "scheduled"
    ).first()
    
    if not schedule:
        raise HTTPException(status_code=404, detail="Расписание не найдено или уже начато")
    
    schedule.status = "in_progress"
    
    # Создаём инвентаризацию
    inv_check = InventoryCheck(
        name=schedule.name,
        check_date=datetime.now(),
        check_type=schedule.check_type,
        scope_name=schedule.target_name or "",
        status="in_progress",
        total_checked=0,
        found=0,
        missing=0,
        started_at=datetime.now(),
        department_id=schedule.target_id if schedule.target_type == "room" else None,
        creator_id=current_user.id,
        responsible_id=schedule.responsible_id,
    )
    
    db.add(inv_check)
    schedule.inventory_check_id = inv_check.id
    db.commit()
    db.refresh(schedule)
    
    return {
        "success": True,
        "schedule_id": schedule.id,
        "inventory_check_id": inv_check.id,
        "message": f"Проверка '{schedule.name}' начата",
    }


@router.post("/{schedule_id}/complete")
async def complete_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """Завершить проверку по расписанию"""
    schedule = db.query(InventorySchedule).filter(
        InventorySchedule.id == schedule_id,
        InventorySchedule.status == "in_progress"
    ).first()
    
    if not schedule:
        raise HTTPException(status_code=404, detail="Расписание не найдено или не начато")
    
    schedule.status = "completed"
    schedule.completed_date = datetime.now()
    
    db.commit()
    
    return {
        "success": True,
        "message": f"Проверка '{schedule.name}' завершена",
        "completed_date": schedule.completed_date.isoformat(),
    }


@router.get("/upcoming")
async def get_upcoming(
    days_ahead: int = Query(7, description="Дней вперёд"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Получить предстоящие проверки"""
    today = datetime.now()
    future = today + timedelta(days=days_ahead)
    
    schedules = db.query(InventorySchedule).filter(
        InventorySchedule.status == "scheduled",
        InventorySchedule.scheduled_date >= today,
        InventorySchedule.scheduled_date <= future,
    ).order_by(InventorySchedule.scheduled_date).all()
    
    return {
        "upcoming": [
            {
                "id": s.id,
                "name": s.name,
                "target_name": s.target_name,
                "scheduled_date": s.scheduled_date.isoformat() if s.scheduled_date else None,
                "days_until": max(0, (s.scheduled_date - today).days),
                "responsible_id": s.responsible_id,
            }
            for s in schedules
        ],
        "total": len(schedules),
    }


@router.get("/stats")
async def get_schedule_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """Статистика расписаний"""
    total_scheduled = db.query(func.count(InventorySchedule.id)).filter(
        InventorySchedule.status == "scheduled"
    ).scalar() or 0
    
    total_in_progress = db.query(func.count(InventorySchedule.id)).filter(
        InventorySchedule.status == "in_progress"
    ).scalar() or 0
    
    total_completed = db.query(func.count(InventorySchedule.id)).filter(
        InventorySchedule.status == "completed"
    ).scalar() or 0
    
    total_overdue = db.query(func.count(InventorySchedule.id)).filter(
        InventorySchedule.status == "overdue"
    ).scalar() or 0
    
    # Проверка покрытия помещений за 6 месяцев
    six_months_ago = datetime.now() - timedelta(days=180)
    checked_rooms = db.query(func.count(func.distinct(InventorySchedule.target_id))).filter(
        InventorySchedule.status == "completed",
        InventorySchedule.target_type == "room",
        InventorySchedule.completed_date >= six_months_ago,
    ).scalar() or 0
    
    total_rooms = db.query(func.count(Room.id)).filter(Room.is_active == True).scalar() or 0
    
    return {
        "scheduled": total_scheduled,
        "in_progress": total_in_progress,
        "completed": total_completed,
        "overdue": total_overdue,
        "rooms_checked_last_6_months": checked_rooms,
        "total_rooms": total_rooms,
        "coverage_percent": round(checked_rooms / total_rooms * 100, 1) if total_rooms > 0 else 0,
    }


@router.delete("")
async def reset_calendar(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """
    Сбросить все события календаря (админ).
    Удаляет все расписания со статусами scheduled, in_progress, overdue.
    Не удаляет completed и cancelled.
    """
    deleted = db.query(InventorySchedule).filter(
        InventorySchedule.status.in_(["scheduled", "in_progress", "overdue"])
    ).delete(synchronize_session="fetch")
    
    db.commit()
    
    return {
        "success": True,
        "deleted_count": deleted,
        "message": f"Удалено {deleted} событий календаря",
    }


@router.delete("/{schedule_id}")
async def delete_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """Удалить одно событие расписания (админ)"""
    schedule = db.query(InventorySchedule).filter(
        InventorySchedule.id == schedule_id
    ).first()
    
    if not schedule:
        raise HTTPException(status_code=404, detail="Расписание не найдено")
    
    # Если есть связанная инвентаризация, не удаляем
    if schedule.inventory_check_id:
        raise HTTPException(
            status_code=400,
            detail="Нельзя удалить событие с начатой инвентаризацией. Сначала завершите или отмените проверку."
        )
    
    db.delete(schedule)
    db.commit()
    
    return {
        "success": True,
        "message": f"Событие '{schedule.name}' удалено",
    }


@router.post("/bulk-delete")
async def bulk_delete_schedules(
    body: ScheduleDeleteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """Массово удалить события расписания (админ)"""
    deleted = 0
    for sched_id in body.schedule_ids:
        schedule = db.query(InventorySchedule).filter(
            InventorySchedule.id == sched_id
        ).first()
        if schedule and not schedule.inventory_check_id:
            db.delete(schedule)
            deleted += 1
    
    db.commit()
    
    return {
        "success": True,
        "deleted_count": deleted,
        "message": f"Удалено {deleted} событий",
    }
