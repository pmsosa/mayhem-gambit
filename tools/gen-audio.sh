#!/bin/bash
# Sound effects + music + board tiles from fal.ai. gen-audio.sh [names...]
cd "$(dirname "$0")/.."; mkdir -p web/assets/sfx gen/audio; IDS="$*"
sfx() { n="$1"; d="$2"; p="$3"; [ -n "$IDS" ] && ! grep -qw "$n" <<<"$IDS" && return
  R=$(tools/fal.sh elevenlabs/sound-effects/v3 "$(jq -n --arg t "$p" --argjson d "$d" '{text:$t,duration_seconds:$d,prompt_influence:0.45}')" 2>>gen/log.txt) || return
  U=$(jq -r '.audio.url // empty' <<<"$R"); [ -n "$U" ] || { echo "$n FAILED $R" >> gen/log.txt; return; }
  curl -sSL -o web/assets/sfx/$n.mp3 "$U"; echo "sfx $n done" >> gen/log.txt; }
run() { "$@" & while [ "$(jobs -r | wc -l)" -ge 2 ]; do sleep 0.5; done; }
run sfx die 1.2 "cartoon comic book death: quick squishy splat with a short goofy descending yelp, punchy, dry"
run sfx promote 1.6 "triumphant arcade power-up fanfare with sparkling rising synth and a metal clang, short"
run sfx fuse 0.9 "fast ticking bomb timer beeps speeding up with a sizzling fuse, tense, short"
run sfx boom 2.0 "huge punchy cartoon explosion with debris clatter, deep bass thump, comic book style"
run sfx slam 1.0 "heavy metal object slamming into the ground, deep punchy impact with a crunchy thud, dry"
run sfx raise 1.5 "eerie ghostly rising whoosh with a dark magical shimmer, summoning the dead, short"
run sfx whoosh 0.6 "fast short air whoosh swipe, dry"
run sfx land 0.5 "short heavy thump of a wooden game piece landing on a metal board, dry"
run sfx poof 0.8 "magician smoke bomb poof with a soft pop and airy puff, short"
run sfx jump 0.6 "cartoon springy jump boing with a rising whoosh, short"
run sfx step 0.5 "two quick small metallic footsteps tap tap on a metal plate, dry"
run sfx rumble 0.8 "heavy stone tower grinding and rumbling along a metal floor, short"
run sfx ghost 1.0 "spooky airy ghost passing through a wall, breathy hollow whoosh, short"
run sfx hit 0.5 "punchy comic book punch impact, tight smack with a crunch, dry"
run sfx dash 0.6 "very fast sharp anime dash zip whoosh, short"
run sfx slash 0.7 "sharp sword slash through the air with a metallic ring, shing, short"
run sfx charge 0.8 "electric energy charging up, rising synth zap buzz, short"
run sfx zap 0.8 "loud electric lightning zap crack with a laser snap, short"
run sfx cannon 1.0 "mortar cannon launch thump with a hollow metallic tube pop and whistle"
run sfx check 1.2 "dramatic alarm sting, two tense brass stabs with a danger klaxon, short"
run sfx mate 2.5 "dramatic slow motion bass drop, low rumbling riser building tension into silence"
run sfx select 0.5 "short crunchy arcade UI blip with a metallic click"
run sfx click 0.5 "chunky mechanical button click, satisfying, dry, very short"
run sfx start 2.0 "wrestling ring bell ding ding with a rowdy small crowd roar, energetic"
run sfx win 3.0 "victorious gritty rock guitar fanfare sting with drum hit and crowd cheer"
run sfx lose 2.5 "sad comedic trombone wah wah fail sting with a deflating tire"
music() { [ -n "$IDS" ] && ! grep -qw music <<<"$IDS" && return
  R=$(tools/fal.sh fal-ai/elevenlabs/music "$(jq -n '{prompt:"Instrumental gritty desert stoner-rock groove for a chaotic cartoon wasteland strategy game: twangy slide guitar riff, fuzzy bass, stomping kick and claps, cowbell, mid tempo 104 bpm, swaggering, playful, steady loop-friendly groove with no intro and no outro",music_length_ms:64000,force_instrumental:true}')" 2>>gen/log.txt) || return
  U=$(jq -r '.audio.url // empty' <<<"$R"); [ -n "$U" ] || { echo "music FAILED $R" >> gen/log.txt; return; }; curl -sSL -o web/assets/sfx/music.mp3 "$U"; echo "music done" >> gen/log.txt; }
run music
# more tracks for the playlist: track <name> "<style>"
track() { n="$1"; [ -n "$IDS" ] && ! grep -qw "$n" <<<"$IDS" && return
  R=$(tools/fal.sh fal-ai/elevenlabs/music "$(jq -n --arg p "Instrumental background music for a chaotic cartoon wasteland strategy game. $2 Steady loop-friendly groove with no intro, no outro and no vocals." '{prompt:$p,music_length_ms:60000,force_instrumental:true}')" 2>>gen/log.txt) || return
  U=$(jq -r '.audio.url // empty' <<<"$R"); [ -n "$U" ] || { echo "$n FAILED $R" >> gen/log.txt; return; }; curl -sSL -o web/assets/sfx/$n.mp3 "$U"; echo "$n done" >> gen/log.txt; }
run track music2 "Spaghetti-western surf rock: reverb-drenched twangy tremolo guitar melody, galloping drums, whistled hook, castanets and a distant trumpet, 126 bpm, sunny and cocky."
run track music3 "Dirty swamp funk: greasy wah-wah guitar, fat slap bass, tight breakbeat drums, clavinet stabs and a cowbell, 98 bpm, strutting and mischievous."
run track music4 "Junkyard blues stomp: gritty slide guitar on a cigar-box, wailing harmonica, foot stomps, hand claps and banged scrap-metal percussion, 88 bpm, heavy swagger."
run track music5 "Tense desert heist groove: sneaky pizzicato-style muted guitar, upright bass walking line, brushed drums, bongos, vibraphone and baritone sax stabs, 112 bpm, sly and plotting."
tile() { n="$1"; p="$2"; [ -n "$IDS" ] && ! grep -qw "$n" <<<"$IDS" && return
  R=$(tools/fal.sh fal-ai/nano-banana-2 "$(jq -n --arg p "$p Seen exactly from directly above, perfectly flat orthographic top-down texture that fills the whole image edge to edge. Hand-inked comic book style with thick black ink scratches, dents, hatching lines and a few rivets, flat cel colours. No perspective, no frame, no border, no shadow, no text." '{prompt:$p,aspect_ratio:"1:1",resolution:"1K",num_images:1,output_format:"png"}')" 2>>gen/log.txt) || return
  U=$(jq -r '.images[0].url // empty' <<<"$R"); [ -n "$U" ] && curl -sSL -o gen/$n.png "$U" && echo "$n done" >> gen/log.txt; }
run tile tile-dark "A single square scrap-metal floor plate in dark purple-grey gunmetal."
run tile tile-light "A single square worn floor plate painted pale bone-white sand colour, chipped paint showing a little metal."
wait
