import sys
sys.path.insert(0, '/app')

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from src.infrastructure.db.init_db import get_db
from src.use_cases.auth.login_user import LoginUser
from datetime import datetime

url = 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb'
engine = create_engine(url)
Session = sessionmaker(bind=engine)
s = Session()

try:
    # Try to get the admin user
    from src.infrastructure.db.models.user import User
    user = s.query(User).filter(User.username == 'admin').first()
    print(f'User found: {user.id}, {user.username}, role={user.role}')
    print(f'password_hash type: {type(user.password_hash).__name__}')
    print(f'password_hash value: {str(user.password_hash)[:50]}...')
    print(f'last_password_change: {user.last_password_change} type={type(user.last_password_change).__name__}')
    print(f'email_verified: {user.email_verified} type={type(user.email_verified).__name__}')
    print(f'is_active: {user.is_active} type={type(user.is_active).__name__}')
    
    # Try password verification
    from src.core.value_objects.password_hash import PasswordHash
    ph = PasswordHash.from_hash_string(user.password_hash)
    result = ph.verify('admin123')
    print(f'Password verify result: {result}')
    
except Exception as e:
    print(f'Error: {e}')
    import traceback
    traceback.print_exc()
finally:
    s.close()
