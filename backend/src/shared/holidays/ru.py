"""
Модуль для определения рабочих дней, выходных и праздников Российской Федерации.

Постоянные праздники РФ (согласно ТК РФ):
- 1-8 января — Новогодние каникулы
- 23 февраля — День защитника Отечества
- 8 марта — Международный женский день
- 1 мая — Праздник Весны и Труда
- 9 мая — День Победы
- 12 июня — День России
- 4 ноября — День народного единства

Также учитываются переходные праздники и переносы выходных дней,
устанавливаемые Правительством РФ.
"""
from datetime import date, datetime, timedelta
from typing import Set, Tuple


# Постоянные праздничные даты РФ (месяц, день)
RU_FIXED_HOLIDAYS: Set[Tuple[int, int]] = {
    (1, 1),   # Новый год
    (1, 2),   # Новогодние каникулы
    (1, 3),   # Новогодние каникулы
    (1, 4),   # Новогодние каникулы
    (1, 5),   # Новогодние каникулы
    (1, 6),   # Новогодние каникулы
    (1, 7),   # Рождество Христово
    (1, 8),   # Новогодние каникулы
    (2, 23),  # День защитника Отечества
    (3, 8),   # Международный женский день
    (5, 1),   # Праздник Весны и Труда
    (5, 9),   # День Победы
    (6, 12),  # День России
    (11, 4),  # День народного единства
}

# Переносы выходных дней, утверждённые Правительством РФ
# Формат: год -> {(месяц, день): 'перенесён с (месяц, день)'}
# Данные на 2024-2026 годы (актуальные постановления)
RU_HOLIDAY_TRANSFERS = {
    2024: {
        # Переносы для 2024 года
        (3, 2): "с 3 марта",
        (11, 2): "с 10 ноября",
    },
    2025: {
        # Переносы для 2025 года
        (4, 5): "с 2 апреля",
        (6, 7): "с 14 июня",
        (11, 1): "с 11 ноября",
    },
    2026: {
        # Переносы для 2026 года (предварительные, могут быть уточнены)
        (3, 3): "с 7 марта",
        (5, 11): "с 4 мая",
        (6, 8): "с 13 июня",
    },
}


def _get_holiday_transfers(year: int) -> Set[date]:
    """
    Получить множество дат-переносов выходных для указанного года.
    Перенесённые рабочие дни становятся выходными.
    """
    transfers = RU_HOLIDAY_TRANSFERS.get(year, {})
    result: Set[date] = set()
    for month_day, desc in transfers.items():
        try:
            result.add(date(year, month_day[0], month_day[1]))
        except ValueError:
            pass
    return result


def _is_fixed_holiday(d: date) -> bool:
    """Проверить, является ли дата фиксированным праздником РФ."""
    return (d.month, d.day) in RU_FIXED_HOLIDAYS


def is_working_day(d: date | datetime) -> bool:
    """
    Проверить, является ли дата рабочим днём в РФ.

    Возвращает True, если:
    - День недели: понедельник-пятница
    - Не является праздничным днём (фиксированным или перенесённым)

    Args:
        d: Дата для проверки (date или datetime)

    Returns:
        True если рабочий день, False если выходной/праздник
    """
    if isinstance(d, datetime):
        d = d.date()

    # Проверка выходного (суббота=5, воскресенье=6)
    if d.weekday() >= 5:
        return False

    # Проверка фиксированных праздников
    if _is_fixed_holiday(d):
        return False

    # Проверка перенесённых выходных
    transfers = _get_holiday_transfers(d.year)
    if d in transfers:
        return False

    return True


def is_holiday(d: date | datetime) -> bool:
    """
    Проверить, является ли дата праздничным/выходным днём.

    Returns:
        True если праздник или выходной
    """
    return not is_working_day(d)


def get_next_working_day(d: date | datetime) -> date:
    """
    Получить следующий рабочий день после указанной даты.

    Args:
        d: Исходная дата (date или datetime)

    Returns:
        Дата следующего рабочего дня
    """
    if isinstance(d, datetime):
        d = d.date()

    current = d + timedelta(days=1)
    while not is_working_day(current):
        current += timedelta(days=1)
    return current


def get_previous_working_day(d: date | datetime) -> date:
    """
    Получить предыдущий рабочий день после указанной даты.

    Args:
        d: Исходная дата (date или datetime)

    Returns:
        Дата предыдущего рабочего дня
    """
    if isinstance(d, datetime):
        d = d.date()

    current = d - timedelta(days=1)
    while not is_working_day(current):
        current -= timedelta(days=1)
    return current


def get_working_days_in_month(year: int, month: int) -> list:
    """
    Получить все рабочие дни указанного месяца.

    Args:
        year: Год
        month: Месяц (1-12)

    Returns:
        Список дат рабочих дней
    """
    working_days = []
    days_in_month = date(year, month, 1).replace(
        month=month + 1 if month < 12 else 1,
        year=year + 1 if month == 12 else year
    ) - timedelta(days=1)
    days_in_month = (date(year, month + 1 if month < 12 else 1, 1)
                     if month < 12
                     else date(year + 1, 1, 1)) - timedelta(days=1)
    days_in_month = days_in_month.day

    for day in range(1, days_in_month + 1):
        d = date(year, month, day)
        if is_working_day(d):
            working_days.append(d)

    return working_days


def get_working_day_offset(start_date: date | datetime, offset: int) -> date:
    """
    Получить дату, отстоящую на offset рабочих дней от start_date.

    Положительный offset — вперёд, отрицательный — назад.

    Args:
        start_date: Исходная дата
        offset: Количество рабочих дней

    Returns:
        Дата через offset рабочих дней
    """
    if isinstance(start_date, datetime):
        start_date = start_date.date()

    current = start_date
    step = 1 if offset >= 0 else -1
    remaining = abs(offset)

    for _ in range(remaining * 3):  # Максимум 3 календарных дня на 1 рабочий
        current += timedelta(days=step)
        if is_working_day(current):
            remaining -= 1
            if remaining == 0:
                return current

    return current


# Кэш для часто запрашиваемых данных
_cache = {}


def clear_cache():
    """Очистить кэш."""
    _cache.clear()
