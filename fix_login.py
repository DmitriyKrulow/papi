from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
import os

url = os.environ.get('DATABASE_URL', 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb')
engine = create_engine(url)
Session = sessionmaker(bind=engine)
s = Session()

# Clear brute force logs for admin
count = s.execute(text("DELETE FROM brute_force_logs WHERE username = 'admin'"))
print(f'Deleted {count.rowcount} brute force logs for admin')
s.commit()

# Verify
r = s.execute(text("SELECT count(*) FROM brute_force_logs WHERE username = 'admin'"))
print(f'Remaining logs: {r.scalar()}')

s.close()
