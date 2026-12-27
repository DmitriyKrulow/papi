import os, json, urllib.request, urllib.error
from jose import jwt
from dotenv import load_dotenv

load_dotenv('/app/.env')
sk = os.getenv('SECRET_KEY')

URLS = [
    '/api/admin/placement-assignments/employees',
    '/api/admin/employees/',
    '/api/admin/employees/options',
]


def probe(u, user):
    tok = jwt.encode({'sub': user, 'exp': 1893456000}, sk, algorithm='HS256')
    req = urllib.request.Request('http://localhost:8000' + u, headers={'Authorization': 'Bearer ' + tok})
    try:
        r = urllib.request.urlopen(req)
        body = r.read().decode()
        return r.status, len(body)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:300]
    except Exception as e:
        return 'ERR', str(e)[:300]


for user in ['admin', 'dkruglov15', 'dkorotkov7', 'nivanov121']:
    print('==', user)
    for u in URLS:
        print('   ', u, probe(u, user))