# backend/src/presentation/http/routers/admin_import.py
"""
API endpoints для импорта/экспорта активов из Excel-шаблона.
Шаблон содержит:
- Лист 1: Активы (данные из БД для заполнения)
- Лист 2: Пользователи (ответственные за хранение)
- Лист 3: Сотрудники (кому вручено имущество)
- Лист 4: Помещения (название, этаж, здание, отдел)
"""
import logging
import json
from io import BytesIO
from datetime import datetime
from typing import Optional, List, Dict, Any

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from openpyxl import load_workbook, Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from openpyxl.utils import get_column_letter
from sqlalchemy.orm import Session

from src.infrastructure.db.init_db import get_db
from src.infrastructure.db.models.asset import Asset
from src.infrastructure.db.models.department import Room, Department
from src.infrastructure.db.models.employee import Employee
from src.infrastructure.db.models.user import User
from src.presentation.http.dependencies.auth import get_current_admin

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/admin/assets-import", tags=["admin-assets-import"])


def _norm(value) -> str:
    """Нормализует значение для нечувствительного к регистру сравнения."""
    return str(value).strip().lower() if value is not None else ''


def _build_location_address(name, floor, building, department) -> str:
    """
    Собирает location_address из 4 компонентов помещения:
    Название + Этаж + Здание + Отдел.

    Пустые компоненты пропускаются, непустые склеиваются через " - ".
    """
    parts: List[str] = []
    for value in (name, floor, building, department):
        text = str(value).strip() if value is not None else ''
        if text:
            parts.append(text)
    return " - ".join(parts)


def _room_location_address(room: Room) -> str:
    """
    Собирает location_address из данных помещения в БД, чтобы итоговое
    значение актива всегда соответствовало существующему помещению
    (название, этаж, здание, отдел), а не тексту из Excel.
    """
    dept_name = room.department.name if room.department else ''
    return _build_location_address(room.name, room.floor, room.building, dept_name)


def _resolve_room(candidates: List[Room], floor, building, department) -> Optional[Room]:
    """
    Из нескольких помещений с подходящим названием выбирает наиболее
    точное по совпадению отдела, затем этажа, затем здания.
    Использует значения из Excel только как подсказки для выбора.
    """
    if not candidates:
        return None
    if len(candidates) == 1:
        return candidates[0]

    def score(room: Room) -> int:
        s = 0
        dept_name = room.department.name if room.department else ''
        if department and _norm(department) == _norm(dept_name):
            s += 3
        if floor and _norm(floor) == _norm(room.floor):
            s += 2
        if building and _norm(building) == _norm(room.building):
            s += 1
        return s

    return max(candidates, key=score)


def _build_room_indexes(rooms: List[Room]):
    """
    Строит индексы помещений для быстрого поиска:
    по нормализованному названию и по полному адресу
    (Название - Этаж - Здание - Отдел).
    """
    by_name: Dict[str, List[Room]] = {}
    by_address: Dict[str, List[Room]] = {}
    for room in rooms:
        if room.name:
            by_name.setdefault(_norm(room.name), []).append(room)
        full_address = _room_location_address(room)
        if full_address:
            by_address.setdefault(_norm(full_address), []).append(room)
    return by_name, by_address


def _find_asset_room(
    asset: Asset,
    by_name: Dict[str, List[Room]],
    by_address: Dict[str, List[Room]],
) -> Optional[Room]:
    """
    Определяет помещение актива для заполнения шаблона.
    Сначала используется прямая связь (room_id), затем адрес размещения
    (location_address) сопоставляется с помещениями из БД, чтобы в шаблоне
    все 4 столбца (Название, Этаж, Здание, Отдел) были заполнены.
    """
    room = asset.assigned_room
    if room is not None:
        return room

    address = (asset.location_address or '').strip()
    if not address:
        return None

    norm_address = _norm(address)

    # 1. Точное совпадение полного адреса помещения
    if norm_address in by_address:
        return by_address[norm_address][0]

    # 2. Точное совпадение названия помещения
    if norm_address in by_name:
        return by_name[norm_address][0]

    # 3. Адрес начинается с названия помещения ("Название - Этаж - ...")
    for name, rooms in by_name.items():
        if name and (
            norm_address.startswith(name + ' - ')
            or norm_address.startswith(name + '-')
            or norm_address.startswith(name + ' ')
        ):
            return rooms[0]

    # 4. Частичное совпадение по названию
    for name, rooms in by_name.items():
        if name and name in norm_address:
            return rooms[0]

    # 5. По первому слову адреса
    words = address.split()
    if words:
        first_word = _norm(words[0])
        for name, rooms in by_name.items():
            if name and first_word in name:
                return rooms[0]

    return None


