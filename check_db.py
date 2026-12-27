from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
import os

url = os.environ.get('DATABASE_URL', 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb')
engine = create_engine(url)
Session = sessionmaker(bind=engine)
s = Session()

# Check brute_force_logs table
try:
    r = s.execute(text('SELECT count(*) FROM brute_force_logs'))
    print('Brute force logs:', r.scalar())
except Exception as e:
    print('Brute force logs error:', e)

# Check users
r = s.execute(text('SELECT id, username, role, password_hash IS NOT NULL as has_pw FROM users'))
for row in r:
    print(f'User: {row}')

# Check employees
r = s.execute(text('SELECT id, first_name, last_name, user_id, is_active FROM employees LIMIT 10'))
for row in r:
    print(f'Employee: {row}')

s.close()
