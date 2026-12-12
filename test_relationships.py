from src.infrastructure.db.session import SessionLocal
from src.infrastructure.db.models.user import User
from src.infrastructure.db.models.employee import Employee

db = SessionLocal()
try:
    user = db.query(User).first()
    print(f'User: {user.username}')
    print(f'linked_employee_id: {user.linked_employee_id}')
    
    # Try to access linked_employee
    try:
        le = user.linked_employee
        print(f'linked_employee: {le}')
    except Exception as e:
        print(f'linked_employee error: {e}')
    
    # Try to access employees
    try:
        emps = user.employees
        print(f'employees: {emps}')
    except Exception as e:
        print(f'employees error: {e}')
        
    # Try to access user.user (from Employee side)
    emp = db.query(Employee).first()
    if emp:
        print(f'Employee: {emp.last_name}')
        try:
            u = emp.user
            print(f'emp.user: {u}')
        except Exception as e:
            print(f'emp.user error: {e}')
            
except Exception as e:
    print(f'Error: {e}')
    import traceback
    traceback.print_exc()
finally:
    db.close()
