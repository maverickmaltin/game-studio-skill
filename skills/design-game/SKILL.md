---
name: design-game
description: "Design a whole video game from one sentence and make it playable: the hero, the enemies, the levels, the boss, the look and the music, then build it, let the playtester play it and fix what it finds, and open it in the browser. Use for /design-game, \"make me a game\", \"build me a game where...\", \"design a game about...\", \"I want a game where I'm a...\", \"turn my idea into a game\"."
argument-hint: "[one sentence: the game you want]"
---

# /design-game

One sentence in, a finished game out: designed, built, played and fixed by the playtester, then open
in their browser. "A game where I'm a dinosaur knocking over buildings in a city" becomes a game with
three levels and a boss, in a few minutes.

## The tool

```bash
python3 "${CLAUDE_SKILL_DIR}/../build-game/gamekit.py" new "Dino Rampage" --genre rampage
```

If that path doesn't work, it's `~/.claude/skills/build-game/gamekit.py` (on Windows, type `python`
instead of `python3`). All six skills use it. Each game gets its own folder in
`~/Documents/Game Studio/` (the `NEW` line), and the tool remembers the last one, so the other skills
pick it up. **Read `reference.md` next to the tool before you write anything:** it's how a game is
made, with every setting, the map letters, and how far the hero can jump.

## 1. The idea

Their one sentence is enough. Don't send a list of questions: decide, and say what you picked. Only
ask when the sentence could be two very different games ("a game about my dog": running and jumping,
or a maze?). If they want their own drawing as the hero, make the game first, then `/draw-hero`.

Decide:

- **The genre** that fits (the table in reference.md). A dinosaur smashing a city is `rampage`; a cat
  collecting fish is a `platformer` with a `collect` goal; escaping a volcano is a `runner`; a zombie
  night is `topdown` with `survive`.
- **The hero**: who they are and how they fight. An emoji is fine: they look sharp at any size.
- **Two or three enemies** that belong in that world, moving in different ways.
- **A boss** for the last level, with a name, a few attacks and one line to shout.
- **Three levels**: one that teaches, one that tests, one with the boss. More if they ask.
- **The look and the music**: a palette, a background, a mood.
- **A title**, short and fun, a tagline, and the win and lose lines. A little humour goes a long way.

## 2. Make it

1. `gamekit.py new "Title" --genre <genre>`. It makes the folder with a small starter game.
2. Write `game.json` over the starter, the whole design, following reference.md. Draw the maps by
   hand and make every level different: a new shape, a new idea, a little harder. Rows all the same
   length, ground under the hero, the goal reachable.
3. `gamekit.py check`. Fix every `ERROR`, then the `WARN`s, and check again.

Make it theirs and make it original: your own names, characters and worlds. If they ask for a copy of
a real game ("Mario but..."), make an original game in that spirit, with nothing taken from it, and
say so in a few words. Keep it cartoon-friendly: stomps, punches and smashing, nothing gory, unless
they clearly want something else and it's theirs to play.

## 3. Playtest it before they touch it

Run the playtester and fix what it finds: read `${CLAUDE_SKILL_DIR}/../playtest/SKILL.md` and follow
it, until the result is `ALL CLEAR` with no warnings left (or five rounds). Look at the pictures, not
just the words.

## 4. Hand it over

`gamekit.py play` builds it and opens it in their browser. Then tell them, short:

- What you made: the title, the hero, the levels in a line each, the boss.
- The controls (on a phone it shows buttons).
- What the playtester did and what you fixed: "It played all 3 levels and fell into the gap on level
  2 twice, so I made it narrower. All clear now."
- What they can do next: their own drawing as the hero (`/draw-hero`), more levels and bosses
  (`/add-level`), watch the playtester play it (`gamekit.py play --watch`), and a link for their
  friends (`/share-game`).

## Changing it

"Make the dinosaur bigger", "more police cars", "it's too hard": change `game.json`, `check`,
playtest the levels you touched (`playtest --level N`), then `play`. Keep everything they didn't ask
to change. Anything the settings can't do (a new rule, a new kind of enemy, a power-up that does
something special) goes in `custom.js`: reference.md shows how.
