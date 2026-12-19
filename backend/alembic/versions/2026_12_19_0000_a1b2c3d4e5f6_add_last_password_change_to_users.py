"""add last_password_change to users table

Revision ID: 2026_12_19_0000_a1b2c3d4e5f6
Revises: add_all_users_delete_cascade
Create Date: 2026-12-19

Принудительная смена пароля раз в 2 месяца для безопасности.
При истечении срока пользователь перенаправляется на страницу смены пароля.
"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '2026_12_19_0000_a1b2c3d4e5f6'
down_revision = '2026_12_18_0002-add_all_users_delete_cascade'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        'users',
        sa.Column(
            'last_password_change',
            sa.DateTime(),
            nullable=True,
            comment='Дата последней смены пароля (принудительная смена раз в 2 месяца)'
        )
    )


def downgrade() -> None:
    op.drop_column('users', 'last_password_change')
