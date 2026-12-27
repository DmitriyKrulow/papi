import requests

# Test login first
r = requests.post('http://localhost:8000/api/auth/login', data={'username':'admin','password':'admin123'})
print(f'Login: {r.status_code}')
if r.ok:
    token = r.json()['access_token']
    h = {'Authorization': f'Bearer {token}'}
    
    # Test GET /api/admin/employees/
    r2 = requests.get('http://localhost:8000/api/admin/employees/', headers=h)
    print(f'GET /employees/: {r2.status_code}')
    if r2.ok:
        data = r2.json()
        print(f'Count: {len(data["items"])}')
        for e in data['items']:
            print(f'  - {e["full_name"]}')
    else:
        print(f'Error: {r2.text[:500]}')
    
    # Test GET /api/admin/employees/options
    r3 = requests.get('http://localhost:8000/api/admin/employees/options', headers=h)
    print(f'GET /employees/options: {r3.status_code}')
    if r3.ok:
        data = r3.json()
        print(f'Count: {len(data)}')
    else:
        print(f'Error: {r3.text[:500]}')
    
    # Test GET /api/admin/placement-assignments/employees
    r4 = requests.get('http://localhost:8000/api/admin/placement-assignments/employees', headers=h)
    print(f'GET /placement-assignments/employees: {r4.status_code}')
    if r4.ok:
        data = r4.json()
        print(f'Count: {len(data)}')
    else:
        print(f'Error: {r4.text[:500]}')
