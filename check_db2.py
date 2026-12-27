from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
import os

url = os.environ.get('DATABASE_URL', 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb')
engine = create_engine(url)
Session = sessionmaker(bind=engine)
s = Session()

# Check allowed_ips for admin users
r = s.execute(text("SELECT id, username, allowed_ips FROM users WHERE role = 'admin'"))
for row in r:
    val = row[2]
    print(f'Admin {row[0]} {row[1]}: allowed_ips={repr(val)} type={type(val).__name__}')

# Check brute_force_logs for admin
r = s.execute(text("SELECT username, count(*) FROM brute_force_logs WHERE username = 'admin' GROUP BY username"))
for row in r:
    print(f'Brute force for {row[0]}: {row[1]} failures')

s.close()
