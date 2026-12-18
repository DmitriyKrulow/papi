# backend/src/core/services/data_archive.py
"""Полный архив данных системы.

Формат архива (.zip):
    manifest.json      — описание содержимого (таблицы и файлы)
    data.xlsx          — все сущности, по листу на таблицу
    фотоматериалы/     — файлы документов, привязанных к фотографиям активов
    документы/         — прочие файлы из раздела «Документы»

Идентификаторы записей сохраняются как есть: это позволяет корректно
восстановить связи между сущностями при импорте.
"""
import io
import json
import logging
import os
import re
import zipfile
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    Integer,
    Numeric,
    Table,
    text,
    update,
)
from sqlalchemy.orm import Session
from openpyxl import Workbook, load_workbook

from src.infrastructure.db.models.asset import Asset
from src.infrastructure.db.models.asset_handover import AssetHandover
from src.infrastructure.db.models.asset_photo import AssetPhoto as AssetPhotoModel
from src.infrastructure.db.models.asset_transfer_history import AssetTransferHistory
from src.infrastructure.db.models.asset_type_config import AssetTypeConfig
from src.infrastructure.db.models.asset_unit import AssetUnit
from src.infrastructure.db.models.department import Department, Room
from src.infrastructure.db.models.depreciation_record import DepreciationRecord
from src.infrastructure.db.models.document import Document
from src.infrastructure.db.models.document_link import DocumentLink
from src.infrastructure.db.models.employee import Employee
from src.infrastructure.db.models.inventory_check import InventoryCheck
from src.infrastructure.db.models.inventory_check_item import InventoryCheckItem
from src.infrastructure.db.models.inventory_schedule import (
    InventorySchedule,
    ReconciliationRecord,
)
from src.infrastructure.db.models.maintenance_event import MaintenanceEvent
from src.infrastructure.db.models.maintenance_record import MaintenanceRecord
from src.infrastructure.db.models.movement_record import MovementRecord
from src.infrastructure.db.models.norm import Norm
from src.infrastructure.db.models.notification_settings import NotificationSettings
from src.infrastructure.db.models.notification_template import NotificationTemplate
from src.infrastructure.db.models.regulatory_document import (
    EquipmentStandard,
    RegulatoryDocument,
    ResponsibilityRecord,
)
from src.infrastructure.db.models.repair_request import RepairRequest
from src.infrastructure.db.models.repair_template import RepairTemplate
from src.infrastructure.db.models.report import Report
from src.infrastructure.db.models.rfid_api_key import RfidApiKey
from src.infrastructure.db.models.room_inventory_print import RoomInventoryPrint
from src.infrastructure.db.models.storage_address import StorageAddress
from src.infrastructure.db.models.system_settings import SystemSettings
from src.infrastructure.db.models.transfer_act import TransferAct
from src.infrastructure.db.models.user import User
from src.infrastructure.db.models.warehouse_location import WarehouseLocation

logger = logging.getLogger(__name__)

ARCHIVE_VERSION = "3.0"
XLSX_NAME = "data.xlsx"
MANIFEST_NAME = "manifest.json"

PHOTOS_DIR = "фотоматериалы"
DOCUMENTS_DIR = "документы"

# Порядок таблиц учитывает зависимости между ними.
EXPORT_TABLES: List[Tuple[Any, str]] = [
    (Department, "Подразделения"),
    (Room, "Помещения"),
    (StorageAddress, "Адреса хранения"),
    (WarehouseLocation, "Складские локации"),
    (Employee, "Сотрудники"),
    (User, "Пользователи"),
    (AssetTypeConfig, "Типы активов"),
    (Norm, "Положенность"),
    (Asset, "Активы"),
    (AssetUnit, "Единицы активов"),
    (Document, "Документы"),
    (DocumentLink, "Связи документов"),
    (AssetPhotoModel, "Фотоматериалы"),
    (InventoryCheck, "Инвентаризации"),
    (InventoryCheckItem, "Позиции инвентаризации"),
    (InventorySchedule, "Графики инвентаризации"),
    (ReconciliationRecord, "Сверки"),
    (RepairRequest, "Ремонты"),
    (RepairTemplate, "Шаблоны ремонтов"),
    (MaintenanceEvent, "Обслуживания"),
    (MaintenanceRecord, "Записи обслуживания"),
    (DepreciationRecord, "Амортизация"),
    (MovementRecord, "Перемещения"),
    (TransferAct, "Акты передачи"),
    (AssetTransferHistory, "История передач"),
    (AssetHandover, "Передачи активов"),
    (RoomInventoryPrint, "Описи кабинетов"),
    (RegulatoryDocument, "Нормативные документы"),
    (EquipmentStandard, "Стандарты оборудования"),
    (ResponsibilityRecord, "Ответственность"),
    (NotificationTemplate, "Шаблоны уведомлений"),
    (NotificationSettings, "Настройки уведомлений"),
    (SystemSettings, "Системные настройки"),
    (Report, "Отчёты"),
    (RfidApiKey, "RFID-ключи"),
]

