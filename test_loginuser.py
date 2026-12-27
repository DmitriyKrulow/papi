import sys
sys.path.insert(0, '/app')

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from src.use_cases.auth.login_user import LoginUser

url = 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb'
engine = create_engine(url)
Session = sessionmaker(bind=engine)
s = Session()

try:
    login_user = LoginUser()
    user = login_user(username='admin', password='admin123', db=s, ip_address='127.0.0.1')
    print(f'LoginUser succeeded: {user.username}, role={user.role}')
    print(f'user.last_password_change: {user.last_password_change} type={type(user.last_password_change).__name__}')
    print(f'user.email_verified: {user.email_verified} type={type(user.email_verified).__name__}')
    print(f'user.is_active: {user.is_active} type={type(user.is_active).__name__}')
except Exception as e:
    print(f'LoginUser failed: {e}')
    import traceback
    traceback.print_exc()
finally:
    s.close()
