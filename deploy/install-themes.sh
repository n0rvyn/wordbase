#!/bin/bash
# Pinned upgrade of an existing WordBase installation. No migrations, dependency
# changes, shared web server changes or edits to runtime security configuration.
set -euo pipefail
umask 022
old=$1
target=$2
data=packages/api/data
unit=/etc/systemd/system/wordbase-rebuild.path
[[ $(git branch --show-current) == main && $(git rev-parse HEAD) == "$old" ]]
git merge-base --is-ancestor "$old" "$target"
[[ $(node --version) == v24.* && $(pnpm --version) == 10.28.2 ]]
for lock in .deployment.lock .release.lock; do [[ ! -L "$data/$lock" ]]; done
exec 8>"$data/.deployment.lock"
flock -n 8
python3 - "$target" <<'PY'
from pathlib import Path
from deploy.release_guard import inventory, dependencies
import sys
root = Path.cwd()
inventory(root)
dependencies(root,sys.argv[1])
PY
git diff --exit-code --quiet "$old" "$target" -- packages/api/src/db deploy/wordbase-api.service deploy/wordbase-rebuild.service
cmp deploy/wordbase-rebuild.path "$unit"
systemctl is-active --quiet wordbase-api
systemctl is-active --quiet wordbase-rebuild.path
curl -fsS http://127.0.0.1:4100/health >/dev/null
stage=$(mktemp -d "$PWD/.release-stage.XXXXXXXX")
echo "Retained recovery artifacts: $stage"
cp -p "$unit" "$stage/original.path"
swapped=0
advanced=0
updated=0
recover(){
  local result=$?
  trap - EXIT INT TERM
  set +e
  if (( result != 0 )); then
    if (( swapped )); then
      python3 - "$stage" <<'PY' || result=1
from runpy import run_path
from pathlib import Path
import sys
run_path('deploy/theme-release.py')['exchange'](Path(sys.argv[1])/'web-dist',Path('packages/web/dist'))
PY
    fi
    if (( updated )); then
      mv packages/api/dist "$stage/failed-api"
      mv "$stage/old-api" packages/api/dist
      cp -p "$stage/original.path" "$unit"
      systemctl daemon-reload
      systemctl restart wordbase-api
    fi
    if (( advanced )); then
      # Only move back the just-installed, unchanged fast forward.
      if [[ $(git rev-parse HEAD) == "$target" ]] && git diff --quiet && git diff --cached --quiet; then
        git read-tree -u -m "$target" "$old" && git update-ref refs/heads/main "$old" "$target"
      fi
    fi
  fi
  exec 9>&-
  systemctl start wordbase-rebuild.path || result=1
  exit "$result"
}
trap recover EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
systemctl stop wordbase-rebuild.path
exec 9>"$data/.release.lock"
flock -w 300 9
[[ ! -e "$data/.theme-request" && $(git rev-parse HEAD) == "$old" ]]
git merge --ff-only "$target"
advanced=1
export ASTRO_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=512
pnpm --filter api exec tsc --outDir "$stage/api-dist"
# Build the initial release with the current content API. No service interruption
# while the static renderer prepares all public pages.
pnpm --filter web build --outDir "$stage/web-dist"
python3 - "$stage" <<'PY'
from runpy import run_path
from pathlib import Path
import sys
tools=run_path('deploy/theme-release.py')
live=Path('packages/web/dist')
theme=tools['marker']((live/'index.html').read_text()) or 'classic'
tools['validate'](Path(sys.argv[1])/'web-dist',theme,live)
PY
chmod --reference=packages/api/dist "$stage/api-dist"
chown -R caddy:caddy "$stage/api-dist" "$stage/web-dist"
chcon -R --reference=packages/web/dist "$stage/web-dist"
chcon -R --reference=packages/api/dist "$stage/api-dist"
mv packages/api/dist "$stage/old-api"
updated=1
mv "$stage/api-dist" packages/api/dist
install -m 0644 deploy/wordbase-rebuild.path "$unit"
systemctl daemon-reload
systemctl restart wordbase-api
for i in {1..30}; do
  if curl -fsS http://127.0.0.1:4100/health >/dev/null 2>&1; then break; fi
  sleep 1
done
[[ $(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:4100/api/settings/themes) = 401 ]]
python3 - "$stage" <<'PY'
from runpy import run_path
from pathlib import Path
import sys
run_path('deploy/theme-release.py')['exchange'](Path(sys.argv[1])/'web-dist',Path('packages/web/dist'))
PY
swapped=1
python3 - <<'PY'
from runpy import run_path
from pathlib import Path
import json
r=run_path('deploy/theme-release.py')
live=Path('packages/web/dist')
origin=json.loads(Path('content/site-origin.json').read_text())['canonical']
r['verify_live'](live,r['marker']((live/'index.html').read_text()),origin)
PY
systemctl is-active --quiet wordbase-api
echo 'Theme manager installed and current public theme verified.'
