from src.infrastructure.db.init_db import get_or_create_admin
from src.presentation.http.routers.auth import _create_access_token
from datetime import timedelta
import http.client
import json

admin = get_or_create_admin()
token = _create_access_token(data={'sub': admin.username}, expires_delta=timedelta(hours=24))

conn = http.client.HTTPConnection('localhost', 8000)
conn.request('GET', '/api/auth/me', headers={'Authorization': f'Bearer {token}'})
resp = conn.getresponse()
print(f'Status: {resp.status}')
body = resp.read().decode()
print(f'Body: {body[:500]}')
conn.close()
