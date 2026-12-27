from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
import os

url = os.environ.get('DATABASE_URL', 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb')
engine = create_engine(url)
Session = sessionmaker(bind=engine)
s = Session()

# Check users table structure
r = s.execute(text("SELECT column_name, data_type, udt_name FROM information_schema.columns WHERE table_name = 'users' ORDER BY ordinal_position"))
for row in r:
    print(f'Column: {row[0]} = {row[1]} ({row[2]})')

# Check actual max_user_id values
r = s.execute(text("SELECT id, username, max_user_id, pg_typeof(max_user_id) FROM users LIMIT 3"))
for row in r:
    print(f'User {row[0]} {row[1]}: max_user_id={repr(row[2])}')

s.close()
