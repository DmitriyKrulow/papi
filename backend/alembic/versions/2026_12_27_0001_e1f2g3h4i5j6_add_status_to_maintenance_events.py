"""add status to maintenance_events

Revision ID: e1f2g3h4i5j6
Revises: d4e5f6g7h8i9
Create Date: 2026-12-27
"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'e1f2g3h4i5j6'
down_revision = 'd4e5f6g7h8i9'
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Добавляем колонку status в таблицу maintenance_events."""
    op.add_column('maintenance_events',
        sa.Column('status', sa.String(50), nullable=True, server_default='open')
    )
    op.create_index('idx_maintenance_events_status', 'maintenance_events', ['status'])


def downgrade() -> None:
    """Удаляем колонку status из таблицы maintenance_events."""
    op.drop_index('idx_maintenance_events_status', table_name='maintenance_events')
    op.drop_column('maintenance_events', 'status')
