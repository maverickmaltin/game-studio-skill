---
name: add-level
description: "Add new levels and bosses to a game whenever you ask: a lava level, a secret level, a harder version, a final boss, a new boss for level 2. Each one is drawn, checked and played by the playtester before you see it. Use for /add-level, \"add a level\", \"make another level\", \"add a boss\", \"give level 2 a boss\", \"make the game longer\", \"add a final level\"."
argument-hint: "[what the new level or boss should be]"
---

# /add-level

New levels and bosses whenever they ask: "a level on the rooftops", "a final boss that's twice as
big", "a secret level after level 2". Every one is drawn by hand, checked, and played by the
playtester before they see it.

## The tool

```bash
python3 "${CLAUDE_SKILL_DIR}/../build-game/gamekit.py" levels
```

If that path doesn't work, it's `~/.claude/skills/build-game/gamekit.py` (on Windows, `python`). It
works on the game they used last (`--game "Name"` for another). **Read `reference.md` next to the
tool first:** the map letters and how far the hero can jump are in it.

## 1. What's there

`gamekit.py levels` lists the levels; `gamekit.py levels --map N` prints one with column and row
numbers. Read `game.json`, and look at the last level's map, so the new one follows on from it.

## 2. The new level

Their words are enough: decide the rest.

- **Where it goes:** at the end, unless they say ("after level 2", "a new first level"). A new last
  level is the new finale: if the game ended on its big boss, make the new level bigger still, or put
  it before the boss level. The win text plays after the last level, so check `text.win` still fits.
- **What's new about it:** a new place (palette, background, music), a new enemy, a new item, a twist
  (`dark`, a time limit, a different goal). It should feel different, not like a copy.
- **A bit harder than the level before,** unless it's a bonus level.
- **The goal:** the same kind as the game, or a change of pace.

Draw the map in `game.json` (in `"levels"`, in the right place), following reference.md: rows the same
length, the hero starting on solid ground, jumps the hero can make, the goal reachable. New enemies or
items go in `"enemies"` (nine at most) and `"items"`.

## 3. A new boss

- **For one level:** put `"boss": {...}` inside that level, and an `X` in its map where the fight
  should be. Its `"goal"` is `"boss"`.
- **The game's boss, bigger:** a new level's own boss can reuse the same emoji with more `hp`, a bigger
  `size`, and more `attacks`.
- **Their drawing as the boss:** `gamekit.py hero photo.jpg --as boss:N` puts it on level N's boss.
  `/draw-hero` has the tips.
- Give every boss a name and one line to say (`"says"`, under 40 characters).

## 4. Check and play it

1. `gamekit.py check`, and fix anything it finds.
2. `gamekit.py playtest --level N` for the new level, then the playtest loop until it's clear: read
   `${CLAUDE_SKILL_DIR}/../playtest/SKILL.md` and follow it.
3. `gamekit.py playtest` once for the whole game: a new last level changes the ending.
4. `gamekit.py play --level N` opens the game right at the new level.

Tell them in two lines what's in it and what the playtester found, then let them play.
