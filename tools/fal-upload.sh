#!/bin/bash
# fal-upload.sh <file>  -> prints a fal-hosted URL for it (for endpoints that need an image URL)
set -euo pipefail
if [ -z "${FAL_KEY:-}" ]; then set -a; . "${FAL_ENV:-$HOME/.config/media-gen/env}"; set +a; fi
F="$1"; case "$F" in *.png) CT=image/png ;; *.jpg|*.jpeg) CT=image/jpeg ;; *) CT=application/octet-stream ;; esac
R=$(curl -sS -X POST "https://rest.alpha.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3" -H "Authorization: Key $FAL_KEY" -H "Content-Type: application/json" -d "$(jq -n --arg c "$CT" --arg n "$(basename "$F")" '{content_type:$c,file_name:$n}')")
UP=$(jq -r '.upload_url // empty' <<<"$R"); URL=$(jq -r '.file_url // empty' <<<"$R")
[ -n "$UP" ] || { echo "upload init failed: $(cut -c1-300 <<<"$R")" >&2; exit 1; }
curl -sS -X PUT "$UP" -H "Content-Type: $CT" --data-binary @"$F" -o /dev/null
echo "$URL"
