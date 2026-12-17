---
name: draw-hero
description: "Turn any drawing into a character in your game: a photo of a crayon drawing, a doodle, a sketch or a drawing-app picture is cut out from the paper, cleaned up and put in the game as the main character (or an enemy, the boss or an item). Use for /draw-hero, \"make my drawing the hero\", \"put my drawing in the game\", \"use this as the main character\", \"my kid drew this\", \"turn this sketch into the boss\"."
argument-hint: "[a photo of the drawing, and who it should be: the hero, the boss, an enemy]"
---

# /draw-hero

Any drawing becomes a character in their game: a kid's crayon dinosaur, a doodle on a napkin, a sketch
from a drawing app. The kit cuts it out from the paper, evens out the light, gives it an outline so it
shows up on any background, and puts it in the game. Usually as the hero; the boss, an enemy or an
item work the same way.

## The tool

```bash
python3 "${CLAUDE_SKILL_DIR}/../build-game/gamekit.py" hero ~/Desktop/drawing.jpg
```

If that path doesn't work, it's `~/.claude/skills/build-game/gamekit.py` (on Windows, `python`). It
works on the game they used last (`--game "Name"` for another). No game yet? Make one first with
`/design-game` (read `${CLAUDE_SKILL_DIR}/../design-game/SKILL.md`), then come back.

## 1. The picture

If they haven't sent it yet, ask for a photo of the drawing:

- **Flat, in good light, filling most of the photo,** on plain paper. Thick lines and bold colours come
  out best; a light pencil sketch is better gone over with a marker first.
- **One character per photo.** Anything touching the edge of the photo (the table, a hand) is left out.
- **Phone photos are fine:** they're turned the right way up, and iPhone photos work on a Mac.
- **A drawing-app picture with a see-through background** is used as it is.

Which part it plays: the hero by default. `--as boss` for the game's boss, `--as boss:3` for level 3's
own boss, `--as enemy:2` for the second enemy (one more than they have adds a new one), and `--as item:g`
for an item that shows in the maps as `g`. `--name` names the file (`--name rex`).

## 2. Cut it out

Run `hero` with the photo. It prints `SPRITE` (the new picture in the game's `art` folder, and how much
of the photo it kept) and `CHECK`, the path of a picture of the character on a checkerboard and on the
game's sky, twice the size (it's in the computer's temporary folder, not the game). **Open the `CHECK`
picture and look at it every time:**

- **The paper is gone and the whole drawing is there:** good.
- **Paper, a shadow or the table is left in, or a part is missing:** ask for a closer photo, flat, in
  brighter light, on plain paper, and run it again. Say what went wrong in a few words.
- **It looks the wrong way:** it's set to face right. If the drawing looks left, run it again with
  `--faces left`, and the game turns it to face where it's going.
- **It's a photo of a person or a pet, not a drawing:** `--round` makes a round sticker of the middle
  of the photo instead of cutting it out. Only someone who's happy to be in the game.

## 3. See it in the game

The kit already put it in `game.json` (the hero's `"sprite"`). Run `gamekit.py playtest --level 1` and
look at the level's start picture in `playtest/`: the character should be clear, the right way round,
and the right size. To make it bigger or smaller, change the hero's `"size"` in `game.json` (1 is
normal, up to 4). Then `gamekit.py play` and tell them their drawing is in the game.

To go back to the emoji, take `"sprite"` out of `game.json`.
