#!/bin/sh
# Runs the site and the capture worker in one container (see Dockerfile.render).
# The container stops when the site stops; the worker is restarted if it crashes.
export APP_URL="${APP_URL:-$RENDER_EXTERNAL_URL}"
WORKER_DIR="${WORKER_DIR:-/worker}"

node --max-old-space-size=200 server.js &
web=$!
trap 'kill -TERM $web 2>/dev/null' TERM INT

(
  # The site applies database migrations on start, so wait until it answers
  until node -e "fetch('http://127.0.0.1:${PORT:-10000}/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; do
    kill -0 $web 2>/dev/null || exit 1
    sleep 1
  done
  cd "$WORKER_DIR" || exit 1
  node seed.mjs   # does nothing if the admin and items already exist
  while kill -0 $web 2>/dev/null; do
    node --max-old-space-size=128 worker.mjs
    sleep 5
  done
) &

wait $web
