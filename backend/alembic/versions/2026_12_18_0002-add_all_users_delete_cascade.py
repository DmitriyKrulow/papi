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


CASCADES = [
    ("documents", "uploaded_by"),
    ("repair_templates", "created_by"),
    ("inventory_checks", "responsible_id"),
    ("inventory_checks", "created_by"),
    ("inventory_schedules", "responsible_id"),
    ("reconciliation_records", "reconciled_by"),
    ("regulatory_documents", "author_id"),
    ("reports", "created_by"),
    ("import_jobs", "created_by"),
    ("room_inventory_prints", "signed_by_user_id"),
    ("room_inventory_prints", "created_by_user_id"),
    ("transfer_acts", "signed_by_user_id"),
    ("transfer_acts", "created_by_user_id"),
    ("assets", "last_inventory_by_id"),
    ("depreciation_records", "posted_by"),
    ("maintenance_records", "created_by"),
    ("movement_records", "created_by"),
    ("inventory_check_items", "confirmed_by"),
    ("inventory_check_items", "approved_by"),
    ("asset_handovers", "handover_by"),
    ("asset_handovers", "received_by"),
    ("repair_requests", "created_by"),
    ("repair_requests", "assigned_to"),
    ("repair_requests", "updated_by"),
    ("asset_transfer_history", "created_by_user_id"),
    ("asset_photos", "uploaded_by"),
    ("employees", "user_id"),
]


def _recreate_user_fks(ondelete):
    """Пересоздать FK на users для перечисленных колонок.

    Имена констрейнтов в разных БД могут отличаться (например, approved_by
    создан как fk_inv_check_item_approved_by_users), поэтому ищем фактический
    FK через инспектор схемы. Если колонки или FK нет — пропускаем.
    """
    bind = op.get_bind()
    for table, column in CASCADES:
        inspector = sa.inspect(bind)
        inspector.clear_cache()

        columns = {c["name"] for c in inspector.get_columns(table)}
        if column not in columns:
            continue

        existing = [
            fk for fk in inspector.get_foreign_keys(table)
            if fk["constrained_columns"] == [column]
            and fk["referred_table"] == "users"
        ]

        if existing:
            for fk in existing:
                op.drop_constraint(fk["name"], table, type_="foreignkey")
                op.create_foreign_key(
                    fk["name"], table, "users",
                    [column], ["id"], ondelete=ondelete,
                )
        else:
            op.create_foreign_key(
                f"{table}_{column}_fkey", table, "users",
                [column], ["id"], ondelete=ondelete,
            )


def upgrade() -> None:
    _recreate_user_fks("CASCADE")


def downgrade() -> None:
    _recreate_user_fks(None)
