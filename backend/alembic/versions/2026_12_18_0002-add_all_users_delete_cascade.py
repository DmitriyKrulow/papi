"""add_all_users_delete_cascade

Revision ID: c1c791c0eab3
Revises: c1c791c0eab2
Create Date: 2026_12_18 00:06:00.000000+03:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c1c791c0eab3'
down_revision: Union[str, None] = 'c1c791c0eab2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    cascades = [
        ("documents", "documents_uploaded_by_fkey", "uploaded_by"),
        ("repair_templates", "repair_templates_created_by_fkey", "created_by"),
        ("inventory_checks", "inventory_checks_responsible_id_fkey", "responsible_id"),
        ("inventory_checks", "inventory_checks_created_by_fkey", "created_by"),
        ("inventory_schedules", "inventory_schedules_responsible_id_fkey", "responsible_id"),
        ("reconciliation_records", "reconciliation_records_reconciled_by_fkey", "reconciled_by"),
        ("regulatory_documents", "regulatory_documents_author_id_fkey", "author_id"),
        ("reports", "reports_created_by_fkey", "created_by"),
        ("import_jobs", "import_jobs_created_by_fkey", "created_by"),
        ("room_inventory_prints", "room_inventory_prints_signed_by_user_id_fkey", "signed_by_user_id"),
        ("room_inventory_prints", "room_inventory_prints_created_by_user_id_fkey", "created_by_user_id"),
        ("transfer_acts", "transfer_acts_signed_by_user_id_fkey", "signed_by_user_id"),
        ("transfer_acts", "transfer_acts_created_by_user_id_fkey", "created_by_user_id"),
        ("assets", "assets_last_inventory_by_id_fkey", "last_inventory_by_id"),
        ("depreciation_records", "depreciation_records_posted_by_fkey", "posted_by"),
        ("maintenance_records", "maintenance_records_created_by_fkey", "created_by"),
        ("movement_records", "movement_records_created_by_fkey", "created_by"),
        ("inventory_check_items", "inventory_check_items_confirmed_by_fkey", "confirmed_by"),
        ("inventory_check_items", "inventory_check_items_approved_by_fkey", "approved_by"),
        ("asset_handovers", "asset_handovers_handover_by_fkey", "handover_by"),
        ("asset_handovers", "asset_handovers_received_by_fkey", "received_by"),
        ("repair_requests", "repair_requests_created_by_fkey", "created_by"),
        ("repair_requests", "repair_requests_assigned_to_fkey", "assigned_to"),
        ("repair_requests", "repair_requests_updated_by_fkey", "updated_by"),
        ("asset_transfer_history", "asset_transfer_history_created_by_user_id_fkey", "created_by_user_id"),
        ("asset_photos", "asset_photos_uploaded_by_fkey", "uploaded_by"),
        ("employees", "employees_user_id_fkey", "user_id"),
    ]
    
    for table, constraint, column in cascades:
        op.drop_constraint(constraint, table, type_="foreignkey")
        op.create_foreign_key(
            constraint, table, "users",
            [column], ["id"], ondelete="CASCADE"
        )


def downgrade() -> None:
    cascades = [
        ("documents", "documents_uploaded_by_fkey", "uploaded_by"),
        ("repair_templates", "repair_templates_created_by_fkey", "created_by"),
        ("inventory_checks", "inventory_checks_responsible_id_fkey", "responsible_id"),
        ("inventory_checks", "inventory_checks_created_by_fkey", "created_by"),
        ("inventory_schedules", "inventory_schedules_responsible_id_fkey", "responsible_id"),
        ("reconciliation_records", "reconciliation_records_reconciled_by_fkey", "reconciled_by"),
        ("regulatory_documents", "regulatory_documents_author_id_fkey", "author_id"),
        ("reports", "reports_created_by_fkey", "created_by"),
        ("import_jobs", "import_jobs_created_by_fkey", "created_by"),
        ("room_inventory_prints", "room_inventory_prints_signed_by_user_id_fkey", "signed_by_user_id"),
        ("room_inventory_prints", "room_inventory_prints_created_by_user_id_fkey", "created_by_user_id"),
        ("transfer_acts", "transfer_acts_signed_by_user_id_fkey", "signed_by_user_id"),
        ("transfer_acts", "transfer_acts_created_by_user_id_fkey", "created_by_user_id"),
        ("assets", "assets_last_inventory_by_id_fkey", "last_inventory_by_id"),
        ("depreciation_records", "depreciation_records_posted_by_fkey", "posted_by"),
        ("maintenance_records", "maintenance_records_created_by_fkey", "created_by"),
        ("movement_records", "movement_records_created_by_fkey", "created_by"),
        ("inventory_check_items", "inventory_check_items_confirmed_by_fkey", "confirmed_by"),
        ("inventory_check_items", "inventory_check_items_approved_by_fkey", "approved_by"),
        ("asset_handovers", "asset_handovers_handover_by_fkey", "handover_by"),
        ("asset_handovers", "asset_handovers_received_by_fkey", "received_by"),
        ("repair_requests", "repair_requests_created_by_fkey", "created_by"),
        ("repair_requests", "repair_requests_assigned_to_fkey", "assigned_to"),
        ("repair_requests", "repair_requests_updated_by_fkey", "updated_by"),
        ("asset_transfer_history", "asset_transfer_history_created_by_user_id_fkey", "created_by_user_id"),
        ("asset_photos", "asset_photos_uploaded_by_fkey", "uploaded_by"),
        ("employees", "employees_user_id_fkey", "user_id"),
    ]
    
    for table, constraint, column in cascades:
        op.drop_constraint(constraint, table, type_="foreignkey")
        op.create_foreign_key(
            constraint, table, "users",
            [column], ["id"]
        )
