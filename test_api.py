import urllib.request
import json

# Test without auth first
try:
    req = urllib.request.Request('http://localhost:8000/api/admin/placement-assignments/employees')
    resp = urllib.request.urlopen(req)
    data = json.loads(resp.read())
    print(f'Without auth - Status: {resp.status}, Count: {len(data)}')
except urllib.error.HTTPError as e:
    print(f'Without auth - Status: {e.code}, Body: {e.read().decode()[:200]}')

# Test with auth
try:
    from src.infrastructure.db.init_db import get_or_create_admin
    admin = get_or_create_admin()
    from src.presentation.http.dependencies.auth import create_access_token
    token = create_access_token(data={'sub': admin.username})
    
    req = urllib.request.Request('http://localhost:8000/api/admin/placement-assignments/employees')
    req.add_header('Authorization', f'Bearer {token}')
    resp = urllib.request.urlopen(req)
    data = json.loads(resp.read())
    print(f'With auth - Status: {resp.status}, Count: {len(data)}')
    if data:
        print(f'  First: {data[0].get("full_name", "N/A")}')
except Exception as e:
    print(f'With auth - Error: {e}')
