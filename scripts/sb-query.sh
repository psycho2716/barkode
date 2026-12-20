#!/usr/bin/env bash
# Run a SQL file against the hosted barKode project through the Supabase Management API.
# Usage: scripts/sb-query.sh path/to/file.sql
# Needs SUPABASE_ACCESS_TOKEN, or a network proxy that injects it (as in the Claude cloud environment).
set -euo pipefail
PROJECT_REF="${SUPABASE_PROJECT_REF:-lydwdeksznektmfqhvbs}"
file="$1"
auth=()
if [[ -n "${SUPABASE_ACCESS_TOKEN:-}" ]]; then auth=(-H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}"); fi
jq -n --rawfile q "$file" '{query: $q}' |
  curl -sS --fail-with-body -X POST "https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query" \
    -H 'Content-Type: application/json' "${auth[@]}" -d @-
echo
