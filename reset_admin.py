import sys
sys.path.insert(0, '/app')

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from src.core.value_objects.password_hash import PasswordHash

url = 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb'
engine = create_engine(url)
Session = sessionmaker(bind=engine)
s = Session()

try:
    # Reset admin password to admin123
    new_hash = str(PasswordHash.from_plain_password('admin123'))
    s.execute(text("UPDATE users SET password_hash = :ph, last_password_change = NOW() WHERE username = 'admin'"), {'ph': new_hash})
    s.commit()
    print('Admin password reset to admin123')
    
    # Verify
    from src.infrastructure.db.models.user import User
    user = s.query(User).filter(User.username == 'admin').first()
    ph = PasswordHash.from_hash_string(user.password_hash)
    result = ph.verify('admin123')
    print(f'Password verify: {result}')
    
except Exception as e:
    print(f'Error: {e}')
    import traceback
    traceback.print_exc()
finally:
    s.close()