_REGISTRY: Dict[str, Tuple[Any, str]] = {
    model.__tablename__: (model, title) for model, title in EXPORT_TABLES
}


def _table_by_name(name: str) -> Optional[Table]:
    entry = _REGISTRY.get(name)
    return entry[0].__table__ if entry else None


# ============================================================================
# Сериализация значений
# ============================================================================

def _serialize(value: Any) -> Any:
    """Привести значение ячейки к типу, понятному openpyxl."""
    if value is None:
        return None
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, datetime):
        return value.isoformat(sep=" ")
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, (bytes, bytearray, memoryview)):
        return None
    return str(value)


def _parse_bool(value: Any) -> Optional[bool]:
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    return str(value).strip().lower() in ("1", "true", "t", "yes", "да", "истина")


def _deserialize(column: Column, value: Any) -> Any:
    """Привести значение из листа Excel к типу колонки модели."""
    if value is None or value == "":
        return None

    col_type = column.type
    try:
        if isinstance(col_type, Boolean):
            return _parse_bool(value)
        if isinstance(col_type, (Integer, BigInteger)):
            return int(float(value))
        if isinstance(col_type, (Numeric, Float)):
            return Decimal(str(value))
        if isinstance(col_type, DateTime):
            return datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
        if isinstance(col_type, Date):
            return date.fromisoformat(str(value).strip()[:10])
    except (TypeError, ValueError, InvalidOperation):
        logger.warning("[DataArchive] Не удалось привести %s=%r", column.name, value)
        return None

    return str(value)


def _safe_filename(name: str) -> str:
    """Имя файла без разделителей и запрещённых символов."""
    cleaned = re.sub(r'[\\/:*?"<>|\r\n\t]', "_", (name or "file").strip())
    return cleaned[-120:] or "file"


def _sheet_title(title: str, used: set) -> str:
    """Название листа Excel: до 31 символа, без запрещённых символов, уникальное."""
    cleaned = re.sub(r"[\[\]:*?/\\]", "_", title)[:31].strip() or "Лист"
    base = cleaned
    index = 2
    while cleaned in used:
        suffix = f"_{index}"
        cleaned = f"{base[:31 - len(suffix)]}{suffix}"
        index += 1
    used.add(cleaned)
    return cleaned


# ============================================================================
# Порядок вставки с разрывом циклических зависимостей
# ============================================================================

def _topological_order(
    tables: List[Table],
) -> Tuple[List[Table], List[Tuple[str, str, str]]]:
    """Упорядочить таблицы по зависимостям.

    Возвращает порядок вставки и список «разорванных» рёбер
    (таблица, колонка, ссылка) — их значения проставляются вторым проходом.
    """
    by_name = {table.name: table for table in tables}
    deps: Dict[str, Dict[str, Column]] = {name: {} for name in by_name}

    for table in tables:
        for column in table.columns:
            for foreign_key in column.foreign_keys:
                referenced = foreign_key.column.table.name
                if referenced in by_name and referenced != table.name:
                    deps[table.name][referenced] = column

    broken: List[Tuple[str, str, str]] = []
    ordered: List[str] = []
    done = set()
    remaining = list(by_name)

    while remaining:
        ready = [name for name in remaining if all(dep in done for dep in deps[name])]

        if not ready:
            # Цикл: разрываем ссылку на ещё не загруженную таблицу.
            candidates = [
                (name, referenced, column)
                for name in remaining
                for referenced, column in deps[name].items()
                if referenced not in done
            ]
            if not candidates:
                break
            # Предпочитаем разрывать ссылки на допускающие NULL колонки.
            candidates.sort(key=lambda item: item[2].nullable is False)
            name, referenced, column = candidates[0]
            del deps[name][referenced]
            broken.append((name, column.name, referenced))
            continue

        for name in ready:
            done.add(name)
            ordered.append(name)
        remaining = [name for name in remaining if name not in done]

    return [by_name[name] for name in ordered], broken


