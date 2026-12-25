"""add room_id to employees table

Revision ID: d4e5f6g7h8i9
Revises: 2026_12_19_0001_b2c3d4e5f6g7
Create Date: 2026-12-25

Привязывает сотрудника к конкретному помещению (кабинету), чтобы
место размещения актива подставлялось автоматически при назначении сотрудника.
"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd4e5f6g7h8i9'
down_revision = '2026_12_19_0001_b2c3d4e5f6g7'
branch_labels = None
depends_on = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    columns = [c["name"] for c in inspector.get_columns("employees")]

    if "room_id" not in columns:
        op.add_column(
            "employees",
            sa.Column(
                "room_id",
                sa.Integer(),
                nullable=True,
                comment="ID помещения (кабинета), где располагается сотрудник",
            ),
        )

    existing_indexes = {i["name"] for i in inspector.get_indexes("employees")}
    if "idx_employees_room_id" not in existing_indexes:
        op.create_index("idx_employees_room_id", "employees", ["room_id"])

    existing_fks = {fk["name"] for fk in inspector.get_foreign_keys("employees")}
    if "fk_employees_room_id" not in existing_fks:
        op.create_foreign_key(
            "fk_employees_room_id", "employees", "rooms", ["room_id"], ["id"]
        )


def downgrade() -> None:
    op.drop_constraint("fk_employees_room_id", "employees", type_="foreignkey")
    op.drop_index("idx_employees_room_id", table_name="employees")
    op.drop_column("employees", "room_id")