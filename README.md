# Chaturanga: The Ancient Bharat

A cinematic 3D chess game set on an ancient Indian royal battlefield. The rules are exactly those of
modern international chess. Only the presentation changes: every piece is a 3D character that walks,
gallops or rolls to its square, and every capture plays out as a short choreographed duel.

## Running the game

No build step and no internet connection are needed. All libraries are vendored in `vendor/`, and every model,
texture and sound is generated procedurally at runtime.

* **Simplest:** double-click `index.html` (Chrome, Edge or Firefox).
* **Local server (recommended):** from this folder run `npx serve .` or `python -m http.server 8000`,
  then open `http://localhost:8000`.

A GPU with WebGL is recommended. On integrated graphics the game still runs because shadows and geometry are kept modest.

## Controls

| Action | Control |
|---|---|
| Select a piece / move | Left-click the piece, then a highlighted square |
| Cancel selection | Esc, or click an empty non-highlighted square |
| Orbit / zoom camera | Drag / mouse wheel (strategic view) |
| Camera presets | White view, Black view, Side, Overhead (right panel) |
| Skip an animation | Space, or click during the animation |
| Undo last move | U or the Undo button |
| Mute | M or the Mute button; volume sliders in the right panel |
| Promotion | Click one of the four floating warriors, its label, or press Q / R / B / N |

Board indicators:
* **Green brackets** show the selected piece.
* **Marigold lotus** marks a legal move.
* **Crimson spiked ring** marks a legal capture.
* **Amber squares** show the last move.
* **Pulsing red halo** marks a Maharaja in check or checkmate.
* **Powder ring** on the ground round each piece shows its army: saffron for white, indigo for black.

File and rank letters are carved into the border so every square can be identified.

## The armies

| Chess piece | Character | Model |
|---|---|---|
| King | **Maharaja** | tiered mukut crown with plume, jewelled kavacha armour, uttariya cape, talwar, royal chhatra parasol |
| Queen | **Maharani** | warrior queen in sari with pallu and braid, jewelled tiara and maang-tikka, talwar and dhal shield |
| Rook | **Ratha** | spoked-wheel war chariot pulled by two yoked horses, standing archer with bow and quiver, dhvaja banner |
| Bishop | **Gaja** | caparisoned Asian war elephant, gilded face plate, capped tusks, ambari (howdah) with domed canopy carrying a lamellar-armoured spearman with dhal, mahout with ankusha |
| Knight | **Ashwarohi** | caparisoned war horse with chamfron, saddle and live reins; lancer in lamellar armour and kirita helmet with dhal shield |
| Pawn | **Padati** | foot soldier in pagri and angarkha with quilted vest, bhala spear, round dhal shield, sheathed katar |

All six characters are built in code by `js/characters/*.js` (registered in `CharacterRegistry.js`) and each has ten animation states: idle, royal pose, walk, turn, weapon ready, defensive stance, attack, block/impact, check warning and checkmate defeat. Open `inspect.html?char=<king|queen|rook|bishop|knight|pawn>&team=both&anim=showcase` to review any of them.

The two armies share one art direction but use different colours:
* **Suryavanshi (white):** ivory, saffron and bright gold.
* **Chandravanshi (black):** indigo, maroon, iron and blackened gold, with crimson pedestal rings.

## Project structure

