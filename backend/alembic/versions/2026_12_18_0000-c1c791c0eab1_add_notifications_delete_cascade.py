"""add_notifications_delete_cascade

Revision ID: c1c791c0eab1
Revises: 2026_12_12_0002_c3d4e5f6g7h8
Create Date: 2026_12_18 00:00:03.437182+03:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c1c791c0eab1'
down_revision: Union[str, None] = '2026_12_12_0002_c3d4e5f6g7h8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("notifications_user_id_fkey", "notifications", type_="foreignkey")
    op.create_foreign_key(
        "notifications_user_id_fkey", "notifications", "users",
        ["user_id"], ["id"], ondelete="CASCADE"
    )


def downgrade() -> None:
    op.drop_constraint("notifications_user_id_fkey", "notifications", type_="foreignkey")
    op.create_foreign_key(
        "notifications_user_id_fkey", "notifications", "users",
        ["user_id"], ["id"]
    )
