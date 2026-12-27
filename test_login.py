import traceback
import requests

try:
    r = requests.post('http://localhost:8000/api/auth/login', 
                      data={'username': 'admin', 'password': 'admin123'})
    print(f'Status: {r.status_code}')
    print(f'Body: {r.text}')
    if r.status_code == 500:
        print('ERROR 500 - checking traceback...')
except Exception as e:
    print(f'Exception: {e}')
    traceback.print_exc()
