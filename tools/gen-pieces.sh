#!/bin/bash
# gen-pieces.sh image|model [ids...]   two jobs at a time
cd "$(dirname "$0")/.."; MODE="$1"; shift; IDS="$*"
STYLE='Flat 2D hand-drawn comic book ink illustration (not a photo, not a 3D render) of a stylised collectible game figurine, full body, standing on a small round metal pedestal base, 3/4 front view. Chunky exaggerated proportions, hand-inked comic book style with thick black ink outlines and scratchy hatching lines drawn on the surfaces, flat cel shading, gritty wasteland scrap-punk design. Neutral palette: bone white, pale grey steel, tan canvas and dark leather. Solid compact shape, no smoke, no fire, no flying particles, no thin dangling parts. Plain pure white background, no ground shadow, no text, single object centred.'
one() { id="$1"; desc="$2"
  if [ "$MODE" = image ]; then
    R=$(tools/fal.sh fal-ai/nano-banana-2 "$(jq -n --arg p "$desc $STYLE" '{prompt:$p,aspect_ratio:"1:1",resolution:"1K",num_images:1,output_format:"png"}')" 2>>gen/log.txt) || return
    U=$(jq -r '.images[0].url // empty' <<<"$R"); [ -n "$U" ] || { echo "$id FAILED $R" >> gen/log.txt; return; }
    echo "$U" > gen/concept/$id.url; curl -sSL -o gen/concept/$id.png "$U"
  else
    R=$(tools/fal.sh tripo3d/tripo/v2.5/image-to-3d "$(jq -n --arg u "$(cat gen/concept/$id.url)" '{image_url:$u,face_limit:10000,texture:"standard",pbr:false}')" 2>>gen/log.txt) || return
    U=$(jq -r '.model_mesh.url // empty' <<<"$R"); [ -n "$U" ] || { echo "$id FAILED $R" >> gen/log.txt; return; }
    curl -sSL -o gen/raw/$id.glb "$U"
  fi; echo "$id done" >> gen/log.txt; }
while IFS=$'\t' read -r id desc; do
  [ -n "$IDS" ] && ! grep -qw "$id" <<<"$IDS" && continue
  one "$id" "$desc" &
  while [ "$(jobs -r | wc -l)" -ge 2 ]; do sleep 1; done
done < tools/pieces.tsv
wait
