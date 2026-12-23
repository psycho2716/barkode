#!/usr/bin/env bash
# PATCH the hosted project's Auth config with a JSON file (e.g. supabase/templates/auth-email-config.json).
# Needs SUPABASE_ACCESS_TOKEN, or a network proxy that injects it.
set -euo pipefail
PROJECT_REF="${SUPABASE_PROJECT_REF:-lydwdeksznektmfqhvbs}"
auth=()
if [[ -n "${SUPABASE_ACCESS_TOKEN:-}" ]]; then auth=(-H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}"); fi
# The response is the whole Auth config (SMTP settings included), so never print it: only the status,
# and the error message when the request is refused.
body="$(mktemp)"
trap 'rm -f "$body"' EXIT
status="$(curl -sS -o "$body" -w '%{http_code}' -X PATCH "https://api.supabase.com/v1/projects/${PROJECT_REF}/config/auth" \
  -H 'Content-Type: application/json' "${auth[@]}" --data-binary @"$1")"
echo "HTTP ${status}"
if [[ "$status" != 2* ]]; then
  python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("message", "request failed"))' "$body" >&2 || true
  exit 1
fi
