import sys
import traceback
import requests
from io import StringIO

# Capture stderr
old_stderr = sys.stderr
sys.stderr = StringIO()

try:
    r = requests.post('http://localhost:8000/api/auth/login', 
                      data={'username': 'admin', 'password': 'admin123'})
    print(f'Status: {r.status_code}', file=sys.stderr)
    print(f'Body: {r.text}', file=sys.stderr)
except Exception as e:
    print(f'Exception: {e}', file=sys.stderr)
    traceback.print_exc(file=sys.stderr)

# Get stderr
stderr_output = sys.stderr.getvalue()
sys.stderr = old_stderr

# Write to a file
with open('/tmp/login_error.txt', 'w') as f:
    f.write(stderr_output)

print('Done. Check /tmp/login_error.txt')
