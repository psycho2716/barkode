#!/usr/bin/env bash
# Apply one migration file to the hosted project in a transaction and record it in
# supabase_migrations.schema_migrations, the way `supabase db push` would.
# Usage: scripts/apply-migration.sh supabase/migrations/<version>_<name>.sql
set -euo pipefail
file="$1"
base="$(basename "$file" .sql)"
version="${base%%_*}"
name="${base#*_}"
tmp="$(mktemp)"
trap 'rm -f -- "$tmp"' EXIT
{
  echo "begin;"
  cat "$file"
  echo
  echo "create schema if not exists supabase_migrations;"
  echo "create table if not exists supabase_migrations.schema_migrations (version text not null primary key, statements text[], name text);"
  printf "insert into supabase_migrations.schema_migrations (version, name, statements) values ('%s', '%s', array[\$barkode_mig\$" "$version" "$name"
  cat "$file"
  echo "\$barkode_mig\$]);"
  echo "commit;"
} > "$tmp"
"$(dirname "$0")/sb-query.sh" "$tmp"