def _reset_sequences(db: Session, tables: List[Table]) -> None:
    """Синхронизировать последовательности PostgreSQL с восстановленными ID."""
    for table in tables:
        try:
            db.execute(
                text(
                    "SELECT setval(pg_get_serial_sequence(:table_name, 'id'), "
                    "COALESCE((SELECT MAX(id) FROM " + table.name + "), 1))"
                ),
                {"table_name": table.name},
            )
        except Exception as exc:  # noqa: BLE001
            db.rollback()
            logger.debug(
                "[DataArchive] Последовательность %s не сброшена: %s", table.name, exc
            )


# ============================================================================
# Экспорт
# ============================================================================

def build_archive(db: Session) -> bytes:
    """Собрать ZIP-архив со всеми данными системы."""
    used_titles: set = set()
    manifest_tables: List[Dict[str, Any]] = []

    # Файлы документов: фото активов отдельно, остальное — в «документы».
    photo_document_ids = {
        row[0]
        for row in db.query(AssetPhotoModel.document_id).distinct().all()
        if row[0] is not None
    }
    file_entries: List[Dict[str, Any]] = []
    for document in db.query(Document).all():
        original_path = str(document.file_path or "")
        if not original_path or not os.path.exists(original_path):
            continue
        folder = PHOTOS_DIR if document.id in photo_document_ids else DOCUMENTS_DIR
        file_entries.append({
            "document_id": document.id,
            "original_path": original_path,
            "archive_path": (
                f"{folder}/{document.id}_{_safe_filename(document.filename or original_path)}"
            ),
        })

    workbook = Workbook()
    workbook.remove(workbook.active)

    for model, title in EXPORT_TABLES:
        table = model.__table__
        columns = list(table.columns)
        sheet_title = _sheet_title(title, used_titles)
        sheet = workbook.create_sheet(sheet_title)
        sheet.append([column.name for column in columns])

        rows = db.query(model).all()
        for row in rows:
            sheet.append(
                [_serialize(getattr(row, column.name, None)) for column in columns]
            )

        manifest_tables.append({
            "table": table.name,
            "sheet": sheet_title,
            "title": title,
            "rows": len(rows),
        })

    xlsx_stream = io.BytesIO()
    workbook.save(xlsx_stream)

    manifest = {
        "version": ARCHIVE_VERSION,
        "exported_at": datetime.now().isoformat(),
        "xlsx": XLSX_NAME,
        "tables": manifest_tables,
        "files": file_entries,
    }

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(MANIFEST_NAME, json.dumps(manifest, ensure_ascii=False, indent=2))
        archive.writestr(XLSX_NAME, xlsx_stream.getvalue())
        for entry in file_entries:
            try:
                with open(entry["original_path"], "rb") as handle:
                    archive.writestr(entry["archive_path"], handle.read())
            except OSError as exc:
                logger.warning(
                    "[DataArchive] Файл не прочитан %s: %s", entry["original_path"], exc
                )

    logger.info(
        "[DataArchive] Архив собран: %s таблиц, %s файлов, %s байт",
        len(manifest_tables), len(file_entries), buffer.getbuffer().nbytes,
    )
    return buffer.getvalue()


# ============================================================================
# Импорт
# ============================================================================

