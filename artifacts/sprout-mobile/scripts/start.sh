#!/bin/bash
# Wait for the port to be free (max 15 seconds) before starting Expo
PORT="${PORT:-19971}"
for i in $(seq 1 15); do
  if ! nc -z 127.0.0.1 "$PORT" 2>/dev/null; then
    break
  fi
  sleep 1
done

exec pnpm exec expo start --localhost --port "$PORT"
