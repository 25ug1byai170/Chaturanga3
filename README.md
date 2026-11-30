# ⚔ TERRAIN WAR: Chess Realms

A cinematic, terrain-driven 3D chess game built with Three.js.

## Features

### Chess
- Full standard chess rules: all piece movements, castling, en passant, pawn promotion, check/checkmate/stalemate
- 8×8 board with standard starting positions
- Legal move highlighting with colored dots
- Last-move highlight
- Check indicator with king flash
- Move history / battle log panel
- Captured pieces tracker
- Pawn promotion dialog

### 3D Board & Pieces
- Fully 3D chessboard rendered in Three.js with shadows and lighting
- Detailed procedural chess pieces: Pawn, Knight, Bishop, Rook, Queen, King
- White and black armies visually distinct
- Smooth arc movement animations
- Cinematic camera angles on each move
- Torch-lit arena environment with pillars and stars

### Dynamic Terrain System
Every capture transforms the captured square into battlefield terrain based on the **attacking piece**:

| Piece  | Terrain         | Icon |
|--------|-----------------|------|
| Pawn   | Open Plains     | 🌾   |
| Knight | Dark Forest     | 🌲   |
| Bishop | African Savanna | 🐘   |
| Rook   | Stone Fortress  | 🏰   |
| Queen  | Volcanic Waste  | 🌋   |
| King   | Ancient Ruins   | 🏛   |

Terrain squares recolor and display 3D decorations (trees, walls, lava, columns).
Lava and ruins squares pulse with animated glowing light.

### Cinematic Capture Animations
Every capture triggers:
1. 2D cinematic battle scene with terrain-specific backdrop
2. Camera zooms toward the capture square
3. Terrain transformation on the board square
4. Particle burst reveal effect
5. Camera returns smoothly to board

Battle scenes feature:
- Terrain-specific sky, ground, and midground
- Warrior silhouettes matching piece type (Soldier, Horseman, Elephant, Chariot, Commander)
- Slow-motion impact at clash frame
- Screen shake and flash
- Motion trails on attacker
- Result text: "TRIUMPHANT!"

### UI
- Start screen with animated emblem
- Loading screen
- Turn indicator
- Camera controls: Top, White side, Black side, Cinematic auto-rotate
- **Undo** last move button
- **Restart** button
- **Sound toggle** button (ready for future audio)
- Terrain legend (updates on each capture)
- Game-over screen with winner announcement
- Return to main menu button

## Controls
- **Click** a piece to select it (legal moves shown)
- **Click** a highlighted square to move
- **Drag** to orbit the camera
- **Scroll** to zoom
- Touch gestures supported

## Running the Game
Open `index.html` in any modern browser. No server required (all assets loaded from CDN).

## Architecture

```
js/
  chess-engine.js   — Full chess rules, all move generation
  pieces.js         — Procedural 3D piece geometry (Three.js)
  terrain.js        — Terrain definitions + 3D terrain square builder
  animations.js     — Move arcs, death, camera zoom, terrain particles
  battle-scenes.js  — 2D cinematic battle canvas renderer
  renderer.js       — Three.js scene, board, lighting, raycasting
  main.js           — Game controller, UI, start screen, undo
```
