import requests

r = requests.post('http://localhost:8000/api/auth/login', data={'username':'admin','password':'admin123'})
print(f'Login: {r.status_code}')
if r.ok:
    token = r.json()['access_token']
    h = {'Authorization': f'Bearer {token}'}
    
    r2 = requests.get('http://localhost:8000/api/admin/employees/', headers=h)
    print(f'GET /employees/: {r2.status_code}')
    if r2.ok:
        data = r2.json()
        print(f'Count: {len(data["items"])}')
    else:
        print(f'Error: {r2.text[:500]}')
    
    r4 = requests.get('http://localhost:8000/api/admin/placement-assignments/employees', headers=h)
    print(f'GET /placement-assignments/employees: {r4.status_code}')
    if r4.ok:
        data = r4.json()
        print(f'Count: {len(data)}')
    else:
        print(f'Error: {r4.text[:500]}')
else:
    print(f'Login error: {r.text[:200]}')
