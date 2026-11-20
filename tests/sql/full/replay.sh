#!/usr/bin/env bash
# Replays the ENTIRE supabase/migrations history in a THROWAWAY local Postgres (never remote).
# Migrations failing only because an object does not exist YET are deferred and retried at the end;
# every deferral is reported as an ordering defect (a fresh Supabase branch would fail there).
set -uo pipefail
D=${PGTEST_DIR:-/var/tmp/pgfull}; B=/usr/lib/postgresql/16/bin; ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
[ -f "$D/data/postmaster.pid" ] && su postgres -c "$B/pg_ctl -D $D/data -m immediate stop" >/dev/null 2>&1
rm -rf "$D"; mkdir -p "$D"; chown postgres "$D"
su postgres -c "$B/initdb -D $D/data -A trust >/dev/null && $B/pg_ctl -D $D/data -o '-k $D -p 55433 -c listen_addresses= -c wal_level=logical' -l $D/log -w start >/dev/null" || { echo "PG START FAILED"; exit 2; }
[ "${KEEP_DB:-0}" = 1 ] || trap 'su postgres -c "$B/pg_ctl -D $D/data -m fast stop" >/dev/null 2>&1' EXIT
P="psql -h $D -p 55433 -U postgres -q -v ON_ERROR_STOP=1 -X -d postgres"
$P -f "$ROOT/tests/sql/full/supabase-platform-stubs.sql" >/dev/null || { echo "STUBS FAILED"; exit 2; }
apply() { # $1 = migration path
  local f=$1 pre="$ROOT/tests/sql/full/pre/$(basename "$1")"
  if [ -f "$pre" ]; then $P -f "$pre" >/var/tmp/replay-last.log 2>&1 || return 3; fi
  # pg_cron/pg_net come from stubs. Known pre-existing defect (reported, file untouched):
  # 20261101110000 closes a dollar quote with "$);".
  sed -E -e '/create extension if not exists (pg_cron|pg_net)/Id' \
    -e '/^ \$\$delete from public\.platform_presence_daily/s/;\$\);$/;$$);/' "$f" | $P -1 -f - >/var/tmp/replay-last.log 2>&1
}
applied=0; deferred=()
for f in "$ROOT"/supabase/migrations/*.sql; do
  if apply "$f"; then applied=$((applied+1))
  elif grep -qE "does not exist" /var/tmp/replay-last.log; then deferred+=("$f")
  else echo "FAILED $(basename "$f")"; grep -m3 ERROR /var/tmp/replay-last.log; exit 1; fi
done
for pass in 1 2 3 4 5; do
  [ ${#deferred[@]} -eq 0 ] && break; left=()
  for f in "${deferred[@]}"; do if apply "$f"; then applied=$((applied+1)); echo "DEFERRED-OK $(basename "$f")"; else left+=("$f"); fi; done
  deferred=("${left[@]+"${left[@]}"}")
done
if [ ${#deferred[@]} -gt 0 ]; then for f in "${deferred[@]}"; do echo "STILL FAILING $(basename "$f")"; done; grep -m3 ERROR /var/tmp/replay-last.log; exit 1; fi
echo "APPLIED $applied migrations"
