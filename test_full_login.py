import sys
sys.path.insert(0, '/app')

from datetime import datetime, timedelta
from sqlalchemy import create_engine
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
    
    # Simulate the login endpoint logic
    PASSWORD_EXPIRE_DAYS = 60
    password_expired = False
    if user.last_password_change:
        days_since_change = (datetime.now() - user.last_password_change).days
        if days_since_change >= PASSWORD_EXPIRE_DAYS:
            password_expired = True
    
    email_verified = bool(user.email_verified)
    
    # Create access token
    from jose import jwt
    from src.presentation.http.dependencies.auth import SECRET_KEY, ALGORITHM
    
    access_token_expires = timedelta(minutes=30)
    expire = datetime.utcnow() + access_token_expires
    access_token = jwt.encode(
        {"sub": user.username, "role": user.role, "exp": expire},
        SECRET_KEY, algorithm=ALGORITHM
    )
    
    refresh_expires = timedelta(days=7)
    refresh_expire = datetime.utcnow() + refresh_expires
    refresh_token = jwt.encode(
        {"sub": user.username, "type": "refresh", "exp": refresh_expire},
        SECRET_KEY, algorithm=ALGORITHM
    )
    
    print(f'access_token type: {type(access_token).__name__}')
    print(f'refresh_token type: {type(refresh_token).__name__}')
    print(f'password_expired type: {type(password_expired).__name__}')
    print(f'email_verified type: {type(email_verified).__name__}')
    
    # Try to create UserToken
    token = UserToken(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        password_expired=password_expired,
        email_verified=email_verified,
    )
    
    # Try to serialize to JSON
    import json
    from pydantic.json import pydantic_encoder
    data = token.model_dump()
    print(f'Data: {data}')
    
    # Try JSON serialization
    json_str = json.dumps(data, default=pydantic_encoder)
    print(f'JSON: {json_str[:100]}...')
    
except Exception as e:
    print(f'Error: {e}')
    import traceback
    traceback.print_exc()
finally:
    s.close()
