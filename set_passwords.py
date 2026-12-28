"""Fixes the three passwords into the website (docs/config.js) and publishes it.

Run it yourself: the passwords are typed hidden and are never saved, only salted hashes are.
Run it again whenever you want to change them.
To set only some of them and keep the rest:  python set_passwords.py cashier
"""
import base64, getpass, hashlib, json, pathlib, re, secrets, subprocess, sys, time

ROOT = pathlib.Path(__file__).resolve().parent
ROLES = [('manager', 'Manager'), ('admin', 'Admin'), ('staff', 'Staff (stocktaking)'), ('cashier', 'Cashier')]
ITERATIONS = 50000
MIN_LENGTH = 10


def hash_password(password, salt, iterations=ITERATIONS):
    # must match hash_() in src/Auth.gs
    value = salt + '|' + password
    for _ in range(iterations):
        value = base64.b64encode(hashlib.sha256((value + salt).encode('utf-8')).digest()).decode('ascii')
    return value


def read_auth(path):
    found = re.search(r'window\.CAIROKKA_AUTH = (\{.*\});', path.read_text(encoding='utf-8'))
    return json.loads(found.group(1)) if found else {}


def make_auth(passwords, keep=None):
    auth = dict(keep or {})
    auth['version'] = int(time.time())
    for role, password in passwords.items():
        salt = secrets.token_hex(16)
        auth[role] = {'salt': salt, 'hash': hash_password(password, salt), 'n': ITERATIONS}
    return auth


def write_config(auth, path):
    text = path.read_text(encoding='utf-8')
    text = re.sub(r'\n*// passwords-start.*?// passwords-end\n?', '\n', text, flags=re.S).rstrip() + '\n'
    text += '\n// passwords-start (written by set_passwords.py)\nwindow.CAIROKKA_AUTH = %s;\n// passwords-end\n' % json.dumps(auth)
    path.write_text(text, encoding='utf-8', newline='\n')


def ask(roles, keep):
    print('Type each password, then Enter. Nothing shows while you type.')
    print('At least %d characters: English letters, numbers and symbols.\n' % MIN_LENGTH)
    passwords = {}
    for role, label in roles:
        while True:
            first = getpass.getpass('%s password: ' % label)
            if len(first) < MIN_LENGTH or not all(32 <= ord(c) < 127 for c in first):
                print('  Use at least %d English characters.' % MIN_LENGTH)
            elif first in passwords.values() or any(
                    hash_password(first, k['salt'], k['n']) == k['hash'] for k in keep.values()):
                print('  Each user needs a different password.')
            elif getpass.getpass('  repeat it: ') != first:
                print('  The two did not match, try again.')
            else:
                passwords[role] = first
                break
    return passwords


def git(*args):
    subprocess.run(['git', '-C', str(ROOT), '-c', 'user.name=Cairokka', '-c', 'user.email=cairokka@example.invalid', *args], check=True)


def main():
    config = ROOT / 'docs' / 'config.js'
    names = [r for r, _ in ROLES]
    wanted = [a.lower() for a in sys.argv[1:]] or names
    if any(w not in names for w in wanted):
        sys.exit('Users are: ' + ', '.join(names))
    old = read_auth(config)
    keep = {r: old[r] for r in names if r in old and r not in wanted}
    passwords = ask([(r, label) for r, label in ROLES if r in wanted], keep)
    print('\nSaving...')
    write_config(make_auth(passwords, keep), config)
    git('add', 'docs/config.js')
    git('commit', '-q', '-m', 'Set the website passwords')
    git('push', '-q')
    print('Done. The website uses the new passwords within about 10 minutes.')


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        sys.exit('\nCancelled, nothing changed.')
    except subprocess.CalledProcessError:
        sys.exit('\nSaved on this computer, but publishing to GitHub failed.')
