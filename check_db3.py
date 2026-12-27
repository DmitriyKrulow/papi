from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
import os

url = os.environ.get('DATABASE_URL', 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb')
engine = create_engine(url)
Session = sessionmaker(bind=engine)
s = Session()

# Check brute_force_logs structure and data
r = s.execute(text("SELECT id, username, ip_address, is_success, created_at FROM brute_force_logs LIMIT 5"))
for row in r:
    print(f'Log: id={row[0]} user={row[1]} ip={repr(row[2])} success={row[3]} created={row[4]}')

# Check if there are any bytes fields
r = s.execute(text("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'brute_force_logs'"))
for row in r:
    print(f'Column: {row[0]} = {row[1]}')

s.close()
