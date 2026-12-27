import os
from sqlalchemy import create_engine, text

url = 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb'
engine = create_engine(url)

with engine.connect() as conn:
    # Check rooms table
    result = conn.execute(text("""
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_name = 'rooms'
        ORDER BY ordinal_position
    """))
    print('=== rooms table ===')
    for row in result:
        print(f'{row[0]}: {row[1]} nullable={row[2]}')
    
    # Check foreign keys on employees
    print('\n=== employees foreign keys ===')
    result = conn.execute(text("""
        SELECT tc.constraint_name, kcu.column_name, ccu.table_name AS foreign_table_name, ccu.column_name AS foreign_column_name
        FROM information_schema.table_constraints AS tc
        JOIN information_schema.key_column_usage AS kcu ON tc.constraint_name = kcu.constraint_name
        JOIN information_schema.constraint_column_usage AS ccu ON ccu.constraint_name = tc.constraint_name
        WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_name = 'employees'
    """))
    for row in result:
        print(f'{row[0]}: employees.{row[1]} -> {row[2]}.{row[3]}')