```
index.html            page, menus, HUD
style.css             sandstone / bronze / gold UI theme
vendor/               three.js r128, chess.js 0.10.3 (+ licences); no CDN at runtime
js/
  ChessEngine.js      ChessEngine: the only source of rule truth (wraps chess.js)
  Core.js             easing, central animation Scheduler, GPU particle system, static-mesh merger
  Assets.js           procedural textures (sandstone, carved lotus squares, border friezes, sky) and army palettes
  Humanoid.js         shared jointed character rig + pose solver (soldier, rider, archer, king, queen)
  PieceFactory.js     builds the six characters (horse, elephant, chariot rigs) and their pose channels
  PieceManager.js     PieceManager: which 3D rig stands on which square, verify / rebuild against the engine
  BoardManager.js     8x8 board, labels, square picking, all square indicators
  Environment.js      battlefield: rolling trampled plain, massed ranks and war elephants of both armies, dhvaja banners,
                      camps with campfires, smoke columns, drifting dust, ridges and a hill fort in the dusk haze
  Effects.js          dust, sparks, golden dissolve, marigold petals, light columns
  MovementAnimator.js MovementAnimator: per-character gaits, distance-driven footfalls, sound sync
  CombatManager.js    CombatManager: one reusable capture choreography + per-piece attack / defence data
  CameraManager.js    CameraManager: strategic, low-angle tracking and close-up combat shots, smooth blending
  AudioManager.js     AudioManager: synthesised effects, ambience, volume and mute
  UIManager.js        UIManager: HUD, history, notifications, promotion labels, game-over screen
  GameManager.js      GameManager: turn flow, input locking, orchestration, special events
  terrain/            dynamic two-layer terrain (see "Dynamic terrain" below)
tests/
  engine.test.js      rules suite (perft + every special rule)          node tests/engine.test.js
  terrain.test.js     terrain layers, transitions, capture, undo, promotion, castling, sync   node tests/terrain.test.js
  terrain-browser.js  terrain in the real game (shader, move/capture/undo/promotion)          node tests/terrain-browser.js
  gameplay.js         in-browser audit of the real game with animation  node tests/gameplay.js
  smoke.js            page load / error check + screenshots             node tests/smoke.js
  audit-old.js        documents the bugs of the previous hand-written engine
legacy/               the previous engine, kept for reference only
```

## The battlefield

The board lies at ground level in an open battlefield, built at true scale: one square is about 2.4 m and a Padati stands about 0.75 units.
* Each square is a 3D block of earth cut from one continuous landscape. You see dune crests, basalt crags, snow drifts, furrowed fields, root-bound forest floor and sunken river and marsh. The blocks have soil walls with strata, and narrow joints separate them.
* Plateaus differ by up to about 40 cm between lands, so rivers lie below the plains and the Himalayan squares stand above them. Relief inside a square reaches about 20 cm.
* There are no pedestals. The characters stand on the ground itself and walk, gallop or roll across it. They step up and down between blocks. Horses, the elephant and the chariot pitch and roll with the slope under them.
* Vegetation, particles, square highlights and mouse picking all follow the same height model (`TerrainManager.heightAt`, exposed as `window.Ground.at`).
* Each army's massed ranks stand behind its line, with war elephants and banners and its camp further back. Smoke from the wider battle and low dust drift across the field.

The Inspector (`inspect.html`) still shows each character on its display pedestal.

## Dynamic terrain

Every square has two layers:

* **Base terrain:** one of 14 terrains, fixed for the whole game. They are laid out as a map of the subcontinent:
  * Himalayan snowfield and glacier ice in the north;
  * Thar Desert and Rann of Kutch in the west;
  * Terai grassland and the Gangetic plains in the middle;
  * the Ganga flowing to the Sundarbans mangrove delta;
  * Aravalli and Deccan rock, Vindhya bamboo, Western Ghats rainforest, laterite highlands and the Malabar coast in the south.
* **Active terrain:** the adaptation caused by the piece standing on the square. It is blended over the base and never writes into it.

Each piece type reshapes the ground in its own way:

| Piece | On the ground |
|---|---|
| Padati | sandal prints |
| Ashwarohi | hoof crescents and a galloping path |
| Gaja | great round pads and a depression; the forest thickens around it |
| Ratha | twin treaded wheel ruts |
| Maharaja / Maharani | measured steps and a ceremonial rangoli in the army's colours, with marigold petals and golden motes |

The terrain changes how that shows:
* **Water:** ripples replace prints.
* **Mud:** prints fill with water and turn glossy.
* **Snow:** it compresses and piles up around the piece.
* **Ice:** it scratches.
* **Rock:** it only takes pale scuffs.

Footfalls throw terrain-specific particles: sand, spray, mud, snow, ice glints, rock chips, leaves or salt. Grass flattens and springs back.

When a piece moves:
* The departure square keeps fading tracks while it returns to its base terrain.
* Squares crossed on the way get temporary tracks. Leaping knights leave none.
* The destination transforms as the piece arrives.

When a piece is captured:
* The defeated unit's adaptation is removed as it dissolves.
* The square keeps a temporary battle scar: churned earth, scorch, embers and broken weapons. The scar fades over the next moves.
* The victor's adaptation then takes over the square.

Hover any square to read both layers in the Terrain panel:
* the base terrain and its region;
* how the occupying piece interacts with it;
* footing for that piece.

