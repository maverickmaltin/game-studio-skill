---
name: playtest
description: "The playtester: a robot plays the whole game by itself in a hidden browser, every level from start to finish, finds the bugs (levels nobody can beat, places it gets stuck, crashes, missing pictures, things that are too hard or too short) and Claude fixes them and plays again until it's all clear, before you've touched it. Use for /playtest, \"playtest my game\", \"test my game\", \"find the bugs\", \"is my game beatable\", \"why can't I beat level 2\", \"fix my game\", \"watch it play\"."
argument-hint: "[which level, if just one]"
---

# /playtest

The playtester plays the game itself: every level, start to finish, in a hidden browser. It plays like
a very good player, trying its moves ahead of time to pick the best one, so when it can't get past
something, most people can't either. It writes down everything that goes wrong and takes pictures.
You fix what it found and send it back in, until it's all clear, so they get a game that works before
they've touched it.

## The tool

```bash
python3 "${CLAUDE_SKILL_DIR}/../build-game/gamekit.py" playtest
```

If that path doesn't work, it's `~/.claude/skills/build-game/gamekit.py` (on Windows, `python`).
`reference.md` next to it is how a game is made. It needs Chrome, Edge, Brave or Chromium on the
computer (the game itself plays in any browser): `gamekit.py doctor` checks.

## 1. Play it

`gamekit.py playtest` rebuilds the game and plays every level (`--level 3` for one). It takes a few
seconds, or a minute for a big game. It prints:

- `LEVEL 1  Downtown: BEATEN in 0:23, easy, no deaths, smashed 63%`: one line a level, with how it
  felt (`easy`, `fair`, `hard`), every death and what caused it, hits taken, coins, the boss fight.
  `GAME OVER`, `STUCK` or `NOT FINISHED` when the robot couldn't beat it.
- `ERROR`, `WARN` and `NOTE` lines, each with a `FIX` under it.
- `CRASH` lines: errors in the code, with the line in `custom.js` and the moment it happened.
- `PICTURES`: `playtest/sheet.jpg`, one picture with the title screen, the start of each level, deaths,
  the boss fight, where it got stuck, and the ending. Each one is also its own file in `playtest/`.
- `RESULT`: `ALL CLEAR` when every level was beaten with no errors (any warnings are counted after
  it), or how many errors and warnings are left. `playtest/report.json` has it all.

The `PLAYED` line says how long it took, and how much playing it tried out in its head to choose its
moves: the robot looks ahead before every move, which is why it plays so well.

## 2. Look at the pictures

Always open `playtest/sheet.jpg` and look, even when it's all clear: the robot can't see. Check that
the hero shows up and faces the way it moves, nothing is a coloured blob (a missing picture), the
text fits on the cards, and things are where you meant them (enemies on the ground, not inside walls).
For a death or a stuck spot, print that level with `gamekit.py levels --map N` and find the column and
row it gave.

## 3. Fix it

Fix the cause, in `game.json` (or `custom.js`), never in `index.html` or `engine.js`:

| It says | It's usually | Fix |
| --- | --- | --- |
| Lost all its lives / died 3 times | A gap too wide, a jump too high, too many enemies in one place, spikes where you land | Narrow the gap (2 tiles is comfortable), add a platform, fewer enemies, a heart (`H`) or a checkpoint (`!`) before it. reference.md has how far each hero jumps. |
| Got stuck at a column and row | A wall too high, no way up, a door with no key, the exit walled in | Open the way: a step, a platform, a key before the door. |
| Not finished | The goal is out of reach, or the level is very long | A smaller `target`, a shorter level, an exit it can reach. |
| `CRASH` in `custom.js` line N | A mistake in the code | Read that line and fix it. |
| `CRASH` in `engine.js` | Something the engine can't handle, almost always from `custom.js` or a strange value | Find what in `custom.js` or `game.json` led there. Don't change `engine.js`. |
| A picture is missing | The file isn't in `art/`, or the name is different | Fix the name, or `/draw-hero` again. |
| The boss never showed up, or couldn't be hurt | The `X` is off the path, or out of reach | Put the boss on the ground where the hero passes. |
| Beaten in a few seconds, the boss went down in 3 | Too short, too easy | A longer level, more boss `hp`. |
| `hard` | The robot sees the future, so people will die more | Make the worst part easier, unless they asked for hard. |

Fix the errors first, then the warnings: a warning is something a player would notice (an enemy stuck
in a wall, text that doesn't fit). Leave one only when it's on purpose, and say why. Change only what
needs changing, then `playtest` again. Up to five rounds. If the same spot still fails
after three tries, rethink that part of the level instead of nudging it. If something is still wrong
after five rounds, stop and tell them plainly what's left.

## 4. Tell them

In plain words: what the playtester did, what it found, what you changed, and the result. For example:
"The playtester played all 3 levels. It fell into the gap after the second building on level 2 twice
and couldn't get past it, so I narrowed it from 4 tiles to 2. The Mecha-Mayor went down in 3 seconds,
so it has 24 hits now instead of 8. Played again: all clear, no deaths." Then `gamekit.py play` if
they haven't played it yet.

**Watch it play:** `gamekit.py play --watch` opens the game with the playtester playing it on screen,
in real time. Any key hands them the controls.

## What it can't judge

If they ask whether the game is perfect, be straight: the playtester finds what stops a level being
beaten, crashes, missing pictures, things stuck in walls, and levels that are too hard or too short.
It can't tell whether the game is fun, whether a joke lands, or how it sounds, and it plays with the
keyboard (the phone buttons do the same moves). That part is theirs: play it, and say what to change.
