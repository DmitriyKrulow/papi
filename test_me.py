import urllib.request
import json

# Test /me endpoint
try:
    from src.infrastructure.db.init_db import get_or_create_admin
    from src.presentation.http.routers.auth import _create_access_token
    from datetime import timedelta
    
    admin = get_or_create_admin()
    token = _create_access_token(data={'sub': admin.username}, expires_delta=timedelta(hours=24))
    
    req = urllib.request.Request('http://localhost:8000/api/auth/me')
    req.add_header('Authorization', f'Bearer {token}')
    resp = urllib.request.urlopen(req)
    data = json.loads(resp.read())
    print(f'/me response:')
    print(json.dumps(data, indent=2, ensure_ascii=False))
except Exception as e:
    print(f'Error: {e}')
    import traceback
    traceback.print_exc()
