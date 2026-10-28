#!/usr/bin/env bash
# Isolated Detroid DBA certification. No GitHub Actions, cloud DB, or deployments.
# Requirements: local node_modules (npm ci), Docker Engine, cached postgres:17-alpine.
# From repo root: bash scripts/detroid-dba-disposable-postgres.sh
set -euo pipefail
cd "$(dirname "$0")/.."
repo_root="$(pwd -P)"
image="${DETROID_PG_IMAGE:-postgres:17-alpine}"
if [[ "$image" != "postgres:17-alpine" ]]; then
  echo "BLOCKED: only pinned postgres:17-alpine is allowed for this DBA test" >&2
  exit 2
fi
for command in node docker; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "BLOCKED: missing $command; no remote fallback or automatic installation" >&2
    exit 2
  fi
done
if [[ ! -d node_modules/@electric-sql/pglite ]]; then
  echo "BLOCKED: PGlite is not installed in this checkout; run npm ci locally" >&2
  exit 2
fi
if ! docker image inspect "$image" >/dev/null 2>&1; then
  echo "BLOCKED: Docker image $image is not cached; review before pulling it" >&2
  exit 2
fi
container="detroid-dba-test-${BASHPID}"
cleanup() {
  docker rm -f "$container" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM
host_sql_dir="$repo_root/supabase/migrations"
case "$(uname -s)" in
  MINGW*|MSYS*)
    # Docker Desktop accepts native Windows sources. Prevent Git Bash from
    # rewriting the Linux container destination /detroid-migrations.
    host_sql_dir="$(cygpath -m "$host_sql_dir")"
    export MSYS_NO_PATHCONV=1
    ;;
esac
# No published host port or external network; mount ONLY SQL read-only.
docker run -d --rm --name "$container" --network none \
  -v "$host_sql_dir:/detroid-migrations:ro" \
  -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=detroid_test_cas \
  "$image" postgres -c port=54322 -c listen_addresses=127.0.0.1 >/dev/null
for i in $(seq 1 60); do
  if docker exec "$container" pg_isready -h 127.0.0.1 -p 54322 -U postgres >/dev/null 2>&1; then
    break
  fi
  if [[ "$i" == 60 ]]; then
    echo "FAIL: disposable PostgreSQL never became ready" >&2
    exit 1
  fi
  sleep 1
done
export DETROID_PG_DOCKER_CONTAINER="$container"
export DETROID_PG_TEST_DISPOSABLE=YES
export DETROID_PG_TEST_DSN="postgresql://postgres@127.0.0.1:54322/detroid_test_cas"
node scripts/detroid-dba-gate.mjs
echo "PASS: local disposable PostgreSQL and PGlite gates completed"
