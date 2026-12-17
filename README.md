# The Game Studio skill

**Turn Claude into your own game studio. It builds any game you can dream up, so you can actually
play it.** It's completely free, and it's not just one skill. It's 6 of them, and every one does a
different job:

- **It designs the whole game from one sentence:** the hero, the enemies, the levels, the boss, the
  look and the music.
- **It builds it so you can play it right in your browser,** on a computer or a phone, with nothing to
  install.
- **It turns any drawing into your main character.** Take a photo of a crayon drawing, and it's cut
  out from the paper and running around in your game.
- **It adds new levels and bosses whenever you ask.**
- **It gives you a link you can send to your friends.**
- **The playtester.** It plays the whole game by itself, every level from start to finish, finds the
  bugs (levels nobody can beat, places it gets stuck, crashes, missing pictures, parts that are too
  hard), and Claude fixes them before you've even touched it. You can even watch it play.

Ask for "a game where I'm a dinosaur knocking over buildings in a city", and a few minutes later you've
got a finished game with three levels and a boss, already playtested, open in your browser.

Free and MIT, no API key and no credits: it all runs on your computer.

## Install in 30 seconds

1. Open the **Claude desktop app** and choose **Code**. Under the message box, keep **Local** picked
   and choose a folder.
2. Paste this in and press Enter:

```
https://github.com/maverickmaltin/game-studio-skill
Install this skill, then confirm /design-game works.
```

Just the link and "install this skill" works too. Then start a new Code chat and type `/design-game`
with your idea.

You need a paid Claude plan (Pro or higher), because the Code tab isn't on the Free plan. It has to
be **Code**: pasting the link into a normal chat doesn't install anything.

### What "install this skill" does

It puts the 6 skill folders in `~/.claude/skills/`, where Claude Code finds your skills in every
session. On a Mac, Linux, or Windows with Git Bash, that's one command, and it doesn't need Git:

```bash
mkdir -p ~/.claude/skills && cd ~/.claude/skills && curl -fsSL https://github.com/maverickmaltin/game-studio-skill/archive/refs/heads/main.tar.gz | tar -xz && cp -R game-studio-skill-main/skills/* . && rm -rf game-studio-skill-main && ls -d design-game build-game draw-hero add-level share-game playtest
```

It downloads this repo, copies the 6 skill folders across, deletes the download and lists what's
installed: `design-game`, `build-game`, `draw-hero`, `add-level`, `share-game` and `playtest`. To
check the tools work:

```bash
python3 ~/.claude/skills/build-game/gamekit.py doctor
```

It lists what your computer has, and ends with `READY` when everything's there. Claude, if you're
installing this for someone: first check whether `~/.claude/skills/` already has a folder with one of
those 6 names that isn't from this pack, and ask before replacing it. Then run those two commands and
tell them to type `/design-game` and their idea in a new Code chat, or `/reload-skills` in this one.

After that:

- **New skills show up in a new Code chat.** If typing `/des` shows nothing, start one, or type
  `/reload-skills`.
- **Python 3 runs the tools.** Check with `python3 --version`. On a Mac, if it's missing, a box from
  Apple offers to install it for free. Click Install, wait, and try again.
- **The playtester uses Chrome, Edge, Brave or Chromium** in a hidden window. The games themselves play
  in any browser, Safari and phones included.
- **Photos of drawings:** on a Mac, any photo works, iPhone photos too. On Windows and Linux, PNG
  pictures work as they are; for JPG and other photos, install ffmpeg (free): `winget install --id
  Gyan.FFmpeg` on Windows, `sudo apt install ffmpeg` on Linux.
- **To update**, run the same command again. Your games, in `~/Documents/Game Studio/`, are left alone.
- **To remove it all**, say "remove the game studio skills", or run
  `rm -rf ~/.claude/skills/{design-game,build-game,draw-hero,add-level,share-game,playtest}`. Your
  games stay in `~/Documents/Game Studio/` until you delete them.

## The 6 skills

| Command | What it does |
| --- | --- |
| `/design-game` | One sentence becomes a whole game. It picks the kind of game (a platformer, a runner, a city-smashing rampage, a top-down adventure, a space shooter, or something new with its own rules), then designs the hero, the enemies, three levels that get harder, a boss, the look and the music. Then it builds it, has the playtester play it, fixes what it finds, and opens it. |
| `/build-game` | Builds the game into one file and opens it in your browser: the keyboard, a game controller, or buttons on the screen on a phone. The music and the sound effects are made right in the browser, and your best score is saved. No installs, and no internet needed. |
| `/draw-hero` | Turns any drawing into a character. A phone photo of a crayon drawing, a doodle or a sketch is cut out from the paper, cleaned up and outlined, and becomes your hero, or an enemy, the boss or an item. It shows you the cut-out to check. |
| `/add-level` | New levels and bosses whenever you ask: "a lava level", "a final boss twice as big", "a secret level after level 2". Each one is drawn, checked and played by the playtester before you see it. |
| `/share-game` | A link to send your friends, so they can play on their phone or computer. It packs the game up and walks you through putting it online free: itch.io (a real game page), Cloudflare Drop (a link in a minute, no account) or Netlify. Nothing goes online until you say so. |
| `/playtest` | The playtester. It plays every level from start to finish by itself, like a very good player, and writes down everything that goes wrong, with pictures: levels it can't beat, where it got stuck, what killed it, crashes in the code, missing pictures, parts that are too hard or too short. Claude fixes them and sends it back in, until it's all clear. You can watch it play, too. |

