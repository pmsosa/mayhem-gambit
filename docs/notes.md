# Notes: how the look is made, and how fal.ai did

## Rendering research (2026-12-03)

- **abyssal-garden** (github.com/Noniv/abyssal-garden) uses no engine at all: raw WebGPU and hand-written WGSL,
  bundled by esbuild into one 97 KB page. Everything is procedural. Its frame is: caustics texture, HDR scene
  with 4x MSAA, half-resolution god rays with a depth-aware blur, a 6-level bloom chain, then one composite
  shader (exposure, vignette, ACES, dither). It also scales resolution by frame time. What this project took
  from it: the HDR target, one final grading shader, and adaptive resolution.
- **The "Borderlands look"** is mostly texture work. Ink strokes are hand-painted into the diffuse textures;
  only the heavy silhouette line is a post-process; lighting is fairly ordinary (CGW 2009, "A Fine Line").
  Whether the edge filter is Sobel is not documented anywhere official.
- **Outlines**: Omar Shehata's webgl-outlines (depth + normals, or surface ids), three.js `RenderPixelatedPass`
  (4 taps, only the nearer pixel draws the line), Maxime Heckel's Moebius article (wobbled UVs for a hand-drawn
  line, hatching from luminance thresholds).
- **Pitfalls that mattered here**: line width must scale with resolution or it goes hair-thin on phones;
  depth edges need relaxing at grazing angles or the board turns black; effects must stay out of the normals
  pass; `antialias: true` does nothing once you render through a composer.

## fal.ai scorecard

Called with plain `curl` + `jq` against the queue API (`tools/fal.sh`).

| Job | Model | Time | Price (listed) | Verdict |
|---|---|---|---|---|
| Concept art | `fal-ai/nano-banana-2` | 9-14 s | $0.08 | Very good. 11 of 18 were on-style first try; the rest needed "flat 2D ink illustration, not a 3D render" added. |
| Image to 3D | `tripo3d/tripo/v2.5/image-to-3d` | 60-100 s | $0.30 | Used for all 18. Keeps the inked lines crisp in a 2048 texture, honours `face_limit`. Models come out facing +X. |
| Image to 3D | `fal-ai/trellis-2` | 31 s | $0.30 | Three times faster, but softer textures and mushier shapes at 12k faces. |
| Sound effects | `elevenlabs/sound-effects/v3` | 3-6 s | $0.002/s | Good and nearly free. 26 effects. |
| Music | `fal-ai/elevenlabs/music` | ~30 s | $0.60/min | One 64 s instrumental loop. |

Things to know:
- Anything "floating" in the concept art (smoke, sparks) becomes a solid blob in 3D. Ask for none.
- The status and result URLs drop the model's sub-path; always use the ones the submit call returns.
- Result files are public URLs that expire, so download in the same script.
- Rough total for this project: about $9 (27 images, 20 models, 26 effects, 1 track).
