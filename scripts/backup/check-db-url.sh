#!/usr/bin/env bash
# Check SUPABASE_DB_URL (read from the environment, never from arguments) BEFORE any tool
# sees it, and mask its password, user and host in GitHub logs. Tools such as psql echo parts of a
# malformed URL in their errors; on 2026-12-03 a password with URL special characters leaked
# a fragment that way (docs/security/incidents/2026-12-03-db-password-fragment.md).
# Prints nothing derived from the URL except ::add-mask:: commands, which the runner hides.
set -euo pipefail
url="${SUPABASE_DB_URL:-}"
[[ -n "$url" ]] || exit 0
pw=$(printf '%s' "$url" | sed -nE 's|^[a-z]+://[^:/@]+:(.*)@[^@]*$|\1|p')
user=$(printf '%s' "$url" | sed -nE 's|^[a-z]+://([^:/@]+):.*|\1|p')
if [[ -n "$pw" ]]; then echo "::add-mask::$pw"; fi
if [[ -n "$user" ]]; then echo "::add-mask::$user"; fi
# The project reference (pooler user postgres.<ref>) on its own: the Supabase CLI has printed
# it in warnings (OI-35, 2026-12-04). Not a credential, but kept out of the public logs.
ref=$(printf '%s' "$user" | sed -nE 's|^postgres\.([a-z0-9]+)$|\1|p')
if [[ -n "$ref" ]]; then echo "::add-mask::$ref"; fi
# The host is shared per region (no project id), but it is part of the connection string and
# the Supabase CLI prints it ("Target: custom Postgres (host:port)"): mask it too.
host=$(printf '%s' "$url" | sed -nE 's|^[a-z]+://.*@([^:/?@]+).*|\1|p')
if [[ -n "$host" ]]; then echo "::add-mask::$host"; fi
shape='^postgresql://postgres\.[a-z0-9]+:[A-Za-z0-9]{16,}@aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com:5432/postgres$'
if ! [[ "$url" =~ $shape ]]; then
  echo "::error::SUPABASE_DB_URL has the wrong form. Expected the Session pooler URI (…pooler.supabase.com:5432/postgres) with a password of at least 16 letters and digits only (no symbols, no [YOUR-PASSWORD]). Nothing was sent to the database."
  exit 1
fi
