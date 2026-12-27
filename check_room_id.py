import os
from sqlalchemy import create_engine, text

url = 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb'
engine = create_engine(url)

with engine.connect() as conn:
    r = conn.execute(text("""
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name='employees' AND column_name='room_id'
    """))
    print('room_id exists:', r.fetchone() is not None)
    
    r2 = conn.execute(text("""
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name='employees' 
        ORDER BY ordinal_position
    """))
    for row in r2:
        print(f'  {row[0]}')
