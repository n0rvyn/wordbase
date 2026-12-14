"""Called under rebuild.sh's release lock. Only installed theme IDs enter the build."""
import ctypes
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request


def exchange(left, right):
    """Swap two directories without a missing-dist interval or a symlink."""
    libc = ctypes.CDLL(None, use_errno=True)
    a, b = os.fsencode(left), os.fsencode(right)
    if sys.platform == 'darwin':
        code = libc.renamex_np(a, b, 2)
    else:
        code = libc.renameat2(-100, a, -100, b, 2)
    if code:
        raise OSError(ctypes.get_errno(), 'Could not exchange theme builds')


def marker(html):
    match = re.search(r'<html[^>]* data-site-theme="([a-z0-9-]+)"', html)
    return match[1] if match else None


def validate(folder, theme, live):
    required = ['index.html', 'en.html', 'writing.html', 'apps.html', 'podcast.html',
                'admin/settings.html', 'search.html', 'rss.xml', 'sitemap.xml', 'search-index.json']
    for path in required:
        if not (folder / path).is_file() or not (folder / path).stat().st_size:
            raise ValueError('Missing output: ' + path)
    # A theme change cannot remove existing public routes. Pending content changes
    # can be published independently through the ordinary content worker.
    for old in live.rglob('*.html'):
        if not (folder / old.relative_to(live)).is_file():
            raise ValueError('Public route missing: ' + str(old.relative_to(live)))
    for file in folder.rglob('*.html'):
        if file.relative_to(folder).parts[0] in ('admin', 'admin.html'):
            continue
        html = file.read_text()
        if marker(html) != theme or 'id="main"' not in html or 'rel="canonical"' not in html:
            raise ValueError('Invalid public page: ' + file.name)
        for asset in re.findall(r'(?:src|href)="(/_astro/[^"]+)"', html):
            if not (folder / asset[1:]).is_file():
                raise ValueError('Missing compiled asset')
    for item in json.loads((folder / 'search-index.json').read_text()):
        if not item['path'].startswith('/'):
            raise ValueError('Unexpected search path')


def verify_live(folder, theme, origin):
    if marker((folder / 'index.html').read_text()) != theme:
        raise ValueError('Installed theme readback failed')
    for path in ('/', '/writing', '/apps', '/podcast', '/en'):
        req = urllib.request.Request(origin + path + '?release=' + str(time.time_ns()),
                                     headers={'Cache-Control': 'no-cache'})
        with urllib.request.urlopen(req, timeout=10) as response:
            if response.status != 200 or marker(response.read(4096).decode(errors='ignore')) != theme:
                raise ValueError('Published theme verification failed at ' + path)


def promote(candidate, live, previous, theme, origin):
    exchange(candidate, live)
    try:
        verify_live(live, theme, origin)
        if previous.exists():
            exchange(candidate, previous)
        else:
            candidate.rename(previous)
    except BaseException:
        exchange(candidate, live)
        raise


def run(root):
    web = root / 'packages/web'
    request = root / 'packages/api/data/.theme-request'
    state = web / '.theme-state'
    state.mkdir(exist_ok=True, mode=0o755)
    live = web / 'dist'
    job = {}

    def record(status, error=None):
        pending = state / 'status.tmp'
        pending.write_text(json.dumps(dict(job, status=status, error=error)))
        pending.replace(state / 'status.json')

    try:
        if request.is_symlink():
            raise ValueError('Invalid request')
        raw = json.loads(request.read_text())
        theme, action = raw['theme'], raw['action']
        if not re.fullmatch('[a-z][a-z0-9-]*', theme) or action not in ('preview', 'activate'):
            raise ValueError('Unknown theme request')
        directory = web / 'src/themes' / theme
        if directory.is_symlink() or json.loads((directory / 'theme.json').read_text())['id'] != theme:
            raise ValueError('Unknown theme')
        job = dict(id=raw['id'], theme=theme, action=action)
        record('building')
        with tempfile.TemporaryDirectory(dir=state, prefix='stage-') as stage:
            candidate = Path(stage) / 'dist'
            subprocess.run(['pnpm', 'build', '--outDir', str(candidate)], cwd=web, check=True,
                           env=dict(os.environ, WORDBASE_THEME=theme, ASTRO_TELEMETRY_DISABLED='1'))
            validate(candidate, theme, live)
            if action == 'preview':
                preview = state / 'preview'
                if preview.exists():
                    exchange(candidate, preview)
                else:
                    candidate.rename(preview)
            else:
                origin = json.loads((root / 'content/site-origin.json').read_text())['canonical'].rstrip('/')
                if sys.platform == 'linux':
                    subprocess.run(['chown', '-R', 'caddy:caddy', str(candidate)], check=True)
                    if shutil.which('selinuxenabled') and subprocess.run(['selinuxenabled']).returncode == 0:
                        subprocess.run(['chcon', '-R', '--reference=' + str(live), str(candidate)], check=True)
                promote(candidate, live, state / 'previous', theme, origin)
        record('success')
    except Exception as exc:
        record('failed', str(exc)[:400])
        raise
    finally:
        request.unlink(missing_ok=True)


if __name__ == '__main__':
    run(Path(sys.argv[1]).resolve(strict=True))
