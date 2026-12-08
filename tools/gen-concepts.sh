#!/bin/bash
# Concept art for the 18 pieces. gen-concepts.sh base|variant [ids...]
# Bases are drawn from text; variants are edits of their type's base image, so the type's "tell" stays identical.
# Uses Google's image model directly (the same one fal resells as nano-banana).
cd "$(dirname "$0")/.."; MODE="$1"; shift; IDS="$*"; mkdir -p gen/concept2
RULES='No separate pedestal and no disc base: the body itself widens at the bottom into a low round foot. No thin parts, no sticks, nothing held away from the body, nothing floating. Big simple shapes that read as a black silhouette. Flat 2D hand-drawn comic book ink illustration (not a photo, not a 3D render) of a chunky toy-like chess piece figurine: thick black ink outlines, sparse hatching, flat cel shading, wasteland scrap-punk materials, neutral palette of bone white, pale steel, tan canvas and dark leather. Near-orthographic three-quarter front view, whole figure, centred, plain pure white background, no shadow, no text.'
# Gemini image model (key in ~/.config/media-gen/env as GEMINI_API_KEY): gem <out.png> "<prompt>" [reference.png]
gem() { out="$1"; prompt="$2"; ref="${3:-}"; R=$(mktemp); H=$(mktemp); B=$(mktemp)
  ( set -a; . "${FAL_ENV:-$HOME/.config/media-gen/env}"; set +a; printf 'x-goog-api-key: %s\n' "$GEMINI_API_KEY" > "$H" )
  if [ -n "$ref" ]; then base64 -w0 "$ref" > "$B.b64"; jq -n --arg p "$prompt" --rawfile d "$B.b64" '{contents:[{parts:[{inlineData:{mimeType:"image/png",data:$d}},{text:$p}]}], generationConfig:{responseModalities:["IMAGE"], imageConfig:{aspectRatio:"1:1"}}}' > "$B"
  else jq -n --arg p "$prompt" '{contents:[{parts:[{text:$p}]}], generationConfig:{responseModalities:["IMAGE"], imageConfig:{aspectRatio:"1:1"}}}' > "$B"; fi
  curl -sS -X POST "https://generativelanguage.googleapis.com/v1beta/models/${GEM_MODEL:-gemini-nano-banana-2.1}:generateContent" -H @"$H" -H "Content-Type: application/json" -d @"$B" -o "$R"
  D=$(jq -r '[.candidates[0].content.parts[]? | select(.inlineData) | .inlineData.data] | first // empty' "$R")
  if [ -n "$D" ]; then printf '%s' "$D" | base64 -d > "$out"; ok=0; else echo "gemini: $(jq -c '.error.message // .candidates[0].finishReason // .' "$R" | cut -c1-200)" >> gen/log.txt; ok=1; fi
  rm -f "$R" "$H" "$B" "$B.b64"; return $ok; }
one() { id="$1"; base="$2"; tell="$3"; pct="$4"; desc="$5"
  if [ "$base" = "-" ]; then
    gem gen/concept2/$id.png "$desc The $tell is hugely oversized, about $pct percent of the total height, and is the lightest, cleanest part of the figure; the body below is darker and very plain. $RULES" || { echo "v2 $id FAILED" >> gen/log.txt; return; }
  else
    gem gen/concept2/$id.png "Redraw this exact chess piece figurine as a new character variant. Keep the same overall silhouette and proportions, keep the $tell exactly as large (about $pct percent of the height) and as the lightest part, and keep the same drawing style, palette, view and white background. Change only this: $desc $RULES" gen/concept2/$base.png || { echo "v2 $id FAILED" >> gen/log.txt; return; }
  fi
  echo "v2 $id done" >> gen/log.txt; }
# back views, for multi-view 3D: gen-concepts.sh back ids...
if [ "$MODE" = back ]; then for id in $IDS; do
  gem gen/concept2/$id.back.png "Draw this exact same chess piece figurine seen from directly behind (rear view, turned 180 degrees). Same character, same proportions, same size in the frame, same materials and drawing style. Show the back of the head piece, the back of the body and anything worn on the back. $RULES" gen/concept2/$id.png && echo "v2 $id back done" >> gen/log.txt & 
  while [ "$(jobs -r | wc -l)" -ge 2 ]; do sleep 1; done; done; wait; exit 0; fi
while IFS=$'\t' read -r id base tell pct desc; do
  [ "$MODE" = base ] && [ "$base" != "-" ] && continue; [ "$MODE" = variant ] && [ "$base" = "-" ] && continue
  [ -n "$IDS" ] && ! grep -qw "$id" <<<"$IDS" && continue
  one "$id" "$base" "$tell" "$pct" "$desc" &
  while [ "$(jobs -r | wc -l)" -ge 2 ]; do sleep 1; done
done < tools/pieces.tsv
wait