def restore_archive(db: Session, payload: bytes) -> Dict[str, Any]:
    """Восстановить данные системы из ZIP-архива экспорта."""
    try:
        archive = zipfile.ZipFile(io.BytesIO(payload))
    except zipfile.BadZipFile:
        raise ValueError("Файл не является ZIP-архивом экспорта")

    with archive:
        if MANIFEST_NAME not in archive.namelist():
            raise ValueError("В архиве отсутствует manifest.json")

        manifest = json.loads(archive.read(MANIFEST_NAME).decode("utf-8"))
        if manifest.get("version") != ARCHIVE_VERSION:
            raise ValueError(f"Неподдерживаемая версия архива: {manifest.get('version')}")

        workbook = load_workbook(
            io.BytesIO(archive.read(manifest.get("xlsx", XLSX_NAME))),
            read_only=True,
            data_only=True,
        )

        registry_tables: List[Table] = []
        sheets_data: Dict[str, List[Dict[str, Any]]] = {}

        for entry in manifest.get("tables", []):
            table = _table_by_name(entry["table"])
            if table is None:
                logger.warning(
                    "[DataArchive] Таблица %s отсутствует в текущей схеме", entry["table"]
                )
                continue
            registry_tables.append(table)
            sheets_data[entry["table"]] = _read_sheet(workbook, entry["sheet"], table)

        workbook.close()

        ordered, broken = _topological_order(registry_tables)

        stats: Dict[str, Any] = {"deleted": _clear_tables(db, registry_tables)}
        id_maps, inserted_rows = _insert_rows(db, ordered, sheets_data, broken)
        _apply_broken_edges(db, broken, inserted_rows, id_maps)
        stats["files_restored"] = _restore_files(archive, manifest.get("files", []))
        _reset_sequences(db, registry_tables)

        db.commit()

    stats["tables"] = len(ordered)
    stats["broken_edges"] = [f"{t}.{c} -> {r}" for t, c, r in broken]
    logger.info(
        "[DataArchive] Импорт завершён: таблиц=%s файлов=%s",
        len(ordered), stats["files_restored"],
    )
    return stats


def _read_sheet(workbook, sheet_name: str, table: Table) -> List[Dict[str, Any]]:
    """Прочитать лист Excel в список словарей «колонка -> значение модели»."""
    if sheet_name not in workbook.sheetnames:
        logger.warning("[DataArchive] Лист %s не найден в архиве", sheet_name)
        return []

    rows_iter = workbook[sheet_name].iter_rows(values_only=True)
    try:
        header = next(rows_iter)
    except StopIteration:
        return []

    header_names = [str(name) if name is not None else "" for name in header]
    columns_by_name = {column.name: column for column in table.columns}

    result: List[Dict[str, Any]] = []
    for raw_row in rows_iter:
        if raw_row is None or all(value is None or value == "" for value in raw_row):
            continue

        values: Dict[str, Any] = {}
        for index, header_name in enumerate(header_names):
            column = columns_by_name.get(header_name)
            if column is None or index >= len(raw_row):
                continue
            values[column.name] = _deserialize(column, raw_row[index])

        if values:
            result.append(values)

    return result


def _external_references(table: Table, archived: set) -> List[Tuple[Table, Column]]:
    """Внешние ключи таблиц, не входящих в архив, на удаляемую таблицу."""
    references: List[Tuple[Table, Column]] = []
    for other in table.metadata.tables.values():
        if other is table or other.name in archived:
            continue
        for column in other.columns:
            for foreign_key in column.foreign_keys:
                if foreign_key.column.table is table:
                    references.append((other, column))
    return references


def _detach_external_references(db: Session, table: Table, archived: set) -> None:
    """Снять ссылки на удаляемую таблицу со стороны таблиц вне архива.

    Таблицы, которых нет в архиве (audit_logs, notifications, import_jobs
    и т. п.), остаются в БД и блокируют DELETE: PostgreSQL не позволяет
    удалить строку, на которую ещё ссылаются. Nullable-колонки обнуляем,
    строки с NOT NULL-ссылкой удаляем.
    """
    for other, column in _external_references(table, archived):
        try:
            if column.nullable:
                db.execute(update(other).values({column.name: None}))
                logger.info(
                    "[DataArchive] Очищена ссылка %s.%s -> %s",
                    other.name, column.name, table.name,
                )
            else:
                result = db.execute(other.delete().where(column.isnot(None)))
                logger.info(
                    "[DataArchive] Удалено строк %s: %s (ссылка на %s)",
                    result.rowcount or 0, other.name, table.name,
                )
        except Exception as exc:  # noqa: BLE001
            db.rollback()
            logger.warning(
                "[DataArchive] Не удалось снять ссылку %s.%s -> %s: %s",
                other.name, column.name, table.name, exc,
            )


