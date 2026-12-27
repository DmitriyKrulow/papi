import sys
sys.path.insert(0, '/app')

from datetime import datetime, timedelta
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from src.infrastructure.db.models.user import User
from src.core.value_objects.password_hash import PasswordHash
from src.presentation.http.schemas.auth import UserToken

url = 'postgresql+psycopg2://postgres:9dv9Fddfds9D@db:5432/papidb'
engine = create_engine(url)
Session = sessionmaker(bind=engine)
s = Session()

try:
    user = s.query(User).filter(User.username == 'admin').first()
    
    # Verify password
    ph = PasswordHash.from_hash_string(user.password_hash)
    assert ph.verify('admin123'), "Password mismatch"
    
    # Build response like the login endpoint does
    PASSWORD_EXPIRE_DAYS = 60
    password_expired = False
    if user.last_password_change:
        days_since_change = (datetime.now() - user.last_password_change).days
        if days_since_change >= PASSWORD_EXPIRE_DAYS:
            password_expired = True
    
    email_verified = bool(user.email_verified)
    
    print(f'password_expired: {password_expired} type={type(password_expired).__name__}')
    print(f'email_verified: {email_verified} type={type(email_verified).__name__}')
    
    # Try to create UserToken
    try:
        token = UserToken(
            access_token="test_token",
            refresh_token="test_refresh",
            token_type="bearer",
            password_expired=password_expired,
            email_verified=email_verified,
        )
        print(f'UserToken created: {token}')
        print(f'UserToken dict: {token.model_dump()}')
    except Exception as e:
        print(f'UserToken creation failed: {e}')
        import traceback
        traceback.print_exc()
    
except Exception as e:
    print(f'Error: {e}')
    import traceback
    traceback.print_exc()
finally:
    s.close()
