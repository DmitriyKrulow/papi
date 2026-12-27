import sys
sys.path.insert(0, '/app')

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from src.infrastructure.db.models.user import User
from src.core.services.audit_service import AuditService

url = 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb'
engine = create_engine(url)
Session = sessionmaker(bind=engine)
s = Session()

try:
    audit = AuditService(s)
    audit.log_login(user_id=1, ip_address='127.0.0.1')
    print('log_login succeeded')
except Exception as e:
    print(f'log_login failed: {e}')
    import traceback
    traceback.print_exc()
finally:
    s.close()
