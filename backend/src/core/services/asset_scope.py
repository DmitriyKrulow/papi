# backend/src/core/services/asset_scope.py
"""Область видимости активов для не-администраторов.

Актив считается закреплённым за пользователем, если выполнено хотя бы одно
условие:
  * актив привязан к сотруднику, который связан с учётной записью
    (employees.user_id == users.id);
  * в поле assets.responsible_person указано ФИО пользователя или ФИО
    связанного с ним сотрудника.

Для администратора область видимости не ограничивается.
"""
from dataclasses import dataclass, field
from typing import List

from sqlalchemy import false, or_
from sqlalchemy.orm import Query, Session

from src.infrastructure.db.models.asset import Asset
from src.infrastructure.db.models.employee import Employee
from src.infrastructure.db.models.user import User


@dataclass
class AssetScope:
    """Область видимости активов пользователя."""

    is_admin: bool = False
    employee_ids: List[int] = field(default_factory=list)
    responsible_names: List[str] = field(default_factory=list)

    @property
    def is_limited(self) -> bool:
        """Ограничена ли область видимости (не администратор)."""
        return not self.is_admin

    def has_bindings(self) -> bool:
        """Есть ли у пользователя хотя бы одна привязка имущества."""
        return bool(self.employee_ids or self.responsible_names)


def _normalize_name(value: str | None) -> str:
    """Нормализация ФИО: схлопываем пробелы и убираем крайние."""
    return " ".join((value or "").split())


def build_employee_full_name(employee: Employee) -> str:
    """Собрать ФИО сотрудника в порядке фамилия имя отчество."""
    return _normalize_name(
        " ".join(
            part
            for part in (
                employee.last_name,
                employee.first_name,
                employee.middle_name,
            )
            if part
        )
    )


def get_asset_scope(db: Session, user: User | None) -> AssetScope:
    """Построить область видимости активов для пользователя.

    Учитываются два способа привязки:
    1. Employee.user_id == user.id  (старый способ, обратная связь)
    2. User.linked_employee_id       (новый способ, прямая связь)
    """
    if user is None:
        return AssetScope(is_admin=False)

    if (getattr(user, "role", None) or "").lower() == "admin":
        return AssetScope(is_admin=True)

    # 1. Сотрудники, связанные через Employee.user_id (обратная связь)
    employees = (
        db.query(Employee)
        .filter(Employee.user_id == user.id)
        .all()
    )

    # 2. Сотрудник, привязанный напрямую через User.linked_employee_id
    linked_emp_ids = []
    if getattr(user, "linked_employee_id", None):
        linked_emp = db.query(Employee).filter(Employee.id == user.linked_employee_id).first()
        if linked_emp:
            linked_emp_ids = [linked_emp.id]

    # Объединяем employee_ids из обоих источников
    employee_ids = [e.id for e in employees]
    for eid in linked_emp_ids:
        if eid not in employee_ids:
            employee_ids.append(eid)

    names = set()
    full_name = _normalize_name(getattr(user, "full_name", None))
    if full_name:
        names.add(full_name)
    for employee in employees:
        employee_name = build_employee_full_name(employee)
        if employee_name:
            names.add(employee_name)
    if linked_emp_ids:
        linked_emp = db.query(Employee).filter(Employee.id == linked_emp_ids[0]).first()
        if linked_emp:
            employee_name = build_employee_full_name(linked_emp)
            if employee_name:
                names.add(employee_name)

    return AssetScope(
        is_admin=False,
        employee_ids=employee_ids,
        responsible_names=sorted(names),
    )


def apply_asset_scope(query: Query, scope: AssetScope) -> Query:
    """Применить фильтр области видимости к запросу активов.

    Если у не-администратора нет привязок, вернётся пустой набор.
    """
    if scope.is_admin:
        return query

    conditions = []
    if scope.employee_ids:
        conditions.append(Asset.employee_id.in_(scope.employee_ids))
    if scope.responsible_names:
        conditions.append(Asset.responsible_person.in_(scope.responsible_names))

    if not conditions:
        return query.filter(false())

    return query.filter(or_(*conditions))


def asset_is_visible(db: Session, asset: Asset, user: User | None) -> bool:
    """Проверить, виден ли конкретный актив пользователю."""
    scope = get_asset_scope(db, user)
    if scope.is_admin:
        return True

    if asset.employee_id and asset.employee_id in scope.employee_ids:
        return True

    responsible = _normalize_name(getattr(asset, "responsible_person", None))
    return bool(responsible) and responsible in scope.responsible_names


def get_material_responsible_user(db: Session, asset: Asset) -> User | None:
    """Найти материально ответственного пользователя для актива.

    Используется для подтверждения найденного имущества: подтверждение
    доступно администратору или работнику, за которым закреплён актив.
    """
    if asset.employee_id:
        employee = db.query(Employee).filter(Employee.id == asset.employee_id).first()
        if employee and employee.user_id:
            user = db.query(User).filter(User.id == employee.user_id).first()
            if user:
                return user

    responsible = _normalize_name(getattr(asset, "responsible_person", None))
    if responsible:
        user = db.query(User).filter(User.full_name == responsible).first()
        if user:
            return user

    return None


def can_confirm_asset(db: Session, asset: Asset, user: User | None) -> bool:
    """Может ли пользователь подтвердить найденный актив."""
    if user is None:
        return False
    if (getattr(user, "role", None) or "").lower() == "admin":
        return True
    responsible = get_material_responsible_user(db, asset)
    return responsible is not None and responsible.id == user.id