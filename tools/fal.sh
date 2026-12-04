#!/bin/bash
# fal.sh <model-id> '<json input>'  -> prints the result JSON. Needs curl + jq, and FAL_KEY in the environment (or in the file named by FAL_ENV).
set -euo pipefail
if [ -z "${FAL_KEY:-}" ]; then set -a; . "${FAL_ENV:-$HOME/.config/media-gen/env}"; set +a; fi
MODEL="$1"; BODY="$2"
SUB=$(curl -sS -X POST "https://queue.fal.run/$MODEL" -H "Authorization: Key $FAL_KEY" -H "Content-Type: application/json" -d "$BODY")
SURL=$(jq -r '.status_url // empty' <<<"$SUB"); RURL=$(jq -r '.response_url // empty' <<<"$SUB")
[ -n "$SURL" ] || { echo "submit failed: $SUB" >&2; exit 1; }
T0=$(date +%s)
while :; do
  ST=$(curl -sS -H "Authorization: Key $FAL_KEY" "$SURL")
  S=$(jq -r '.status // empty' <<<"$ST")
  [ "$S" = COMPLETED ] && break
  [ $(( $(date +%s) - T0 )) -gt 1500 ] && { echo "timeout $MODEL" >&2; exit 1; }
  sleep 4
done
echo "[$MODEL] $(( $(date +%s) - T0 ))s inference=$(jq -r '.metrics.inference_time // "?"' <<<"$ST")" >&2
curl -sS -H "Authorization: Key $FAL_KEY" "$RURL"
