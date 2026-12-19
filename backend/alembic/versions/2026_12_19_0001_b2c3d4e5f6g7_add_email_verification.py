"""add email_verified to users and email_verification_tokens table

Revision ID: 2026_12_19_0001_b2c3d4e5f6g7
Revises: 2026_12_19_0000_a1b2c3d4e5f6
Create Date: 2026-12-19

Добавляет:
1. Поле email_verified в таблицу users (подтверждение email)
2. Таблицу email_verification_tokens для токенов подтверждения
"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '2026_12_19_0001_b2c3d4e5f6g7'
down_revision = '2026_12_19_0000_a1b2c3d4e5f6'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Добавляем колонку email_verified в таблицу users
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = [c["name"] for c in inspector.get_columns("users")]
    if "email_verified" not in columns:
        op.add_column(
            "users",
            sa.Column(
                "email_verified",
                sa.Boolean(),
                nullable=False,
                server_default="false",
                comment="Подтверждён ли email пользователя",
            ),
        )

    # Создаём таблицу токенов подтверждения email
    if "email_verification_tokens" not in inspector.get_table_names():
        op.create_table(
            "email_verification_tokens",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column(
                "user_id", sa.Integer(), nullable=False, index=True, comment="ID пользователя"
            ),
            sa.Column("email", sa.String(255), nullable=False, comment="Email для подтверждения"),
            sa.Column(
                "token",
                sa.String(255),
                nullable=False,
                unique=True,
                index=True,
                comment="Уникальный токен подтверждения",
            ),
            sa.Column(
                "expires_at",
                sa.DateTime(),
                nullable=False,
                comment="Срок действия токена (1 час)",
            ),
            sa.Column(
                "used",
                sa.Integer(),
                nullable=False,
                server_default="0",
                comment="Использован ли токен",
            ),
            sa.Column(
                "created_at",
                sa.DateTime(),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Index("idx_email_verification_user", "user_id", "used"),
        )


def downgrade() -> None:
    op.drop_table('email_verification_tokens')
    op.drop_column('users', 'email_verified')
