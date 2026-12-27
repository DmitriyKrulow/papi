import sys
sys.path.insert(0, '/app')

from sqlalchemy import create_engine, text

url = 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb'
engine = create_engine(url)

with engine.connect() as conn:
    # Check if room_id exists
    result = conn.execute(text("""
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'employees' AND column_name = 'room_id'
    """))
    has_room_id = result.fetchone() is not None
    print(f'room_id exists: {has_room_id}')
    
    if not has_room_id:
        print('Adding room_id column...')
        conn.execute(text("ALTER TABLE employees ADD COLUMN room_id INTEGER"))
        print('Added column')
        
        # Add FK
        conn.execute(text("""
            ALTER TABLE employees ADD CONSTRAINT fk_employees_room_id
            FOREIGN KEY (room_id) REFERENCES rooms(id)
        """))
        print('Added FK')
        
        # Add index
        conn.execute(text("CREATE INDEX idx_employees_room_id ON employees(room_id)"))
        print('Added index')
        
        conn.commit()
        print('Committed!')
        
        # Verify
        result = conn.execute(text("""
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'employees' AND column_name = 'room_id'
        """))
        print(f'room_id exists now: {result.fetchone() is not None}')
    else:
        print('Column already exists, nothing to do')
