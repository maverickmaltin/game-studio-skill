---
name: build-game
description: "Build a game made with the Game Studio skills into one file and open it in the browser to play, on a computer or a phone, with nothing to install. Use for /build-game, \"build my game\", \"let me play it\", \"open my game\", \"run the game\", \"play my game\", \"I changed the game, rebuild it\"."
argument-hint: "[which game, if there's more than one]"
---

# /build-game

Turns the game's design into a real game they can play right in their browser: one file, called
`index.html`, with everything inside it (the game, the pictures, the music), so it runs on any
computer or phone with no installs and no internet.

## The tool

```bash
python3 "${CLAUDE_SKILL_DIR}/gamekit.py" play
```

If that path doesn't work, it's `~/.claude/skills/build-game/gamekit.py` (on Windows, `python`).
`reference.md` in this folder is how a game is made. The tool works on the game they used last; add
`--game "Name"` for another one (`gamekit.py list` shows them all).

No game yet? That's `/design-game`: read `${CLAUDE_SKILL_DIR}/../design-game/SKILL.md` and do that.

## 1. Check it

`gamekit.py check`. It reads `game.json` and lists anything wrong (`ERROR`, `WARN`, `NOTE`), each
with a `FIX`. Fix the errors in `game.json` first: a typo in the file shows the line and column.

## 2. Build and playtest it

`gamekit.py build` makes `index.html`. If the game changed since the last playtest (`gamekit.py
status` says), run the playtester before they play: read `${CLAUDE_SKILL_DIR}/../playtest/SKILL.md`
and follow it. A quick look at one changed level is `gamekit.py playtest --level N`.

## 3. Play it

`gamekit.py play` builds it and opens it in their browser (`--level 2` starts at level 2). Tell them
the controls:

- **Keyboard:** arrows to move, Space to jump (or to swing a sword, in a game seen from above), X to
  attack, P to pause, M to turn the sound on and off. A shooter flies with the arrows and shoots by
  itself. A game controller works too.
- **Phone or tablet:** buttons appear on the screen. To get it onto a phone, it needs a link:
  `/share-game`.
- **The best score** is kept in that browser.

`gamekit.py play --watch` opens it with the playtester playing on screen, in real time: any key hands
over the controls. It's a fun way to show someone the game.

## If something's wrong

- **A blank page, or "the game didn't load":** `gamekit.py playtest` finds the error and where it is.
- **Pictures missing:** they have to be in the game's `art` folder, with the same names as in
  `game.json`.
- **Changes don't show:** rebuild with `play` (or `build`) after every change to `game.json`, `art`
  or `custom.js`, then reload the page.
- **Never edit `index.html`:** it's rebuilt every time. Change `game.json` and `custom.js` instead.

`gamekit.py doctor` checks the computer has what the kit needs (Python, a browser for the playtest,
and on Windows or Linux, ffmpeg for photos that aren't PNG).
