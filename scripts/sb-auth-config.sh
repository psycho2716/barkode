#!/usr/bin/env bash
# PATCH the hosted project's Auth config with a JSON file (e.g. supabase/templates/auth-email-config.json).
# Needs SUPABASE_ACCESS_TOKEN, or a network proxy that injects it.
set -euo pipefail
PROJECT_REF="${SUPABASE_PROJECT_REF:-lydwdeksznektmfqhvbs}"
auth=()
if [[ -n "${SUPABASE_ACCESS_TOKEN:-}" ]]; then auth=(-H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}"); fi
curl -sS -X PATCH "https://api.supabase.com/v1/projects/${PROJECT_REF}/config/auth" \
  -H 'Content-Type: application/json' "${auth[@]}" --data-binary @"$1" -w '\nHTTP %{http_code}\n'
