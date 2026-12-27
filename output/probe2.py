import os, json, urllib.request, urllib.error
from jose import jwt
from dotenv import load_dotenv

load_dotenv('/app/.env')
sk = os.getenv('SECRET_KEY')


def probe(base, u, user):
    tok = jwt.encode({'sub': user, 'exp': 1893456000}, sk, algorithm='HS256')
    req = urllib.request.Request(base + u, headers={'Authorization': 'Bearer ' + tok})
    try:
        r = urllib.request.urlopen(req)
        body = r.read().decode()
        return r.status, body[:400]
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:300]
    except Exception as e:
        return 'ERR', str(e)[:300]


for base in ['http://localhost:8000', 'http://localhost']:
    print('=== base:', base)
    for u in ['/api/admin/placement-assignments/employees', '/api/admin/placements/tree']:
        for user in ['admin', 'nivanov121']:
            print(' ', user, u, probe(base, u, user))