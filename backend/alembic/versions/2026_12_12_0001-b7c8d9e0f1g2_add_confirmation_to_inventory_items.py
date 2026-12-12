"""add confirmation fields to inventory_check_items

Revision ID: b7c8d9e0f1g2
Revises: 2026_10_25_0001_a1b2c3d4e5f6
Create Date: 2026-12-12

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b7c8d9e0f1g2'
down_revision = '2026_10_25_0001_a1b2c3d4e5f6'
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = [c["name"] for c in inspector.get_columns("inventory_check_items")]

    if "requires_confirmation" not in columns:
        op.add_column(
            'inventory_check_items',
            sa.Column(
                'requires_confirmation',
                sa.Boolean(),
                nullable=False,
                server_default=sa.false(),
                comment='Найдено работником и ждёт подтверждения МОЛ или администратора',
            ),
        )

    if "approved_by" not in columns:
        op.add_column(
            'inventory_check_items',
            sa.Column('approved_by', sa.Integer(), nullable=True),
        )
        op.create_foreign_key(
            'fk_inv_check_item_approved_by_users',
            'inventory_check_items',
            'users',
            ['approved_by'],
            ['id'],
        )

    if "approved_at" not in columns:
        op.add_column(
            'inventory_check_items',
            sa.Column('approved_at', sa.DateTime(), nullable=True),
        )


def downgrade() -> None:
    op.drop_column('inventory_check_items', 'approved_at')
    op.drop_constraint(
        'fk_inv_check_item_approved_by_users',
        'inventory_check_items',
        type_='foreignkey',
    )
    op.drop_column('inventory_check_items', 'approved_by')
    op.drop_column('inventory_check_items', 'requires_confirmation')