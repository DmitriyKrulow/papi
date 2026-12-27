import sys
sys.path.insert(0, '/app')

from sqlalchemy import create_engine, text, Table, MetaData
from sqlalchemy.orm import sessionmaker, selectinload
from src.infrastructure.db.models.employee import Employee
from src.infrastructure.db.models.department import Department, Room
from src.infrastructure.db.models.user import User

# Force reflect employees table from DB
url = 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb'
engine = create_engine(url)
meta = MetaData()
employees_table = Table('employees', meta, autoload_with=engine)
Employee.__table__ = employees_table

Session = sessionmaker(bind=engine)
s = Session()

try:
    # Test the exact query from employees.py GET / (list_employees)
    query = s.query(Employee).options(
        selectinload(Employee.department),
        selectinload(Employee.room),
        selectinload(Employee.user)
    ).filter(Employee.is_active == True)
    
    total = query.count()
    print(f'SUCCESS: Total employees: {total}')
    
    employees = query.offset(0).limit(100).all()
    print(f'Loaded: {len(employees)}')
    for e in employees:
        print(f'  - {e.last_name} {e.first_name} (room_id={e.room_id})')
        
except Exception as e:
    print(f'ERROR: {e}')
    import traceback
    traceback.print_exc()
finally:
    s.close()
