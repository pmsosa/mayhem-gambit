#!/bin/sh
# tests/run.sh <url-query> <w> <h> '<json steps>'   screenshots land in tests/out
cd "$(dirname "$0")/.." && "${BROWSER_RUN:-$HOME/.local/bin/browser-run}" --network host -v "$PWD/tests:/t" "${BROWSER_IMAGE:-lab-browser}" python /t/steps.py "http://localhost:9340/?$1" /t/out "$2" "$3" "$4" 2>&1 | tail -12