def _clear_tables(db: Session, tables: List[Table]) -> Dict[str, int]:
    """Очистить таблицы в обратном порядке зависимостей."""
    archived = {table.name for table in tables}
    deleted: Dict[str, int] = {}
    for table in reversed(tables):
        # Таблицы вне архива могут ссылаться на удаляемую — снимаем ссылки.
        _detach_external_references(db, table, archived)

        # Самоссылки мешают удалению — обнуляем их.
        for column in table.columns:
            if not column.nullable:
                continue
            for foreign_key in column.foreign_keys:
                if foreign_key.column.table.name == table.name:
                    db.execute(update(table).values({column.name: None}))

        result = db.execute(table.delete())
        deleted[table.name] = result.rowcount or 0
        db.commit()

    return deleted


def _insert_rows(
    db: Session,
    ordered: List[Table],
    sheets_data: Dict[str, List[Dict[str, Any]]],
    broken: List[Tuple[str, str, str]],
) -> Tuple[Dict[str, Dict[int, int]], Dict[str, List[Tuple[int, Dict[str, Any]]]]]:
    """Вставить строки, сохраняя исходные идентификаторы."""
    broken_by_table: Dict[str, set] = {}
    for table_name, column_name, _ in broken:
        broken_by_table.setdefault(table_name, set()).add(column_name)

    id_maps: Dict[str, Dict[int, int]] = {}
    inserted_rows: Dict[str, List[Tuple[int, Dict[str, Any]]]] = {}

    for table in ordered:
        rows = sheets_data.get(table.name, [])
        if not rows:
            continue

        primary_key = table.primary_key.columns[0].name
        id_maps[table.name] = {}
        inserted_rows[table.name] = []

        for row in rows:
            values = dict(row)
            for column_name in broken_by_table.get(table.name, set()):
                values[column_name] = None

            try:
                db.execute(table.insert().values(**values))
            except Exception as exc:  # noqa: BLE001
                logger.warning(
                    "[DataArchive] Не вставлена строка %s.%s: %s",
                    table.name, row.get(primary_key), exc,
                )
                db.rollback()
                continue

            old_id = row.get(primary_key)
            if old_id is not None:
                id_maps[table.name][int(old_id)] = int(old_id)
            inserted_rows[table.name].append((int(old_id or 0), row))

        db.commit()

    return id_maps, inserted_rows


def _apply_broken_edges(
    db: Session,
    broken: List[Tuple[str, str, str]],
    inserted_rows: Dict[str, List[Tuple[int, Dict[str, Any]]]],
    id_maps: Dict[str, Dict[int, int]],
) -> None:
    """Вторым проходом проставить значения разорванных ссылок."""
    for table_name, column_name, referenced in broken:
        table = _table_by_name(table_name)
        if table is None:
            continue

        for old_id, row in inserted_rows.get(table_name, []):
            source_value = row.get(column_name)
            if source_value is None:
                continue
            target_id = id_maps.get(referenced, {}).get(int(source_value))
            if target_id is None:
                continue
            db.execute(
                update(table).where(table.c.id == old_id).values({column_name: target_id})
            )

    db.commit()


def _restore_files(archive: zipfile.ZipFile, file_entries: List[Dict[str, Any]]) -> int:
    """Восстановить файлы документов на диск по исходным путям."""
    restored = 0
    names = set(archive.namelist())

    for entry in file_entries:
        archive_path = entry.get("archive_path")
        original_path = entry.get("original_path")
        if not archive_path or not original_path or archive_path not in names:
            continue

        try:
            content = archive.read(archive_path)
            target = original_path.replace("/", os.sep)
            directory = os.path.dirname(target)
            if directory:
                os.makedirs(directory, exist_ok=True)
            with open(target, "wb") as handle:
                handle.write(content)
            restored += 1
        except OSError as exc:
            logger.warning("[DataArchive] Не восстановлен файл %s: %s", original_path, exc)

    return restored