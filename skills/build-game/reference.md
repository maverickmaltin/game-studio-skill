# How a game is made

Every game is a folder in `~/Documents/Game Studio/` (or `GAME_HOME`):

| File | What it is |
| --- | --- |
| `game.json` | The whole design: the hero, the enemies, the boss, the look and the levels, drawn as text maps. |
| `art/` | Drawings and pictures (from `/draw-hero`), used as `"sprite": "hero.png"`. |
| `custom.js` | Optional code for anything the settings below can't do. |
| `index.html` | The game, built by `gamekit.py build`: one file with everything in it. Never edit it: it's rebuilt. |
| `playtest/` | The playtester's report and pictures. |
| `share/` | The zip for putting it online. |

The screen is 480 by 270 game pixels and a tile is 16, so about 30 tiles across and 17 down show at
once. Maps can be much wider (side games scroll) or taller.

## The genres

| Genre | It plays like | Controls (keyboard; phones get buttons) |
| --- | --- | --- |
| `platformer` | Run and jump through levels, stomp enemies, reach the flag. | Arrows, Space to jump, X to attack |
| `runner` | The hero runs by itself; you only jump. Fast and short. | Space to jump |
| `rampage` | A giant hero smashes a city made of `B` blocks. | Arrows, Space to jump, X to punch |
| `topdown` | Seen from above: a maze or an adventure, with keys and doors. | Arrows, Space to swing |
| `shooter` | A ship flies right through space (or the sky, or the sea) and shoots by itself. | Arrows to fly |
| `custom` | Anything else, played with your own rules in `custom.js`. | Whatever you make them |

Pick the closest one. A game about a cat collecting fish is a platformer with a `collect` goal; a
racing-away-from-a-volcano game is a runner; a zombie-survival game is top-down with a `survive`
goal. Only use `custom` when none of them fits.

## game.json

```json
{
  "title": "Dino Rampage",
  "tagline": "You're a dinosaur. The city is made of buildings.",
  "genre": "rampage",
  "player": {"name": "Rex", "emoji": "🦖", "attack": "punch", "hp": 6, "lives": 3},
  "enemies": [{"name": "Police Car", "emoji": "🚓", "behavior": "walk", "shoots": true, "hp": 2}],
  "items": [{"key": "m", "name": "Giant Burger", "emoji": "🍔", "effect": "heal"}],
  "boss": {"name": "Mecha-Mayor", "emoji": "🤖", "hp": 24, "attacks": ["charge", "shoot"], "says": "Those were MY buildings!"},
  "look": {"palette": "city", "background": "city"},
  "sound": {"music": "action"},
  "text": {"win": "Rex is the mayor now.", "lose": "Rex needs a nap."},
  "levels": [{"name": "Downtown", "goal": "destroy", "target": 60, "intro": "Punch the buildings!", "map": ["..."]}]
}
```

Everything has a sensible default, so leave out what you don't need.

### player

| Key | What it does | Default |
| --- | --- | --- |
| `name` | The hero's name. | "You" |
| `emoji` or `sprite` | How it looks: any emoji, or a picture in `art/`. | one per genre |
| `attack` | `stomp` (jump on enemies), `punch`, `sword`, `shoot` or `none`. | stomp; punch in rampage, sword in topdown, shoot in shooter |
| `hp` | Hits it can take (hearts). | 3; 6 in rampage |
| `lives` | Tries before game over. | 3 |
| `size` | How big, 0.5 to 4. | 1; 2.4 in rampage |
| `speed`, `jump` | 0.3 to 3: faster, higher. | 1 |
| `double_jump` | `true` to jump again in the air. | false |
| `faces` | Which way the picture looks, `left` or `right`. Emoji are handled for you. | |
| `turn` | Rotate the picture, in degrees (a rocket emoji gets 45 so it flies flat). | 0 |

### enemies

A list of up to 9. In the maps, `1` is the first enemy, `2` the second, and so on.

| Key | What it does | Default |
| --- | --- | --- |
| `name`, `emoji` or `sprite` | Who it is. | 👾 |
| `behavior` | How it moves (below). | walk; wander in topdown; straight in shooter |
| `hp` | Hits to beat it. | 1 |
| `speed` | 0 to 4. | 1 |
| `size` | 0.5 to 4. | 1 |
| `shoots` | `true` to fire at the hero now and then. | false |
| `damage` | Hearts it takes off. | 1 |
| `points` | Score for beating it. | 100 |
| `stompable` | `false` for spiky things you can't jump on. | true |
| `falls` | `true` to walk off ledges instead of turning round. | false |

