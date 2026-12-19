# src/infrastructure/db/models/__init__.py
from sqlalchemy.orm import declarative_base

# Создаем Base
Base = declarative_base()

# Импортируем все модели ПОСЛЕ создания Base
from .user import User
from .asset import Asset
from .department import Department
from .asset_category import AssetCategory
from .asset_type_config import AssetTypeConfig
from .maintenance_event import MaintenanceEvent
from .document import Document
from .report import Report
from .depreciation_record import DepreciationRecord
from .repair_request import RepairRequest
from .repair_template import RepairTemplate
from .maintenance_record import MaintenanceRecord
from .movement_record import MovementRecord
from .inventory_check import InventoryCheck
from .inventory_check_item import InventoryCheckItem
from .employee import Employee
from .asset_type import AssetType
from .asset_photo import AssetPhoto
from .document_link import DocumentLink
from .import_job import ImportJob
from .brute_force_log import BruteForceLog
from .department import Room
from .password_reset_request import PasswordResetRequest
from .notification import Notification
from .notification_template import NotificationTemplate
from .notification_settings import NotificationSettings
from .audit_log import AuditLog
from .system_settings import SystemSettings
from .asset_handover import AssetHandover
from .rfid_api_key import RfidApiKey
from .storage_address import StorageAddress
from .warehouse_location import WarehouseLocation
from .inventory_schedule import InventorySchedule, ReconciliationRecord
from .regulatory_document import RegulatoryDocument, EquipmentStandard, ResponsibilityRecord
from .norm import Norm
from .room_inventory_print import RoomInventoryPrint
from .transfer_act import TransferAct
from .asset_transfer_history import AssetTransferHistory
from .asset_unit import AssetUnit
from .email_verification_token import EmailVerificationToken

__all__ = [
    "Base",
    "User",
    "Asset",
    "Department",
    "Room",
    "AssetCategory",
    "AssetTypeConfig",
    "MaintenanceEvent",
    "Document",
    "DocumentLink",
    "Report",
    "DepreciationRecord",
    "RepairRequest",
    "RepairTemplate",
    "MaintenanceRecord",
    "MovementRecord",
    "InventoryCheck",
    "InventoryCheckItem",
    "Employee",
    "AssetType",
    "AssetPhoto",
    "ImportJob",
    "BruteForceLog",
    "PasswordResetRequest",
    "Notification",
    "NotificationTemplate",
    "NotificationSettings",
    "SystemSettings",
    "AuditLog",
    "Norm",
    "RoomInventoryPrint",
    "TransferAct",
    "AssetTransferHistory",
    "WarehouseLocation",
    "AssetUnit",
    "EmailVerificationToken",
]