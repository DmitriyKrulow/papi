"""add linked_employee_id to users table

Revision ID: 2026_12_12_0002_c3d4e5f6g7h8
Revises: b7c8d9e0f1g2
Create Date: 2026-12-12

Связывает пользователей системы с сотрудниками для фильтрации
данных по ролям (основы, инвентаризация, ремонты, уведомления).
"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '2026_12_12_0002_c3d4e5f6g7h8'
down_revision = 'b7c8d9e0f1g2'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Добавляем колонку linked_employee_id в таблицу users
    op.add_column('users', sa.Column('linked_employee_id', sa.Integer(), nullable=True, comment='ID сотрудника, привязанного к пользователю'))
    
    # Создаём индекс для быстрого поиска
    op.create_index('idx_users_linked_employee_id', 'users', ['linked_employee_id'])
    
    # Создаём внешний ключ на таблицу employees
    op.create_foreign_key('fk_users_linked_employee_id', 'users', 'employees', ['linked_employee_id'], ['id'])


def downgrade() -> None:
    op.drop_constraint('fk_users_linked_employee_id', 'users', type_='foreignkey')
    op.drop_index('idx_users_linked_employee_id', table_name='users')
    op.drop_column('users', 'linked_employee_id')
