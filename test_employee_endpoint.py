import sys
sys.path.insert(0, '/app')

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, selectinload
from src.infrastructure.db.models.employee import Employee
from src.infrastructure.db.models.department import Department
from src.infrastructure.db.models.user import User

url = 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb'
engine = create_engine(url, echo=True)
Session = sessionmaker(bind=engine)
s = Session()

try:
    # Test the exact query from employees.py GET /{id}
    emp = s.query(Employee).options(
        selectinload(Employee.department),
        selectinload(Employee.room),
        selectinload(Employee.user)
    ).filter(Employee.id == 4).first()
    
    print(f'Employee found: {emp}')
    if emp:
        print(f'  name: {emp.last_name} {emp.first_name}')
        print(f'  room_id: {emp.room_id}')
        print(f'  room: {emp.room}')
except Exception as e:
    print(f'ERROR: {e}')
    import traceback
    traceback.print_exc()
finally:
    s.close()
