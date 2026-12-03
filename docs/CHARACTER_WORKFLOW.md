# Character asset workflow

Characters are developed one at a time, outside the main game, and only enter the board once approved.

## Where things live

```
js/characters/CharacterRegistry.js   piece type -> character definition (name, status, builder, optional GLB)
js/characters/<Name>.js              procedural builder + pose solver for one character
inspect.html + js/inspect/Inspector.js   Character Inspector (views, close-ups, animations, team toggle, GLB preview)
assets/characters/<id>/              authored assets (GLB + textures) when used
```

## Contract every character must satisfy

`build(side) -> { group, solve(loco, act, t), ownsBody, height }`

* **`group`:** a three.js Group. The character faces +Z, stands on y = 0, and is about 1 unit tall, where 1 unit ≈ 1.8 m.
* **`solve(loco, act, t)`:** sets the pose every frame from the shared channels.
  * locomotion: `loco.amp` and `loco.phase`;
  * action channels: `windup`, `strike`, `guard`, `hit`, `defeat`, `victory`, `alert`, `draw`.
* **`ownsBody: true`:** the character animates its own whole-body falls instead of the generic topple.

Animators (movement, combat, check and checkmate events) only tween these channels. Nothing else in the game needs to change when a character is upgraded.

## Pipeline

1. **Develop:** run `inspect.html`, pick the character, and review every view and every animation for both teams.
2. **Approve:** you sign off on the rendered result in the Inspector. Its status in `CharacterRegistry.js` then changes from `review` to `approved`.
3. **Ship:** the game uses the registry builder automatically. Pieces without one fall back to the legacy model.

## Using authored models (Meshy AI, Blender, etc.)

1. Generate or sculpt the model, then rig it, using Meshy auto-rig, Mixamo or Blender.
2. Export as **GLB** with animation clips named after the channels:
   `idle`, `walk`, `turn`, `draw`, `guard`, `attack`, `block`, `hit`, `alert`, `defeat`, `victory`.
3. Check the scale and materials before wiring it in. In the Inspector, use **Load GLB…** to view the file next to the current model on the same pedestal and under the same lights. This works without a server.
4. Place the file in `assets/characters/<id>/` and set `asset:` in the registry.
5. Run the game from a local server (`npx serve .`), because browsers block GLB loading from `file://`.

Budgets:
* human characters: ≤ 25k triangles;
* animal assemblies: ≤ 60k triangles;
* textures: ≤ 2k (2048 px).

Both teams must use the same mesh, with different materials and insignia.
