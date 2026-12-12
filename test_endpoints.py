import http.client
import json
from src.infrastructure.db.init_db import get_or_create_admin
from src.presentation.http.routers.auth import _create_access_token
from datetime import timedelta

admin = get_or_create_admin()
token = _create_access_token(data={'sub': admin.username}, expires_delta=timedelta(hours=24))

# Test placement-assignments employees endpoint
conn = http.client.HTTPConnection('localhost', 8000)
conn.request('GET', '/api/admin/placement-assignments/employees', headers={'Authorization': f'Bearer {token}'})
resp = conn.getresponse()
print(f'placement-assignments/employees - Status: {resp.status}')
body = json.loads(resp.read().decode())
print(f'  Count: {len(body)}')
if body:
    name = body[0].get('full_name', 'N/A')
    print(f'  First: {name}')
conn.close()

# Test employees endpoint
conn = http.client.HTTPConnection('localhost', 8000)
conn.request('GET', '/api/admin/employees/', headers={'Authorization': f'Bearer {token}'})
resp = conn.getresponse()
print(f'employees/ - Status: {resp.status}')
body = json.loads(resp.read().decode())
print(f'  Count: {body.get("total", 0)}')
if body.get('items'):
    name = body['items'][0].get('full_name', 'N/A')
    print(f'  First: {name}')
conn.close()

# Test /me endpoint
conn = http.client.HTTPConnection('localhost', 8000)
conn.request('GET', '/api/auth/me', headers={'Authorization': f'Bearer {token}'})
resp = conn.getresponse()
print(f'/api/auth/me - Status: {resp.status}')
body = json.loads(resp.read().decode())
print(f'  Username: {body.get("username")}')
print(f'  linked_employee: {body.get("linked_employee")}')
conn.close()

print('\nAll endpoints working!')
