"""Add norms table

Revision ID: 2026_10_25_0001_a1b2c3d4e5f6
Revises: 25626b65f046
Create Date: 2026-10-25

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '2026_10_25_0001_a1b2c3d4e5f6'
down_revision = '25626b65f046'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'norms',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('asset_type_code', sa.String(length=50), nullable=False),
        sa.Column('norm_value', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.Column('updated_at', sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('asset_type_code'),
    )
    op.create_index(op.f('ix_norms_asset_type_code'), 'norms', ['asset_type_code'], unique=True)


def downgrade() -> None:
    op.drop_index(op.f('ix_norms_asset_type_code'), table_name='norms')
    op.drop_table('norms')
