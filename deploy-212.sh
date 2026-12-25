#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
wrangler=./node_modules/.bin/wrangler
node taskflow-api/test.js
VITE_TASKFLOW_API_URL="" npm --prefix my-app run build
if [[ ${1:-} == --dry-run ]]; then
  exec "$wrangler" deploy --config wrangler.jsonc --dry-run
fi
"$wrangler" whoami || "$wrangler" login
"$wrangler" deploy --config wrangler.jsonc --message "Complete KP 2-12 TaskFlow"
