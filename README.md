![Mayhem Gambit](docs/banner.jpg)

# Mayhem Gambit

**[▶ Play it now in your browser](https://pmsosa.github.io/mayhem-gambit/)** (nothing to install)

Chess in 3D where you pick your crew before the fight. Each of the six pieces comes in three variants: one
plays by the classic rules, the other two bend them (pawns that blow up their killer, a rook that shells from
where it stands, a bishop that walks through friends). It runs entirely in the browser, and every capture is an
excuse for ink outlines, impact frames, comic words and explosions.

The one idea behind the look: the same recipe the big cel-shaded games use. Ink lines are painted into the
textures, a post-process pass draws the heavy outlines from the depth and normal buffers, and everything else is
flat toon shading with halftone dots in the shadows.

## See it

Screenshots are from a local demo game with made-up positions.

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/images/mayhem-gambit-title.jpg" alt="Title screen: the logo over a slowly turning board with both crews set up" width="100%"><br>
<sub>Title screen</sub>
<h3>Straight into a game</h3>
Play the CPU on three levels, or pass the device between two players.
</td>
<td width="50%" valign="top">
<img src="docs/images/mayhem-gambit-draft.jpg" alt="Crew picker: six pieces lined up on the board above a grid of 18 character cards" width="100%"><br>
<sub>Picking a crew</sub>
<h3>Three takes on every piece</h3>
Tap a card to swap the piece in the line-up and read what it does differently.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/mayhem-gambit-play.jpg" alt="A game in progress seen from the orange side, with a piece selected and its moves marked on the board" width="100%"><br>
<sub>Mid-game</sub>
<h3>Readable under the chaos</h3>
Legal moves, captures and special moves get their own markers, and the card at the bottom explains any piece you point at.
</td>
<td width="50%" valign="top">
<img src="docs/images/mayhem-gambit-crew.jpg" alt="Close-up of six orange pieces in a row: pawn, knight, bishop, rook, queen and king, each with an oversized bright top" width="100%"><br>
<sub>The crew up close</sub>
<h3>Told apart by their tops</h3>
Every piece type has one oversized feature shared by its three variants: round helmet, horse head, pointed mitre, battlements, a fan of spikes, a cross. Pieces are shaded brighter towards the top so it stands out.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/mayhem-gambit-stomp.jpg" alt="A knight lands on a bishop with a STOMP! burst and a shockwave ring spreading to the pawns beside it" width="100%"><br>
<sub>The Stomper lands</sub>
<h3>Every piece kills its own way</h3>
Pawns jab, knights leap and flatten, bishops slice, rooks ram, queens blink in on a lightning bolt, kings crush.
</td>
<td width="50%" valign="top">
<img src="docs/images/mayhem-gambit-impact.jpg" alt="A two-colour black and yellow impact frame of the whole board" width="100%"><br>
<sub>Impact frame</sub>
<h3>Hits you can feel</h3>
Big hits freeze time for a few frames, flash a two-tone impact frame, shake the camera and split the colours.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/mayhem-gambit-mortar.jpg" alt="A mortar shell exploding on a knight in the far corner with a DIRECT HIT! burst" width="100%"><br>
<sub>Mortar strike</sub>
<h3>Rules that change the fight</h3>
The Mortar never moves in to capture: it lobs a shell down the file and stays where it is.
</td>
<td width="50%" valign="top">
<img src="docs/images/mayhem-gambit-checkmate.jpg" alt="Checkmate screen with rematch and new crew buttons over the board" width="100%"><br>
<sub>Checkmate</sub>
<h3>And then again</h3>
Rematch with the same crews, or go back and pick new ones.
</td>
</tr>
</table>

```mermaid
flowchart LR
  E[engine.js<br>rules, traits, AI] -->|event list| C[choreo.js<br>who hops, who explodes]
  E --> W[ai-worker.js]
  C --> P[pieces.js<br>toon material, team tint]
  C --> F[fx.js<br>particles, words, splats]
  P --> R[post.js<br>ink, halftone, bloom, impact]
  F --> R
```

## The crew

| Piece | Classic | Variant | Variant |
|---|---|---|---|
| Pawn | **Grunt** | **Sprinter**: double-steps from any rank | **Bomber**: blows up whoever captures it (kings and Mortars are immune) |
| Knight | **Raider** | **Outrider**: also sidesteps one square, without capturing | **Stomper**: a capture also flattens enemy pawns right next to the landing square |
| Bishop | **Sniper** | **Phantom**: slides through one friendly piece per move | **Drifter**: also sidesteps one square, without capturing |
| Rook | **Bulwark** | **Ironclad**: pawns cannot capture it; slides at most 5 | **Mortar**: captures by shelling without moving; rolls at most 3 |
| Queen | **Matriarch** | **Valkyrie**: adds knight leaps that cannot capture | **Reaper**: each capture raises a pawn where she stood; slides at most 4 |
| King | **Warlord** | **Trickster**: one knight-leap escape per game | **Juggernaut**: strides up to 2 squares; cannot castle |

Everything else is chess: check, checkmate, castling, en passant, promotion, stalemate, the 50-move rule and
threefold repetition.

## Modes and setups

Pick one of each on the title screen; any mode works with any setup.

| Mode | How you win |
|---|---|
| **Classic** | Checkmate. |
| **To the Death** | There is no check. Kings die like any other piece, and you win by wiping out every enemy piece (or by leaving them with no move). After 50 moves with no capture or pawn move, the bigger army wins. |
| **King of the Hill** | Checkmate, or hold the hill: end three of your turns in a row with your king on the four centre squares. Stepping off, or being forced off, resets the count. |

| Setup | Where pieces start |
|---|---|
| **Classic** | The usual line-up. |
| **Remix** | Back rows shuffled, the same shuffle for both sides. You can castle only if king and rook land on their usual squares. |
| **Kaos** | All 32 pieces on random squares. Nobody starts in check, and pawns never start on the first or last row. |

## Run it

Play it in the browser: **https://pmsosa.github.io/mayhem-gambit/**

Or run it yourself, from the repo folder:

    docker compose up -d

Then open `http://localhost:9340`. It is a static site (nginx serving `web/`), with no backend and no build step,
so any static file server pointed at `web/` works too.
three.js is vendored in `web/vendor/`.

Controls: click or tap a piece, then a marked square. Click an enemy piece to see what it threatens. Drag to
orbit, scroll or pinch to zoom. `M` mutes, `N` skips to another song, `Esc` deselects.

## Tests

    docker run --rm -v "$PWD:/app:ro" node:22-alpine node /app/tests/engine.test.mjs

Checks the classic rules against known perft counts, each trait, and random games with random crews.
`tools/squint.py` scores how alike the piece silhouettes are (`web/dev/silhouette.html` renders them from the
player's camera). `tests/soak.js` plays random games through the full animation code in a headless browser and checks the 3D
board never disagrees with the rules engine; `tests/run.sh` drives it and takes screenshots (it expects a
Playwright image and a job runner; set `BROWSER_RUN` and `BROWSER_IMAGE` for your own).

## How it is built

- **Rules** (`web/js/engine.js`): one move generator with the traits folded in. A move is legal if the other
  side cannot capture your king afterwards, which covers every trait without special cases (for example, you
  may not take a Bomber if the blast would uncover your king). Applying a move returns a list of events
  (move, capture, explode, stomp, spawn...) that the renderer plays back.
- **AI**: alpha-beta search on the same generator, in a web worker so animations never stall.
- **Look** (`web/js/post.js`): scene to an HDR target with depth, a second pass for normals, then one ink
  shader (outlines that wobble a little each frame, halftone dots, hatching), bloom, and a last pass for
  chromatic aberration, impact frames, speed lines and vignette. Effects sit on their own layer so they are
  not outlined. Resolution drops by itself when frames get slow.
- **Assets** (`tools/`): everything was generated with fal.ai at build time and then committed, so the game
  needs no keys and no network beyond its own files.
  - `tools/gen-concepts.sh`: concept art from `tools/pieces.tsv`. Each type has a base drawing and its variants are
    edits of that drawing, so the type's identifying top stays the same. Also draws a back view of each.
  - `tools/gen-models.sh`: image-to-3D from the front and back drawings (Tripo v2.5 multi-view, 10k faces).
  - `tools/optimize.py`: shrinks the model textures to 1024 px JPEG (about 600 KB per piece) and makes the cards.
  - `tools/gen-audio.sh`: sound effects and music (ElevenLabs on fal), and the two board plates.
- Research notes on the rendering approach and the fal.ai models tried: [docs/notes.md](docs/notes.md).

## License

MIT, see [LICENSE](LICENSE). Bundled third-party files keep their own licenses: three.js (MIT) in
`web/vendor/three/`, and the Bangers font (SIL Open Font License) in `web/assets/fonts/`.