### Terrain modules (`js/terrain/`)

* **TerrainRegistry:** the 14 terrain types and the board geography.
* **PieceTerrainCompatibility:** a deterministic profile for each piece-and-terrain pair, covering imprint, dust, splash, mud, snow, slip, footing, vegetation response, particle effect and description.
* **TerrainTransformation:** per-square state machine. A change of occupant always fades the old adaptation out before the new one fades in. Watches tie each transition to the moving 3D rigs.
* **BattlefieldDamageManager:** capture scars, decay per move, and a snapshot per move for undo.
* **TerrainEffects:** terrain particles (two draw calls), plus ambient weather: snowfall, river and marsh mist, desert heat motes, forest fireflies and salt glints.
* **TerrainManager:** rendering and orchestration.
  * One surface mesh with a procedural shader, driven by three 8×8 data textures. A move rewrites only a few texels.
  * Instanced grass, trees, bamboo, palms, rocks, snow mounds and debris, with wind sway in the vertex shader. Only changed squares are recomputed.

The terrain is purely visual. chess.js alone decides legality. After every move, undo, restart and promotion, `TerrainManager.sync()` re-derives every square's active layer from `ChessEngine.getBoard()`, and the tests check this with `TerrainManager.verify()`.

## How rules and animation are kept apart

1. The click goes to `GameManager.tryMove`, which asks `ChessEngine.move()` to commit the move.
2. If the engine rejects the move, nothing happens. If it accepts, the position is final before any animation starts.
3. The animators receive only the resulting `MoveInfo`: from, to, captured piece and square, castling rook, promotion.
4. While the animation plays, input is locked. Undo, Restart and Menu are disabled, and a click or Space only speeds the animation up.
5. When the animation ends, `PieceManager.verify()` compares every 3D piece with `engine.getBoard()`.
   * If anything differs, the board is rebuilt from the engine.
   * The same happens if an animation throws an error or a 45-second watchdog fires.

The animation can never change the result of a move.

## Tests

* `node tests/engine.test.js` runs 42 rules tests. They include perft node counts from four standard positions
  (start, Kiwipete, a promotion-heavy position and an en-passant/pin position, up to 9,483 nodes),
  plus castling, en passant, promotion, check, checkmate, stalemate, threefold repetition, the fifty-move rule,
  insufficient material and undo.
* `node tests/gameplay.js` needs Chrome or Edge. It launches the real game headless and plays:
  * every piece type's moves;
  * all 30 attacker-versus-defender capture pairs for both armies (60 duels);
  * both castlings for each side;
  * en passant for each side;
  * all promotions, through the API and through the click UI;
  * check, checkmate, stalemate and draw scenarios;
  * input locking and undo tests;
  * two randomized 60-move games.

  After every move it checks that the engine matches chess.js and that the 3D board matches the engine.

## Temporary / placeholder assets

The game uses no external art. All of the following are **procedural placeholders**, built in code from
primitives so that no paid assets or downloads are needed:

* **Character models:** all six pieces, plus the horses, elephant and chariot. They are recognisable
  low-poly figures, not sculpted or skinned GLB models.
* **Textures:** canvas-generated sandstone, wood, carved squares, friezes and sky.
* **Audio:** Web Audio synthesis, including hoof beats, elephant trumpet, conch, tanpura drone and sword clash.

`PieceFactory.create(type, side)` is the single place to swap in GLB/GLTF characters later.
A replacement only has to expose the same `loco` / `act` animation channels.

## Known limitations

* **Animation method:** characters are animated procedurally by rotating joints. There is no
  skeletal mesh deformation, so limbs are rigid segments.
* **Players:** the game is local two-player only. There is no AI opponent and no online play.
* **Draws:** draws are declared automatically (fifty-move rule, threefold repetition, insufficient material).
  There is no draw-offer button.
* **Undo:** undo works one move at a time and skips the animation.
* **Shadows:** shadows come from one sun light. Campfires light the scene but cast no shadows, for performance.
  In the game, character parts under about 4 cm (beads, rivets, eyes) cast no shadow (`PieceFactory.Options.shadowMin`).
* **Rendering load:** the 32 characters are built from about 4,800 separately drawn parts, so a frame takes about
  7,600 draw calls including the shadow pass. Slower GPUs may drop frames. Cutting this further would need the
  characters rebuilt around shared texture atlases.
