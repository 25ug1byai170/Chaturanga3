# Ancient Bharat Chess: development audit

Checkpoint: git tag `checkpoint-pre-characters` (commit `591e7e1`, pushed to `chaturanga3/main`).
Revert to it at any time with `git checkout checkpoint-pre-characters`.

## 1. Technology stack

| Layer | Technology |
|---|---|
| Runtime | Plain browser JavaScript (classic scripts, no bundler, no build step) |
| 3D | three.js r128, vendored at `vendor/three.min.js` |
| Rules | chess.js 0.10.3, vendored at `vendor/chess.js` and wrapped by `js/ChessEngine.js` |
| Audio | Web Audio API, fully synthesised (no files) |
| Assets | All procedural: geometry in code, canvas textures. No GLB/GLTF files, no external URLs |
| Tests | Node (rules and terrain logic) + puppeteer-core driving headless Chrome (real game) |

## 2. Architecture (≈ 4,100 lines of game code)

```
GameManager ── turn flow, input lock, orchestration, special events
 ├─ ChessEngine (chess.js)         single authority for rules
 ├─ PieceManager ── PieceFactory ── Humanoid (shared human rig)      ← character models
 │                                  horse / elephant / chariot rigs
 ├─ BoardManager                   board, labels, picking, indicators
 ├─ TerrainManager (+5 modules)    two-layer dynamic terrain
 ├─ Environment                    arena, sky, lighting
 ├─ MovementAnimator               per-piece gaits
 ├─ CombatManager                  data-driven capture choreography
 ├─ CameraManager                  strategic / tracking / combat shots
 ├─ Effects, AudioManager, UIManager
 └─ Core                           Scheduler (all tweens), particles, mergeStatic
```

**Rig contract.** This is the key reusable interface. Every piece is a `Rig` with two animation inputs:
* `loco = { phase, amp, dist }`: locomotion. The phase is driven by the distance travelled, so feet never slide.
* `act = { windup, strike, guard, hit, defeat, victory, rear, swat, spin }`: action channels, each running 0..1.

Animators only tween these numbers, and each character's solver turns them into a pose. A new, more detailed character can therefore replace an old one without touching movement, combat, camera, terrain or rules.

## 3. Status by system

### Working (verified by tests)
* **Chess rules:** 42/42 tests pass, including perft on four standard positions and every special rule.
* **Game flow:**
  * every legal move in the real game, including all 60 capture duels, castling, en passant, promotion, check, checkmate, stalemate and draws;
  * input locking during animations and undo;
  * two random 60-move games.
  
  In all of these the 3D board matched the engine after every move.
* **Terrain:**
  * 16/16 logic tests pass;
  * in the browser, move, capture, undo and promotion stay in sync with the engine;
  * the base terrain is never overwritten.
* **Camera:** strategic, tracking and combat modes all blend smoothly between shots.
* **Audio:** all sound effects and ambience, with volume and mute controls.
* **UI:** menu, HUD, move history, promotion picker, game-over screen and terrain panel.

### Incomplete / placeholder
| Item | State |
|---|---|
| **All six character models** | Low-poly figures assembled from primitives (spheres, cylinders, boxes). Recognisable but toy-like: no faces beyond dots, no fingers, no fabric folds, flat materials without texture detail. **This includes the Gaja.** |
| Character animation | Procedural joint rotation of rigid segments. No skinned meshes and no animation clips. Poses are adequate for gameplay but basic. |
| Team variants | Only colour swaps of one palette per army. No heraldry or insignia. |
| Character inspection | No dedicated mode. `tests/gallery.js` renders contact sheets for audits only. |
| External asset support | None. No GLTFLoader is loaded, so no GLB files can be used. |

### Broken / problems that must be addressed first
1. **The Gaja does not meet a "professional benchmark" standard.** It is built from about 40 primitive shapes:
   * spheres for the body and head, cylinders for the legs;
   * a 5-segment trunk;
   * flat colours with no skin wrinkles or texture.
   
   It is consistent with the other pieces, but it is not a high-fidelity reference. Treating it as the bar would set the bar low. **Recommendation:** make the new Maharaja the quality benchmark, then upgrade the Gaja to match it (the Gaja quality-audit task).
2. **True realism needs authored assets.** Realistic anatomy, beards, skin wrinkles and muscular horses are normally sculpted in Blender or ZBrush, or generated with a tool such as Meshy AI, then rigged and exported as GLB.
   * Code-built geometry can go well beyond the current models: shaped faces, fingers, layered armour, textured materials and animated cloth. That is the approach used for the new Maharaja.
   * It will still read as a **stylised high-detail game model, not photoreal**.
   * See `CHARACTER_WORKFLOW.md` for how GLB assets plug into the same system.
3. **GLB loading does not work from `file://`.** Chrome blocks `fetch` for local files. Shipping GLB characters means running the game from a local server (`npx serve .`). The Character Inspector is the exception: it can load a GLB you pick from disk through a file input.
4. **Draw calls are high (about 2,550 per frame).** The cause is many small meshes per character and decor items. Higher-detail characters must be merged per material (`Core.mergeStatic`) and must keep their triangle counts budgeted. Budget: ≤ 25k triangles per human character and ≤ 60k per animal assembly.
5. **three.js r128 is old.** It works, but it predates newer APIs (colour management, some material features such as sheen). An upgrade would be a separate, deliberate task. It is not needed now.

### Duplicate / unnecessary
* `legacy/chess-engine.old.js`: the original buggy engine, kept only as audit evidence (`tests/audit-old.js`). It is safe to delete with your approval.
* `js/Effects.js` and `js/terrain/TerrainEffects.js` are two particle front-ends over the same `Core.Particles`. This is intentional: battle effects versus ground effects. They could be merged later.
* `tests/grep.js`, `tests/terrain-diag.js`: debugging helpers. They are harmless and can be removed with approval.
* `Humanoid.js` serves the pawn, the queen, the riders, the archer and the mahout. As each character is upgraded, its builder moves into `js/characters/`, and Humanoid remains the fallback for pieces not yet upgraded.

## 4. Reusable systems (keep as is)
ChessEngine, the Rig contract, the Scheduler, MovementAnimator (gaits), CombatManager (choreography data), CameraManager, TerrainManager (interacts with any rig through its position and type), Effects, AudioManager, the test harness.

## 5. Missing features
* **Character work:**
  * a CharacterRegistry with per-character builders and an optional GLB asset slot;
  * a Character Inspector with front, rear, left, right and three-quarter views, close-ups, an animation showcase and a team toggle;
  * heraldry and insignia per army;
  * per-character extra animations (check warning, sword draw, block) wired into the game.
* **Gameplay:** no AI opponent and no draw offer (outside this task's scope).

## 6. Recommended implementation order
1. **Foundation:** CharacterRegistry, Inspector and GLB slot.
2. **Maharaja:** the new quality benchmark. Wait for your approval.
3. **Gaja upgrade** to the Maharaja's standard. It is the most complex animal; doing it early de-risks the horses.
4. **Maharani:** reuses the Maharaja's human pipeline.
5. **Ashwarohi:** a new realistic horse, which the Ratha then reuses.
6. **Ratha:** reuses the Ashwarohi horse and the Padati or charioteer human.
7. **Padati:** reuses the human pipeline; there are 16 on the board, so it needs the tightest triangle budget.
8. **Final consistency pass** and the six-character showcase.
