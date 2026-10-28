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
container="detroid-dba-test-$$"
shimdir="$(mktemp -d)"
cleanup() {
  docker rm -f "$container" >/dev/null 2>&1 || true
  rm -rf "$shimdir"
}
trap cleanup EXIT INT TERM
# No published host port and no external network. Mount only versioned SQL in read-only mode; never mount .env or app secrets.
docker run -d --rm --name "$container" --network none \
  -v "$repo_root/supabase/migrations:$repo_root/supabase/migrations:ro" \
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
cat > "$shimdir/psql" <<EOF
#!/usr/bin/env bash
exec docker exec -i "$container" psql "\$@"
EOF
chmod 700 "$shimdir/psql"
export PATH="$shimdir:$PATH"
export DETROID_PG_TEST_DISPOSABLE=YES
export DETROID_PG_TEST_DSN="postgresql://postgres@127.0.0.1:54322/detroid_test_cas"
node scripts/detroid-dba-gate.mjs
echo "PASS: local disposable PostgreSQL and PGlite gates completed"
