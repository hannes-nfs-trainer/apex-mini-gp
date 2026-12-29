#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
MSG="${1:-Update APEX MINI GP}"

# 1. JS syntax check across all modules + Service Worker
for f in sw.js js/*.js; do
  node --check "$f"
done

# 2. Auto-increment cache version in sw.js & index.html so iPhone PWA updates automatically
CUR_VER=$(sed -n "s/.*apex-mini-gp-v\([0-9]*\).*/\1/p" sw.js | head -n 1)
NEXT_VER=$((CUR_VER + 1))

python3 - "$CUR_VER" "$NEXT_VER" <<'PY'
import sys, pathlib
cur, nxt = sys.argv[1], sys.argv[2]
for fname, old, new in [
    ("sw.js", f"apex-mini-gp-v{cur}", f"apex-mini-gp-v{nxt}"),
    ("index.html", f"?v={cur}", f"?v={nxt}"),
]:
    p = pathlib.Path(fname)
    p.write_text(p.read_text(encoding="utf-8").replace(old, new), encoding="utf-8")
PY

# 3. Commit & push to GitHub Pages (auto-deploys in ~20-30s)
git add -A
if git diff --cached --quiet; then
  echo "Keine Änderungen zum Hochladen."
  exit 0
fi

git commit -m "${MSG} (v${NEXT_VER})"
git push origin main
echo "Live-Update v${NEXT_VER} hochgeladen -> https://hannes-nfs-trainer.github.io/apex-mini-gp/"
