#!/bin/bash
# Applies every repo migration in filename order on a fresh local database; stops at the first failure.
P="psql -h ${PGHOST:-/var/tmp/garciloga-pg} -p ${PGPORT:-54329} -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "drop database if exists garciloga" -c "create database garciloga" >/dev/null
$P -d garciloga -f "$(dirname "$0")/shim.sql" >/dev/null || exit 1
n=0
for f in $(ls "$(dirname "$0")/../../../supabase/migrations"/*.sql | sort); do
  case "$(basename $f)" in 20261008081159_*)
    # The seat-billing migration requires exactly one platform owner (as in production).
    $P -d garciloga -c "insert into auth.users(id,email) values ('00000000-0000-4000-8000-0000000000aa','owner@garciloga-qa.test') on conflict do nothing; update public.profiles set role='owner' where id='00000000-0000-4000-8000-0000000000aa';" >/dev/null || exit 1;;
  esac
  if ! out=$(sed -E "s/^create extension if not exists pg_cron.*;//I" "$f" | $P -1 -d garciloga 2>&1); then echo "FAIL $(basename $f)"; echo "$out" | grep -m3 -E "ERROR|LINE"; exit 1; fi
  n=$((n+1))
done
echo "applied $n migrations"
