#!/usr/bin/env bash
# Safe production compose entry point.
# Always loads the production env file and the current release id so that a
# manual `up` cannot start the app without BWL_DB_PASSWORD (incident 23.12.2026).
# Usage: deploy/ionos/compose.sh up -d --no-deps app
set -euo pipefail
ENV_FILE=${BWL_ENV_FILE:-/etc/blackwaterleaf/production.conf}
CURRENT=${BWL_CURRENT:-/opt/blackwaterleaf/current}
CURRENT=$(readlink -f "$CURRENT")
if [ ! -f "$ENV_FILE" ]; then
  echo "Missing production env file: $ENV_FILE" >&2
  exit 1
fi
cd "$CURRENT/deploy/ionos"
export RELEASE_ID=${RELEASE_ID:-$(basename "$CURRENT")}
exec docker compose -p ionos --env-file "$ENV_FILE" "$@"
