# Sample: a `/design-game` run, then the other skills

A real run. Claude followed the skill files on a Mac, starting from one sentence, and the outputs below
are what the kit printed. The "kid's drawing" is a stand-in drawn by the computer (a sample), and nothing
was uploaded anywhere.

**Play the result:** download [dino-rampage-sample.html](dino-rampage-sample.html) and open it in your
browser. Arrows to move, Space to jump, X to punch.

## What they typed

```
/design-game build me a game where I'm a dinosaur knocking over buildings in a city
```

## What it designed

A `rampage` game (a giant hero smashing a city made of blocks), written into `game.json`:

- **Dino Rampage.** "You're a dinosaur. The city is in the way."
- **Rex** 🦖, who punches: 6 hearts and 3 lives.
- **Enemies:** a Police Car 🚓 that drives back and forth and shoots, a Helicopter 🚁 that flies and
  shoots, and a Tiny Tank 🚜 that hops at you. A Giant Burger 🍔 gives a heart back.
- **The boss:** the Mecha-Mayor 🤖, who charges, shoots and calls in police cars, shouting "Those were MY
  buildings!"
- **Level 1, Downtown:** smash 70% of the city. **Level 2, Harbor Bridge:** the same, with water gaps
  to jump. **Level 3, City Hall:** the boss fight.
- A sunset city, action music, and the ending "Rex is the mayor now."

Level 1, as the map in `game.json` (`gamekit.py levels --map 1`). `B` is a building block, `P` is
where Rex starts, `1` and `2` are enemies, `C` a coin, `H` a heart, `m` the burger:

```
     123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890
  6  ........................................BBBBBB............................................
  7  ........................................BBBBBB..................................BBBBB.....
  8  ....................BBBBB...............BBBBBB................BBBBB.............BBBBB.....
  9  ..........BBBB......BBBBB...............BBBBBB......BBBB......BBBBB.............BBBBB.....
 10  ..........BBBB......BBBBB......BBB......BBBBBB......BBBB......BBBBB......BBB....BBBBB.....
 11  ..........BBBB......BBBBB......BBB......BBBBBB......BBBB......BBBBB......BBB....BBBBB.....
 12  ..........BBBB......BBBBB......BBB......BBBBBB......BBBB......BBBBB......BBB....BBBBB.....
 13  ..P.......BBBB...1..BBBBB.C....BBB..1...BBBBBB.H....BBBB.2....BBBBm...1..BBB....BBBBB.....
 14  ##########################################################################################
```

## The playtester, before anyone touched it

**Round 1:**

```
LEVEL 1  Downtown: BEATEN in 0:23, easy, no deaths, smashed 77%, coins 1/1
LEVEL 2  Harbor Bridge: BEATEN in 0:22, easy, no deaths, smashed 66%, coins 1/1
LEVEL 3  City Hall: BEATEN in 0:36, fair, 1 death (a shot), hurt 6 times, Mecha-Mayor: beaten in 26.3 s
WARN     Level 3: an enemy starts inside a wall (the first at column 55, row 12).
RESULT   ALL CLEAR: 3 of 3 levels beaten, 1 warning
```

A building had been drawn over the boss's spot, so the Mecha-Mayor started inside it. Claude took the
building out.

**Round 2:** all clear, but the Mecha-Mayor went down in 17 seconds, which is too easy for a final boss.
Claude raised it from 22 hits to 30.

**Round 3:**

```
LEVEL 3  City Hall: BEATEN in 0:31, fair, no deaths, hurt 5 times, Mecha-Mayor: beaten in 21.6 s
RESULT   ALL CLEAR: 3 of 3 levels beaten
```

## Then the other skills

**`/draw-hero make this my dinosaur`**, with a phone photo of a crayon dinosaur (stored sideways, the
way phones do):

```
SPRITE   .../Dino Rampage/art/hero.png (128x89), cut out from the paper, 13% of the photo
CHECK    .../gamekit-check-hero.png  (the sprite on a checkerboard and on the game's sky: look at it)
```

The paper, the table and a scribble in the corner were left out, and Rex is now the drawing.

**`/add-level add a level on the rooftops with a helicopter boss`** added Level 4, Rooftops, at night,
with its own boss, the Chopper Chief 🚁 ("Rex, you're grounded!"). The playtester's first look showed
a police car sunk into a roof, so Claude moved the enemies up onto the roofs. (`check` now warns about
that before the playtest.)

**`/share-game`** packed it up, ready to upload, without uploading anything:

```
ZIP      .../Dino Rampage/share/dino-rampage.zip (52 KB): index.html inside, to upload
ITCH     itch.io/game/new (free account): kind of game HTML, upload the zip, tick the box to play it in the browser, embed 960 x 540, Mobile friendly; it starts private: set it to Public to share it
```

The whole game, played once more at the end:

```
PLAYED   in 14 s, trying 12 hours of moves in its head to pick each one
LEVEL 1  Downtown: BEATEN in 0:23, easy, no deaths, smashed 77%, coins 1/1
LEVEL 2  Harbor Bridge: BEATEN in 0:22, easy, no deaths, smashed 66%, coins 1/1
LEVEL 3  City Hall: BEATEN in 0:31, fair, no deaths, hurt 5 times, Mecha-Mayor: beaten in 21.6 s
LEVEL 4  Rooftops: BEATEN in 1:01, fair, 1 death (a shot), hurt 8 times, coins 2/2, Chopper Chief: beaten in 25.9 s
RESULT   ALL CLEAR: 4 of 4 levels beaten
```

The playtester's pictures: the title, the start and end of every level, both boss fights, the one death,
and the ending.

![The playtester's pictures of every level](dino-rampage-sample.jpg)

## What Claude told them after /design-game

> I made Dino Rampage: you're Rex, a giant dinosaur smashing a city, in three levels.
>
> - Level 1, Downtown: punch the buildings until 70% of the city is rubble. Police cars and a
>   helicopter try to stop you.
> - Level 2, Harbor Bridge: the same smashing, but now there are gaps with water in the way, and tiny
>   hopping tanks. Don't fall in.
> - Level 3, City Hall: boss fight against the Mecha-Mayor, a robot who shouts "Those were MY
>   buildings!", charges at you, fires at you and calls in police cars. It takes about 30 hits.
>
> Controls: arrow keys to move, Space to jump, X to punch (P pauses, M turns the sound off). On a
> phone, buttons show up on the screen.
>
> The playtester (a robot that plays the whole game in a hidden browser) beat all 3 levels. It found one
> thing: an enemy that started inside a building next to the boss, so I moved the building away. It also
> finished the Mecha-Mayor fight in 17 seconds with 22 hits, which was too easy, so I raised that to 30
> hits. Played again: all clear.
>
> Next you can: use your own drawing as the hero (`/draw-hero`), add more levels and bosses
> (`/add-level`), watch the playtester play it on screen, or get a link for your friends (`/share-game`).