# ======================================================================
# Стили для Excel
# ======================================================================

def _apply_styles(ws, data_rows: int) -> None:
    """Применяет стили к листу Excel"""
    header_font = Font(name='Calibri', bold=True, size=11, color='FFFFFF')
    header_fill = PatternFill(start_color='4472C4', end_color='4472C4', fill_type='solid')
    header_alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
    cell_alignment = Alignment(vertical='center', wrap_text=True)
    thin_border = Border(
        left=Side(style='thin'),
        right=Side(style='thin'),
        top=Side(style='thin'),
        bottom=Side(style='thin')
    )

    # Заголовки
    for col_idx in range(1, ws.max_column + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_alignment
        cell.border = thin_border

    # Данные
    for row_idx in range(2, data_rows + 2):
        for col_idx in range(1, ws.max_column + 1):
            cell = ws.cell(row=row_idx, column=col_idx)
            cell.border = thin_border
            cell.alignment = cell_alignment


# ======================================================================
# Экспорт шаблона
# ======================================================================

@router.get("/template")
async def download_import_template(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """
    Скачивание Excel-шаблона для импорта данных активов.
    Шаблон содержит 4 листа:
    1. Активы — данные из БД для заполнения
    2. Пользователи — список пользователей системы (ответственные)
    3. Сотрудники — список сотрудников (кому вручено имущество)
    4. Помещения — список комнат из БД
    """
    try:
        wb = Workbook()

        # Помещения из БД нужны и для заполнения листа "Активы", и для листа "Помещения"
        rooms = db.query(Room).filter(
            Room.is_active == True
        ).order_by(Room.name).all()
        rooms_by_name, rooms_by_address = _build_room_indexes(rooms)

        # ==================== Лист 1: Активы ====================
        ws_assets = wb.active
        if ws_assets is not None:
            ws_assets.title = "Активы"

            headers = [
                'Инв. номер', 'Название актива', 'Ответственный за хранение', 'Сотрудник (вручено)',
                'Помещение: Название', 'Помещение: Этаж', 'Помещение: Здание', 'Помещение: Отдел',
                'Описание'
            ]

            for col_idx, header in enumerate(headers, 1):
                cell = ws_assets.cell(row=1, column=col_idx, value=header)

            # Получаем все активы из БД
            assets = db.query(Asset).filter(
                Asset.is_active == True
            ).order_by(Asset.inventory_number).all()

            row_idx = 2
            for asset in assets:
                ws_assets.cell(row=row_idx, column=1, value=asset.inventory_number or '')
                ws_assets.cell(row=row_idx, column=2, value=asset.name or '')
                ws_assets.cell(row=row_idx, column=3, value=asset.responsible_person or '')
                ws_assets.cell(row=row_idx, column=4, value='')  # Сотрудник (вручено) - заполнить

                # Помещение - разбито на 4 столбца. Определяем помещение актива
                # по room_id или по адресу размещения, чтобы все столбцы были заполнены
                # значениями из списка помещений.
                room = _find_asset_room(asset, rooms_by_name, rooms_by_address)
                if room is not None:
                    dept_name = room.department.name if room.department else ''
                    room_name_value = room.name or ''
                    room_floor_value = room.floor or ''
                    room_building_value = room.building or ''
                    room_department_value = dept_name or ''
                else:
                    room_name_value = ''
                    room_floor_value = ''
                    room_building_value = ''
                    room_department_value = ''

                ws_assets.cell(row=row_idx, column=5, value=room_name_value)  # Название
                ws_assets.cell(row=row_idx, column=6, value=room_floor_value)  # Этаж
                ws_assets.cell(row=row_idx, column=7, value=room_building_value)  # Здание
                ws_assets.cell(row=row_idx, column=8, value=room_department_value)  # Отдел
                ws_assets.cell(row=row_idx, column=9, value=asset.description or '')  # Описание
                row_idx += 1

            # Автоширина столбцов
            for col_idx in range(1, len(headers) + 1):
                max_length = len(str(headers[col_idx - 1]))
                ws_assets.column_dimensions[get_column_letter(col_idx)].width = max(max_length + 5, 25)

            # Столбец "Описание" — шире, так как содержит произвольный текст
            ws_assets.column_dimensions[get_column_letter(9)].width = 60

            ws_assets.auto_filter.ref = ws_assets.dimensions
            ws_assets.freeze_panes = 'A2'

            data_rows_count = len(assets) + 1 if assets else 1
        else:
            data_rows_count = 1

        # ==================== Лист 2: Пользователи ====================
        ws_users = wb.create_sheet("Пользователи")

        user_headers = ['Логин', 'ФИО', 'Email', 'Роль']
        for col_idx, header in enumerate(user_headers, 1):
            ws_users.cell(row=1, column=col_idx, value=header)

        users = db.query(User).filter(
            User.is_active == True
        ).order_by(User.full_name).all()

        for row_idx, user in enumerate(users, 2):
            ws_users.cell(row=row_idx, column=1, value=user.username or '')
            ws_users.cell(row=row_idx, column=2, value=user.full_name or '')
            ws_users.cell(row=row_idx, column=3, value=user.email or '')
            ws_users.cell(row=row_idx, column=4, value=user.role or '')

        for col_idx in range(1, len(user_headers) + 1):
            ws_users.column_dimensions[get_column_letter(col_idx)].width = 35

        # ==================== Лист 3: Сотрудники ====================
        ws_employees = wb.create_sheet("Сотрудники")

        emp_headers = ['ФИО', 'Должность', 'Отдел']
        for col_idx, header in enumerate(emp_headers, 1):
            ws_employees.cell(row=1, column=col_idx, value=header)

        employees = db.query(Employee).filter(
            Employee.is_active == True
        ).order_by(Employee.last_name).all()

        for row_idx, emp in enumerate(employees, 2):
            full_name = f"{emp.last_name} {emp.first_name} {emp.middle_name or ''}".strip()
            ws_employees.cell(row=row_idx, column=1, value=full_name)
            ws_employees.cell(row=row_idx, column=2, value=emp.position or '')
            if emp.department:
                ws_employees.cell(row=row_idx, column=3, value=emp.department.name)

        for col_idx in range(1, len(emp_headers) + 1):
            ws_employees.column_dimensions[get_column_letter(col_idx)].width = 35

        # ==================== Лист 4: Помещения ====================
        ws_rooms = wb.create_sheet("Помещения")

        room_headers = ['Название', 'Этаж', 'Здание', 'Отдел']
        for col_idx, header in enumerate(room_headers, 1):
            ws_rooms.cell(row=1, column=col_idx, value=header)

        for row_idx, room in enumerate(rooms, 2):
            ws_rooms.cell(row=row_idx, column=1, value=room.name)
            ws_rooms.cell(row=row_idx, column=2, value=room.floor or '')
            ws_rooms.cell(row=row_idx, column=3, value=room.building or '')
            if room.department:
                ws_rooms.cell(row=row_idx, column=4, value=room.department.name)

        for col_idx in range(1, len(room_headers) + 1):
            ws_rooms.column_dimensions[get_column_letter(col_idx)].width = 30

        # Применяем стили ко всем листам
        _apply_styles(ws_assets, data_rows_count)
        _apply_styles(ws_users, len(users) + 1)
        _apply_styles(ws_employees, len(employees) + 1)
        _apply_styles(ws_rooms, len(rooms) + 1)

        # Сохраняем в память
        output = BytesIO()
        wb.save(output)
        output.seek(0)

        filename = f"assets_import_template_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"

        return StreamingResponse(
            iter([output.read()]),
            media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            headers={'Content-Disposition': f'attachment; filename="{filename}"'}
        )

    except Exception as e:
        logger.error(f"Error generating template: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Ошибка создания шаблона: {str(e)}")


# ======================================================================
# Импорт данных
# ======================================================================

@router.post("/import")
async def import_assets_from_excel(
    file: UploadFile = File(...),
    skip_errors: bool = Form(False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """
    Импорт данных активов из Excel-файла.
    
    Ожидается файл с листом "Активы" и столбцами:
    - Инв. номер
    - Название актива
    - Ответственный за хранение (из листа "Пользователи")
    - Сотрудник (вручено) (из листа "Сотрудники")
    - Помещение размещения (из листа "Помещения")
    - Описание (произвольный текст; заменяет текущее описание актива)

    Также должны быть листы "Пользователи", "Сотрудники" и "Помещения" для валидации.
    """
    try:
        # Читаем файл
        content = await file.read()
        wb = load_workbook(BytesIO(content), read_only=True, data_only=True)

        # Проверяем наличие необходимых листов
        if "Активы" not in wb.sheetnames:
            wb.close()
            raise HTTPException(status_code=400, detail="В файле отсутствует лист 'Активы'")
        if "Пользователи" not in wb.sheetnames:
            wb.close()
            raise HTTPException(status_code=400, detail="В файле отсутствует лист 'Пользователи'")
        if "Сотрудники" not in wb.sheetnames:
            wb.close()
            raise HTTPException(status_code=400, detail="В файле отсутствует лист 'Сотрудники'")
        if "Помещения" not in wb.sheetnames:
            wb.close()
            raise HTTPException(status_code=400, detail="В файле отсутствует лист 'Помещения'")

        ws_assets = wb["Активы"]
        ws_users = wb["Пользователи"]
        ws_employees = wb["Сотрудники"]
        ws_rooms = wb["Помещения"]

        # Строим справочники
        # Пользователи: ФИО -> ФИО (из БД, а не из Excel)
        users_dict: Dict[str, str] = {}
        active_users = db.query(User).filter(
            User.is_active == True
        ).all()
        for user in active_users:
            full_name = user.full_name or ''
            if full_name:
                users_dict[full_name] = full_name
            # Также добавляем по логину для обратной совместимости
            if user.username:
                users_dict[user.username] = full_name

        # Сотрудники: ФИО -> полное имя (из БД)
        employees_dict: Dict[str, str] = {}
        active_employees = db.query(Employee).filter(
            Employee.is_active == True
        ).all()
        for emp in active_employees:
            full_name = f"{emp.last_name} {emp.first_name} {emp.middle_name or ''}".strip()
            if full_name:
                employees_dict[full_name] = full_name

        # Помещения: Название -> список помещений с таким именем (из БД).
        # Список, а не один объект, чтобы корректно различать помещения с
        # одинаковым названием в разных отделах/зданиях.
        rooms_dict: Dict[str, List[Room]] = {}
        active_rooms = db.query(Room).filter(
            Room.is_active == True
        ).all()
        for room in active_rooms:
            rooms_dict.setdefault(room.name, []).append(room)

        # Читаем данные из листа Активы ПОКА workbook ещё открыт
        header_row = next(ws_assets.iter_rows(min_row=1, max_row=1, values_only=True), ())
        asset_rows = list(ws_assets.iter_rows(min_row=2, max_row=ws_assets.max_row, max_col=9, values_only=True))

        wb.close()

        # Индекс столбца "Описание" определяем по заголовку, чтобы старые
        # шаблоны без этого столбца не затирали существующие описания.
        description_col_idx: Optional[int] = None
        for idx, header in enumerate(header_row or ()):
            if header is not None and _norm(header) == 'описание':
                description_col_idx = idx
                break

        # Обрабатываем лист Активы
        results = {
            "processed": 0,
            "updated": 0,
            "not_found": 0,
            "errors": [],
        }

        for row_idx, row in enumerate(asset_rows, start=2):
            def cell(idx: int):
                """Безопасно читает значение ячейки (старые шаблоны короче)."""
                return row[idx] if len(row) > idx else None

            inv_number = cell(0)
            asset_name = cell(1)
            responsible = cell(2)
            employee = cell(3)
            room_name = cell(4)  # Название помещения
            room_floor = cell(5)  # Этаж (подсказка для выбора помещения)
            room_building = cell(6)  # Здание (подсказка для выбора помещения)
            room_department = cell(7)  # Отдел (подсказка для выбора помещения)
            # Описание — произвольный текст. Если столбца нет (старый шаблон),
            # описание не меняем.
            has_description_col = description_col_idx is not None
            description = cell(description_col_idx) if has_description_col else None

            # Пропускаем пустые строки
            if not inv_number or not str(inv_number).strip():
                continue

            inv_number = str(inv_number).strip()
            results["processed"] += 1

            # Ищем актив по инвентарному номеру
            asset = db.query(Asset).filter(
                Asset.inventory_number == inv_number,
                Asset.is_active == True
            ).first()

            if not asset:
                results["not_found"] += 1
                error_msg = f"Строка {row_idx}: Актив с инв. номером '{inv_number}' не найден"
                results["errors"].append(error_msg)
                logger.warning(error_msg)
                if not skip_errors:
                    db.rollback()
                    return StreamingResponse(
                        iter([json.dumps({"status": "error", "results": results}, ensure_ascii=False).encode()]),
                        media_type='text/plain'
                    )
                continue

            # Обновляем ответственного (из пользователей)
            if responsible and responsible.strip():
                responsible = responsible.strip()
                # Сначала проверяем точное совпадение
                if responsible in users_dict:
                    full_name = users_dict[responsible]
                    asset.responsible_person = full_name
                else:
                    # Проверяем по фамилии (первое слово)
                    last_name = responsible.split()[0] if responsible.split() else ''
                    found_user = False
                    if last_name:
                        for db_name, user_name in users_dict.items():
                            if db_name and db_name.startswith(last_name):
                                asset.responsible_person = user_name
                                found_user = True
                                break
                    
                    # Если не нашли по фамилии, ищем частичное совпадение
                    if not found_user:
                        for db_name, user_name in users_dict.items():
                            if user_name and responsible.lower() in user_name.lower():
                                asset.responsible_person = user_name
                                found_user = True
                                break
                    
                    if not found_user:
                        error_msg = f"Строка {row_idx}: Ответственный '{responsible}' не найден в списке пользователей"
                        results["errors"].append(error_msg)
                        if not skip_errors:
                            db.rollback()
                            return StreamingResponse(
                                iter([json.dumps({"status": "error", "results": results}, ensure_ascii=False).encode()]),
                                media_type='text/plain'
                            )
                        continue

            # Обновляем помещение.
            # Ищем помещение в БД по данным из Excel, а итоговые
            # location_address и room_id берём из найденного помещения,
            # чтобы значение актива соответствовало существующему помещению.
            if room_name and str(room_name).strip():
                room_name = str(room_name).strip()
                logger.info(f"Processing room_name: '{room_name}' for asset {inv_number}")

                matched_room: Optional[Room] = None

                # 1. Точное совпадение названия
                if room_name in rooms_dict:
                    matched_room = _resolve_room(
                        rooms_dict[room_name], room_floor, room_building, room_department
                    )
                    if matched_room:
                        logger.info(f"Found exact room match: {matched_room.name}")
                else:
                    # 2. По первому слову (например, "203" из "УВМ - 203 - 2 (1)")
                    first_word = room_name.split()[0] if room_name.split() else ''
                    if first_word:
                        by_word: List[Room] = []
                        for db_room_name, room_list in rooms_dict.items():
                            if db_room_name and first_word.lower() in db_room_name.lower():
                                by_word.extend(room_list)
                        if by_word:
                            matched_room = _resolve_room(
                                by_word, room_floor, room_building, room_department
                            )
                            if matched_room:
                                logger.info(f"Found room by first word '{first_word}': {matched_room.name}")

                    # 3. Если не нашли по первому слову, ищем частичное совпадение
                    if not matched_room:
                        by_partial: List[Room] = []
                        for db_room_name, room_list in rooms_dict.items():
                            if db_room_name and room_name.lower() in db_room_name.lower():
                                by_partial.extend(room_list)
                        if by_partial:
                            matched_room = _resolve_room(
                                by_partial, room_floor, room_building, room_department
                            )
                            if matched_room:
                                logger.info(f"Found room by partial match: {matched_room.name}")

                if matched_room:
                    asset.location_address = _room_location_address(matched_room)
                    asset.room_id = matched_room.id
                else:
                    available_rooms = list(rooms_dict.keys())[:10]
                    error_msg = f"Строка {row_idx}: Помещение '{room_name}' не найдено. Доступные: {", ".join(available_rooms)}"
                    logger.warning(error_msg)
                    results["errors"].append(error_msg)
                    if not skip_errors:
                        db.rollback()
                        return StreamingResponse(
                            iter([json.dumps({"status": "error", "results": results}, ensure_ascii=False).encode()]),
                            media_type="text/plain"
                        )
                    continue
            else:
                logger.info(f"No room_name provided for asset {inv_number}, room_name value: '{room_name}'")

            # Обновляем описание актива — обычное текстовое поле (комментарий).
            # Значение из Excel заменяет текущее; пустая ячейка очищает описание.
            if has_description_col:
                asset.description = str(description).strip() if description is not None and str(description).strip() else None

            results["updated"] += 1

        # Сохраняем все изменения
        db.commit()

        return {
            "status": "success",
            "results": results,
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error importing assets: {e}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Ошибка импорта: {str(e)}")
