#!/bin/bash
# Image-to-3D for the concept art (Tripo v2.5 on fal). gen-models.sh single|multi ids...
# single: front drawing only. multi: front + back drawing (gen-concepts.sh back). Output: gen/raw2/<id>.<mode>.glb
cd "$(dirname "$0")/.."; MODE="$1"; shift; mkdir -p gen/raw2
url() { [ -s gen/concept2/$1.url2 ] || tools/fal-upload.sh gen/concept2/$1 > gen/concept2/$1.url2; cat gen/concept2/$1.url2; }  # Tripo needs a web address, not inline data
one() { id="$1"
  if [ "$MODE" = multi ]; then EP=tripo3d/tripo/v2.5/multiview-to-3d
    BODY=$(jq -n --arg f "$(url $id.png)" --arg b "$(url $id.back.png)" '{front_image_url:$f,back_image_url:$b,face_limit:10000,texture:"standard",pbr:false}')
  else EP=tripo3d/tripo/v2.5/image-to-3d
    BODY=$(jq -n --arg f "$(url $id.png)" '{image_url:$f,face_limit:10000,texture:"standard",pbr:false}'); fi
  R=$(tools/fal.sh $EP "$BODY" 2>>gen/log.txt)
  U=$(jq -r '.model_mesh.url // empty' <<<"$R"); [ -n "$U" ] || { echo "3d $id $MODE FAILED $(cut -c1-300 <<<"$R")" >> gen/log.txt; return; }
  curl -sSL -o gen/raw2/$id.$MODE.glb "$U"; echo "3d $id $MODE done" >> gen/log.txt; }
for id in "$@"; do one "$id" & while [ "$(jobs -r | wc -l)" -ge 2 ]; do sleep 1; done; done; wait
