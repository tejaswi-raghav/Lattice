#!/usr/bin/env bash
# Runs the authorization suite against a throwaway PostgreSQL cluster.
# Set TEST_DATABASE_URL yourself to use an existing empty database instead.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -n "${TEST_DATABASE_URL:-}" ]; then exec node --test test/*.test.js; fi
BIN="$(pg_config --bindir 2>/dev/null || ls -d /usr/lib/postgresql/*/bin | tail -1)"
DIR="$(mktemp -d)"
PORT="${PGTEST_PORT:-54329}"
RUN=()
if [ "$(id -u)" = 0 ]; then chown postgres "$DIR"; RUN=(su postgres -s /bin/bash -c); fi
pg() { if [ ${#RUN[@]} -gt 0 ]; then "${RUN[@]}" "$*"; else bash -c "$*"; fi; }
pg "$BIN/initdb -D $DIR/data -U postgres --auth=trust >/dev/null"
pg "$BIN/pg_ctl -D $DIR/data -o '-p $PORT -k $DIR -c listen_addresses=127.0.0.1' -l $DIR/log -w start >/dev/null"
trap 'pg "$BIN/pg_ctl -D $DIR/data -m fast stop >/dev/null"; rm -rf "$DIR"' EXIT
TEST_DATABASE_URL="postgres://postgres@127.0.0.1:$PORT/postgres" node --test test/*.test.js