See it work first: [a sample `/design-game` run](examples/dino-rampage-sample.md), with the
playtester's pictures, and [the game it made](examples/dino-rampage-sample.html) (download it and
open it in your browser).

## Your first 15 minutes

1. **Install it** (above). One minute.
2. **Make a game.** In a new Code chat, type `/design-game a game where I'm a dinosaur knocking over
   buildings in a city`, or your own idea. A few minutes later it opens in your browser, already
   playtested.
3. **Play it.** Arrows to move, Space to jump, X to attack. On a phone, there are buttons.
4. **Change anything.** "Make the police cars faster", "add a level on the rooftops", "the boss should
   be a giant robot pigeon".
5. **Put your drawing in it.** Take a photo of a drawing, attach it, and type `/draw-hero`.
6. **Watch the playtester.** Say "let me watch the playtester play it". Press any key to take over.
7. **Send it to a friend.** Type `/share-game`.

## The fine print

**What the playtester can and can't tell.** It plays every level for real, and it finds what stops a
level being beaten, crashes, missing pictures, things stuck in walls, and parts that are too hard or
too short. It can't tell whether the game is fun, or whether the jokes land: that's yours. Play it and
say what to change.

**2D games that run in a browser.** Platformers, runners, rampages, top-down adventures, shooters, and
new ideas with a bit of code. Not 3D, not online multiplayer, and not a huge open world.

**Your own game.** Original names, characters and worlds. Ask for "a game like X" and you get an
original game in that spirit, never a copy of a real game's characters, levels, art or music.

**Emoji look different on each device.** The characters are emoji unless you draw your own, and phones,
Macs and Windows draw emoji their own way, so a character can look a little different, or now and then
face the other way, on a friend's device. Your drawings look the same everywhere.

**Sharing it.** A link that stays up needs a free account (itch.io or Netlify). Without one, a
Cloudflare Drop link lasts 60 minutes. Nothing is uploaded until you say so, and you sign in yourself.

**Drawings and photos.** A drawing works best: thick lines, plain paper, good light. A photo of a
person only with their OK (and a parent's OK for a child), and never a celebrity.

**Your games stay yours.** Everything runs on your computer and stays in `~/Documents/Game Studio/`.
The playtester plays in a hidden browser on your computer, and nothing is sent anywhere.

**Not made by them.** This isn't affiliated with any game company, or with itch.io, Netlify or
Cloudflare.

## For power users

- **As a plugin**, inside Claude Code: `/plugin marketplace add maverickmaltin/game-studio-skill`,
  then `/plugin install game-studio@game-studio-skill`. Plugin commands get a prefix:
  `/game-studio:design-game`.
- **For one project only:** copy the `skills/` folders into that project's `.claude/skills/`.
- **No Claude Code?** The skills need their tool to build and playtest the game, so they run in Claude
  Code (the Code tab) only.
- **Write games by hand:** [reference.md](skills/build-game/reference.md) has every setting, the map
  letters, how far each hero can jump, and the `custom.js` API for your own rules.
- **Your games somewhere else:** set `GAME_HOME` to a folder.

The tool runs on plain Python 3.9 or newer with nothing else to install (on Windows, type `python`
instead of `python3`). The games are plain HTML with the whole engine inside, so they run anywhere.

```bash
python3 skills/build-game/gamekit.py doctor                    # Python, a browser for the playtester, photos
python3 skills/build-game/gamekit.py new "Dino Rampage" --genre rampage   # a new game, with a starter level
python3 skills/build-game/gamekit.py check                     # look over game.json for mistakes
python3 skills/build-game/gamekit.py play                      # build it and open it (--level 2, --watch)
python3 skills/build-game/gamekit.py playtest                  # the robot plays every level: a report and pictures
python3 skills/build-game/gamekit.py levels --map 2            # level 2, with column and row numbers
python3 skills/build-game/gamekit.py hero drawing.jpg          # a drawing as the hero (--as boss, enemy:2, item:g)
python3 skills/build-game/gamekit.py share                     # the zip to upload, and where to put it
python3 skills/build-game/gamekit.py list                      # your games
python3 skills/build-game/gamekit.py status                    # the game you're on, and what's next
```

## License

MIT. Use it, change it, share it.