Behaviors in side games (platformer, runner, rampage): `walk` (back and forth, turning at walls and
ledges), `patrol` (the same), `chase` (runs at you when you're close, and jumps walls), `hop` (hops
toward you), `fly` (floats back and forth in the air), `turret` (stays put; give it `"shoots": true`).
Top-down: `wander`, `walk`, `chase`, `turret`. Shooter: `straight` (flies at you), `sine` (waves up
and down), `chase` (follows your height), `dive` (swoops at you), `turret`. A behavior you write in
`custom.js` works too.

### items

Coins (`C`), hearts (`H`), keys (`K`) and stars (`S`, a few seconds of power) are built in. Add your
own with a lowercase letter:

```json
"items": [{"key": "m", "name": "Giant Burger", "emoji": "🍔", "effect": "heal", "points": 50}]
```

Effects: `points`, `heal` (a heart back), `life` (an extra life), `power` (a few seconds of
can't-be-hurt), `speed` (a few seconds faster) and `key` (opens a door).

### boss

```json
"boss": {"name": "Mecha-Mayor", "emoji": "🤖", "hp": 24, "size": 4, "speed": 1,
         "attacks": ["charge", "shoot", "summon"], "summon": 2, "says": "Those were MY buildings!", "points": 2000}
```

`attacks` can be `charge` (rushes at you), `jump` (leaps and shakes the ground), `shoot` (fires at you),
`summon` (calls in the enemy that `"summon"` names, counted like the map digits so `1` is the first
enemy, up to three at a time) and `rain` (things fall from the sky). The boss goes where the
`X` is in a map. A level can have its own boss: put `"boss": {...}` inside the level. `hp` is how many
hits it takes: about 12 is a short fight, 20 to 30 a real one. `says` shows when it appears; keep it
under 40 characters.

### look, sound and text

- `look.palette`: `day`, `city`, `sunset`, `night`, `lava`, `ice`, `forest`, `space`, `candy`, `neon`,
  `desert` or `sea`. `look.background`: `hills`, `city`, `space`, `cave`, `forest`, `sea` or `none`.
  `look.font`: `round` or `pixel`. `look.shake`: `false` for no screen shake.
- `sound.music`: `happy`, `action`, `spooky`, `chill`, `epic` or `none`. It's made in the browser, no
  files. A boss fight switches to `epic` on its own.
- `text.win`, `text.lose`, `text.credits` (the end screen; "Made with Claude" by default), and
  `text.start`: the controls line on the title screen, for a `custom` game with its own controls.

### levels

| Key | What it does |
| --- | --- |
| `name` | Shown when the level starts. |
| `map` | The level, as a list of text rows (below). |
| `goal` | `exit` (reach the `E`; in a shooter, the end of the map), `boss` (beat the boss), `destroy` (smash `target` percent of the `B` blocks), `collect` (get every coin, or `target` of them), `survive` (last `time` seconds). |
| `target`, `time` | For the goals above. `time` on any other goal is a time limit. |
| `intro` | One or two short sentences on the level's card. |
| `palette`, `background`, `music` | Change the look or the music for this level. |
| `speed` | Runner only: how fast it runs, 0.3 to 4. |
| `boss` | This level's own boss. |
| `dark` | `true`: only the area around the hero is lit. |

## The maps

Each level is a list of rows, all the same length, one character a tile:

| Character | Is |
| --- | --- |
| `.` | empty |
| `#` | ground or wall |
| `=` | a platform you can jump up through and stand on |
| `^` | spikes |
| `~` | water or lava (deadly in side games; a wall in top-down ones) |
| `B` | a building block (rampage: smash it) |
| `D` | a locked door (needs a key) |
| `E` | the exit flag |
| `!` | a checkpoint |
| `P` | where the hero starts |
| `X` | the boss |
| `C` `H` `K` `S` | coin, heart, key, star |
| `1`-`9` | enemies |
| `a`-`z` | your own items |

```
..........................................
..........................................
....................CCC...................
...................=====..........C.C.....
..............................1..=====....
.P.........1.........^^..........!....E...
####################..####################
####################..####################
```

`gamekit.py levels --map 2` prints a level with column and row numbers, to talk about places in it.

### What the hero can do (so every level can be beaten)

| Genre | Jumps up | Jumps across |
| --- | --- | --- |
| platformer | 3 tiles | a 3-tile gap; 2 is comfortable |
| runner | 3 tiles | a 4-tile gap; it can't stop, so space things out |
| rampage | 3 tiles | a 2-tile gap. The hero is about 2 tiles wide and 3 tall: leave it that much room at `P` |
| custom | whatever `custom.js` says | |

- Put `P` on the row just above the ground, with nothing solid on it.
- Put enemies, coins and items on empty tiles, standing on ground (unless they fly). Every character
  is one tile, so a letter written into a row of `#` makes a hole there, with the thing sunk in it:
  put it on the empty row above instead. `check` warns about it.
- Side games need ground at the bottom, and an `E` (or an `X`) at the far end.
- Close top-down maps with `#` all round, and put a `K` before every `D`.
- In a shooter, the screen scrolls right by itself: rows are the height of the screen (17 fits it),
  and the boss goes near the end.
- A checkpoint (`!`) every 40 columns or so on long levels, so a death doesn't send you back to the start.
- Three levels make a good first game: one that teaches, one that tests, one with a boss.

The playtester checks all of this for real by playing it, so don't worry about being exact. Make it
fun and let it find the mistakes.

## Pictures

Emoji are the fastest way to a good-looking game: they look sharp at any size. Most emoji face left
(the kit knows which, and flips them to face where they're going). `/draw-hero` turns a drawing or a
photo into a picture in `art/`, used as `"sprite"`.

Make it your own: original names, characters and worlds. Don't copy a real game's name, characters,
levels, look or music, even if someone asks for "X but with Y": make an original game in that spirit.

## custom.js

For anything the settings can't do. The kit puts it in the game after the engine.

```js
// A new enemy behavior: zigzags toward the hero.
Studio.behavior("zigzag", (enemy, world, api) => {
  enemy.timer++;
  api.move(world, enemy, -1.2, Math.sin(enemy.timer * 0.1) * 2);
});

// Every frame.
Studio.on("update", (world, api) => {
  if (world.coins >= 10 && !world.vars.bonus) { world.vars.bonus = true; world.score += 1000; }
});
```

- **Hooks:** `Studio.on(name, fn)` with `"start"` (world, api) when a level starts, `"update"` (world,
  api) every frame, `"hit"` (world, enemy, how, api), `"defeat"` (world, enemy, api), `"pickup"`
  (world, item, api), and `"draw"` (ctx, world, api) to draw on top.
- **A whole new game:** `"genre": "custom"` and `Studio.custom = {init(world, api) {...}, update(world,
  api) {...}}`. `update` runs every frame instead of the normal hero controls; add `topdown: true` for
  a game seen from above.
- **The world:** `world.player` (`x`, `y`, `w`, `h`, `vx`, `vy`, `on` (standing on something), `hp`,
  `facing`), `world.input` and `world.prev` (`l`, `r`, `u`, `d`, `j` jump, `a` attack: this frame and
  the last), `world.t` (frames, 60 a second), `world.ents` (enemies and items), `world.score`,
  `world.coins`, `world.lives`, and `world.vars` for your own things.
- **The api:** `move(world, thing, dx, dy)` (moves it, stopping at walls: then `thing.hitX` or `hitY`
  is set, and it returns true when it lands), `tileAt(world, tx, ty)` and `setTile(world, tx, ty, code)`
  with the codes in `api.T` (`EMPTY`, `SOLID`, `PLAT`, `SPIKE`, `LIQUID`, `BUILD`, `DOOR`, `EXIT`, `CHECK`), `solidAt`,
  `hurt(world, cause)`, `die(world, cause)`, `damage(world, enemy, n)`, `clear(world)` (the level is
  won), `fireAt(world, from, to, speed)`, `addEnemy(world, n, tx, ty)` (n counts from 0),
  `addItem(world, key, tx, ty)`, `rnd(world)` (a random number), `event(world, "jump", x, y)` (a sound
  and a puff), and `TS` (16), `W` (480), `H` (270).
- Keep your own state in `world.vars`, never in variables outside it: the playtester copies the world
  to look ahead, and anything outside it gets out of step.
- Use `rnd(world)`, not `Math.random()`, for the same reason.
- An error doesn't stop the game: the playtest reports it with the line in `custom.js`.
