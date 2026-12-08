#!/bin/bash
# fal.sh <model-id> '<json input>' | @file.json  -> prints the result JSON. Needs curl + jq, and FAL_KEY in the environment (or in the file named by FAL_ENV).
set -euo pipefail
if [ -z "${FAL_KEY:-}" ]; then set -a; . "${FAL_ENV:-$HOME/.config/media-gen/env}"; set +a; fi
MODEL="$1"; BODY="$2"
# Lab rule: fal.ai is for 3D and other things Gemini and Suno can't do. Images go to Gemini (media-gen skill),
# music and sound effects to Suno. Refuse those here so no one spends fal credit on them by accident.
case "$MODEL" in
  *nano-banana*|*flux*|*imagen*|*recraft*|*ideogram*|*stable-diffusion*|*sdxl*|*text-to-image*|*image-edit*|*elevenlabs*|*music*|*sound-effects*|*tts*|*audio*|*lyria*|*suno*)
    echo "fal.sh: refusing $MODEL. Images use Gemini and music/sfx use Suno (media-gen skill); fal is for 3D and the rest. Ask the user if you really need it." >&2; exit 3 ;;
esac
SUB=$(curl -sS -X POST "https://queue.fal.run/$MODEL" -H "Authorization: Key $FAL_KEY" -H "Content-Type: application/json" --data-binary "$BODY")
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
