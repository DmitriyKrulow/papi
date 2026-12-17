"""add_users_delete_cascade

Revision ID: c1c791c0eab2
Revises: c1c791c0eab1
Create Date: 2026_12_18 00:05:00.000000+03:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c1c791c0eab2'
down_revision: Union[str, None] = 'c1c791c0eab1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # notifications -> users ON DELETE CASCADE
    op.drop_constraint("notifications_user_id_fkey", "notifications", type_="foreignkey")
    op.create_foreign_key(
        "notifications_user_id_fkey", "notifications", "users",
        ["user_id"], ["id"], ondelete="CASCADE"
    )

    # audit_logs -> users ON DELETE CASCADE
    op.drop_constraint("audit_logs_user_id_fkey", "audit_logs", type_="foreignkey")
    op.create_foreign_key(
        "audit_logs_user_id_fkey", "audit_logs", "users",
        ["user_id"], ["id"], ondelete="CASCADE"
    )


def downgrade() -> None:
    op.drop_constraint("audit_logs_user_id_fkey", "audit_logs", type_="foreignkey")
    op.create_foreign_key(
        "audit_logs_user_id_fkey", "audit_logs", "users",
        ["user_id"], ["id"]
    )

    op.drop_constraint("notifications_user_id_fkey", "notifications", type_="foreignkey")
    op.create_foreign_key(
        "notifications_user_id_fkey", "notifications", "users",
        ["user_id"], ["id"]
    )
