#!/usr/bin/env bash
# Proves, with FAKE credentials only, that credentials never reach the log:
#  1. malformed database URLs are refused by check-db-url.sh without echoing them;
#  2. a well-formed URL passes and its password is masked;
#  3. real connection failures (wrong password against a LOCAL database) from psql and the
#     Supabase CLI do not print the password.
#   test-credential-hiding.sh <local-db-host:port>     (SUPABASE_CLI pins the CLI version)
# Test passwords start with "Fake" (the only pattern the repository guard allows).
set -euo pipefail
local_hostport="$1"; cli="${SUPABASE_CLI:-supabase@3.5.0}"
here="$(dirname "$0")"
visible() { grep -v '^::add-mask::' || true; } # the runner hides ::add-mask:: commands
expect_hidden() { # $1 output, $2 fake secret, $3 label
  if printf '%s' "$1" | visible | grep -qF -- "$2"; then echo "::error::$3 printed the fake secret"; exit 1; fi
  echo "ok: $3"
}
for case in \
  'postgresql://postgres.fakeref:Fake%#+Pw@Rest9JzzQq@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres|Rest9JzzQq' \
  'postgresql://postgres.fakeref:FakeSym!bol123456789@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres|FakeSym!bol' \
  'postgresql://postgres:FakeDirectPass12345678@db.fakeref.supabase.co:5432/postgres|FakeDirectPass'; do
  url="${case%|*}"; secret="${case##*|}"
  if out=$(SUPABASE_DB_URL="$url" "$here/check-db-url.sh" 2>&1); then
    echo "::error::A malformed URL was accepted"; exit 1
  fi
  expect_hidden "$out" "$secret" "check-db-url refuses a malformed URL"
  printf '%s\n' "$out" | grep -qF -- "::add-mask::" || { echo "::error::no mask emitted"; exit 1; }
done
good='postgresql://postgres.fakeref:FakeGoodPassword1234567890@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres'
out=$(SUPABASE_DB_URL="$good" "$here/check-db-url.sh" 2>&1)
printf '%s\n' "$out" | grep -qxF '::add-mask::FakeGoodPassword1234567890' || { echo "::error::password not masked"; exit 1; }
printf '%s\n' "$out" | grep -qxF '::add-mask::aws-1-ap-northeast-1.pooler.supabase.com' || { echo "::error::host not masked"; exit 1; }
printf '%s\n' "$out" | grep -qxF '::add-mask::fakeref' || { echo "::error::project reference not masked"; exit 1; }
expect_hidden "$out" FakeGoodPassword1234567890 "check-db-url accepts a well-formed URL silently"
wrong="postgresql://postgres:FakeWrongPassword1234567@$local_hostport/postgres"
out=$(psql "$wrong" -c 'select 1' 2>&1 || true)
expect_hidden "$out" FakeWrongPassword1234567 "psql authentication failure"
out=$(npx -y "$cli" db dump --db-url "$wrong" -f /dev/null 2>&1 || true)
expect_hidden "$out" FakeWrongPassword1234567 "supabase db dump authentication failure (deprecated --db-url)"
# The flag the backup now uses (OI-35): no password, and no deprecation warning (that warning
# printed the project reference).
out=$(npx -y "$cli" db dump --remote="$wrong" -f /dev/null 2>&1 || true)
expect_hidden "$out" FakeWrongPassword1234567 "supabase db dump authentication failure (--remote=<url>)"
if printf '%s' "$out" | grep -qi "deprecated"; then echo "::error::--remote=<url> still prints a deprecation warning"; exit 1; fi
echo "ok: --remote=<url> prints no deprecation warning"
out=$(SOURCE_DB_URL="$good" RESTORE_TARGET_LOCAL_ONLY=1 "$here/restore-db.sh" /nonexistent "$good" 2>&1 || true)
expect_hidden "$out" FakeGoodPassword1234567890 "restore-db refusal"
printf '%s' "$out" | grep -q "Restore refused" || { echo "::error::restore-db did not refuse a remote target"; exit 1; }
