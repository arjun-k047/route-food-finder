#!/usr/bin/env bash
# Scan staged changes for secrets. Uses gitleaks (local binary or Docker image)
# and always runs a grep pass for common key patterns as a second check.
set -euo pipefail
root="$(git rev-parse --show-toplevel)"
cd "$root"

status=0
if command -v gitleaks >/dev/null 2>&1; then
  gitleaks git --pre-commit --staged --redact --no-banner . || status=1
elif command -v docker >/dev/null 2>&1; then
  docker run --rm -v "$root:/repo:ro" -w /repo zricethezav/gitleaks:latest \
    git --pre-commit --staged --redact --no-banner /repo || status=1
else
  echo "gitleaks not available; relying on grep scan only" >&2
fi

pattern='AIza[0-9A-Za-z_-]{35}|-----BEGIN [A-Z ]*PRIVATE KEY-----|"private_key_id"|rediss?://[^:@/ ]+:[^@ ]{8,}@|ghp_[0-9A-Za-z]{36}|xox[baprs]-[0-9A-Za-z-]+'
if git diff --cached --name-only --diff-filter=ACM -z \
  | grep -zv '^scripts/scan-secrets\.sh$' \
  | xargs -0 -r grep -nIE "$pattern" -- 2>/dev/null \
  | grep -v 'replace-with-'; then
  echo "grep scan: possible secret found in staged files" >&2
  status=1
fi

if git diff --cached --name-only | grep -qE '(^|/)\.env$'; then
  echo "refusing to commit a .env file" >&2
  status=1
fi

[ "$status" -eq 0 ] && echo "secret scan: clean"
exit "$status"
