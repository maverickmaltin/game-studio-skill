#!/usr/bin/env python3
"""The Game Studio kit: makes, checks, builds, playtests and packs up browser games.

A game is a folder with a game.json (the design: hero, enemies, levels drawn as text maps),
an art folder for drawings, and an optional custom.js. `build` turns it into index.html:
the whole game in one file that runs in any browser, phones included.

  gamekit.py new "Title" --genre rampage    start a game folder with a starter game.json
  gamekit.py check                          look over game.json for mistakes
  gamekit.py build [--open]                 make index.html
  gamekit.py play [--level N]               build it and open it in the browser
  gamekit.py levels [--map N]               list the levels, or print one map with a ruler
  gamekit.py hero PHOTO [--as player]       turn a drawing into a sprite and put it in the game
  gamekit.py playtest [--level N]           a robot plays every level in a hidden browser and reports
  gamekit.py share                          make the zip to put the game online
  gamekit.py status | list | doctor

Games live in ~/Documents/Game Studio (set GAME_HOME to change it). --game NAME picks one;
otherwise it's the game folder you're in, or the one you worked on last.
Python 3.9+ and nothing else to install. The playtest needs Chrome, Edge, Brave or Chromium.
MIT licence.
"""
import argparse
import base64
import collections
import json
import math
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time
import webbrowser
import zipfile
import zlib
from pathlib import Path

KIT = Path(__file__).resolve().parent
ENGINE = KIT / "engine.js"

GENRES = ["platformer", "runner", "topdown", "rampage", "shooter", "custom"]
GOALS = ["exit", "boss", "destroy", "collect", "survive"]
ATTACKS = ["stomp", "punch", "sword", "shoot", "none"]
EFFECTS = ["points", "heal", "life", "power", "speed", "key"]
BEHAVIORS = ["walk", "patrol", "chase", "hop", "fly", "turret", "wander", "straight", "sine", "dive"]
BOSS_MOVES = ["charge", "jump", "shoot", "summon", "rain"]
PALETTES = ["day", "city", "sunset", "night", "lava", "ice", "forest", "space", "candy", "neon", "desert", "sea"]
BACKDROPS = ["hills", "city", "space", "cave", "forest", "sea", "none"]
MOODS = ["happy", "action", "spooky", "chill", "epic", "none"]
MAP_KEY = {
    ".": "empty", "#": "ground or wall", "=": "platform (stand on it, jump up through it)", "^": "spikes", "~": "water or lava",
    "B": "building block (smash it)", "D": "locked door (needs a key)", "E": "exit flag", "!": "checkpoint", "P": "the hero's start",
    "X": "the boss", "C": "coin", "H": "heart", "K": "key", "S": "star (a few seconds of power)",
    "1-9": "enemy 1 to 9 from \"enemies\"", "a-z": "an item from \"items\"",
}
KNOWN = set(".#=^~BDE!PXCHKS")
TOP_KEYS = {"title", "tagline", "genre", "player", "enemies", "items", "boss", "look", "sound", "text", "levels", "seed", "notes"}
ART_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml"}


def out(tag, msg=""):
    print(f"{tag:<8} {msg}".rstrip())


def stop(msg, *more):
    out("STOP", msg)
    for m in more:
        out("", m)
    sys.exit(1)


def games_home():
    return Path(os.environ.get("GAME_HOME") or (Path.home() / "Documents" / "Game Studio")).expanduser()


def slug(text):
    s = re.sub(r"\(.*?\)", " ", str(text)).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s or "game"


def folder_name(title):
    name = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', " ", str(title)).strip().strip(".")
    return re.sub(r"\s+", " ", name)[:80] or "My Game"


def rel(path, folder):
    try:
        return str(Path(path).relative_to(folder))
    except ValueError:
        return str(path)


def size_text(n):
    return f"{n / 1048576:.1f} MB" if n >= 1048576 else f"{max(1, round(n / 1024))} KB"


# ---------------------------------------------------------------------------- finding and reading a game

def all_games():
    home = games_home()
    if not home.exists():
        return []
    return sorted((d for d in home.iterdir() if d.is_dir() and (d / "game.json").exists()),
                  key=lambda d: (d / "game.json").stat().st_mtime, reverse=True)


def find_game(name=None):
    if name:
        p = Path(name).expanduser()
        if p.is_file() and p.name == "game.json":
            return p.parent.resolve()
        if p.is_dir() and (p / "game.json").exists():
            return p.resolve()
        want = slug(name)
        for d in all_games():
            if slug(d.name) == want or d.name.lower() == str(name).lower():
                return d
        names = ", ".join(d.name for d in all_games()[:8]) or "none yet"
        stop(f'There\'s no game called "{name}" in {games_home()}.', f"Your games: {names}.")
    here = Path.cwd()
    if (here / "game.json").exists():
        return here.resolve()
    games = all_games()
    if not games:
        stop(f"There are no games in {games_home()} yet.", 'Start one: gamekit.py new "My Game" --genre platformer')
    return games[0]


def read_game(folder):
    path = folder / "game.json"
    if not path.exists():
        stop(f"There's no game.json in {folder}.")
    text = path.read_text(encoding="utf-8")
    try:
        data = json.loads(text)
    except json.JSONDecodeError as e:
        lines = text.splitlines()
        line = lines[e.lineno - 1] if 0 < e.lineno <= len(lines) else ""
        stop(f"game.json has a typo on line {e.lineno}, column {e.colno}: {e.msg}.",
             line.strip()[:120], "Usual causes: a missing comma between two things, a comma after the last thing, or a quote that isn't closed.")
    if not isinstance(data, dict):
        stop("game.json should be one { ... } object with the game in it.")
    return data


def write_game(folder, data):
    (folder / "game.json").write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def map_rows(level):
    m = level.get("map") if isinstance(level, dict) else None
    if isinstance(m, str):
        m = m.split("\n")
    if not isinstance(m, list):
        return []
    rows = [str(r).replace(" ", ".") for r in m]
    while rows and not rows[-1].replace(".", ""):
        rows.pop()
    return rows


def level_goal(data, level, rows):
    goal = level.get("goal")
    if goal in GOALS:
        return goal
    has = lambda ch: any(ch in r for r in rows)
    genre = data.get("genre", "platformer")
    if genre == "rampage":
        return "destroy"
    if genre == "shooter":
        return "boss" if has("X") else "exit"
    return "exit" if has("E") else "boss" if has("X") else "collect" if has("C") else "survive"


# ---------------------------------------------------------------------------- checking a game over

def check_game(folder, data):
    """Mistakes in game.json, as (kind, what, fix). kind is error, warn or note."""
    found = []
    add = lambda kind, what, fix="": found.append((kind, what, fix))
    art = folder / "art"
    for k in data:
        if k not in TOP_KEYS:
            close = [t for t in TOP_KEYS if t[:3] == str(k)[:3]]
            add("warn", f'"{k}" isn\'t something the game uses, so it\'s ignored.', f'Did you mean "{close[0]}"?' if close else "")
    genre = data.get("genre", "platformer")
    if genre not in GENRES:
        add("error", f'"genre" is "{genre}": it has to be one of {", ".join(GENRES)}.')
    if not str(data.get("title", "")).strip():
        add("warn", 'The game has no "title".', "Give it a name: it goes on the title screen.")
    custom = (folder / "custom.js").read_text(encoding="utf-8") if (folder / "custom.js").exists() else ""
    if genre == "custom" and not custom:
        add("warn", 'The genre is "custom", but there\'s no custom.js.', "Without it, it plays like a platformer.")

    def sprite(owner, d):
        s = d.get("sprite")
        if s and not (art / s).exists():
            add("error", f'{owner} uses the picture "{s}", but art/{s} isn\'t there.', "Add the file, or take out \"sprite\" to use the emoji.")
        if s and Path(s).suffix.lower() not in ART_TYPES:
            add("error", f'{owner}\'s picture "{s}" isn\'t a picture type browsers show.', "Use .png, .jpg, .gif or .webp.")

    player = data.get("player") or {}
    if not isinstance(player, dict):
        add("error", '"player" should be { ... } with the hero in it.')
        player = {}
    sprite("The hero", player)
    if player.get("attack") not in (None, *ATTACKS):
        add("error", f'The hero\'s "attack" is "{player.get("attack")}": use {", ".join(ATTACKS)}.')
    enemies = data.get("enemies") or []
    if not isinstance(enemies, list):
        add("error", '"enemies" should be a list: [ {...}, {...} ].')
        enemies = []
    if len(enemies) > 9:
        add("warn", f"There are {len(enemies)} enemies, but maps can only use the first 9 (1 to 9).")
    for i, e in enumerate(enemies[:9]):
        if not isinstance(e, dict):
            add("error", f"Enemy {i + 1} should be {{ ... }}.")
            continue
        sprite(f"Enemy {i + 1} ({e.get('name', '?')})", e)
        b = e.get("behavior")
        if b and b not in BEHAVIORS and f'behavior("{b}"' not in custom and f"behavior('{b}'" not in custom:
            add("warn", f'Enemy {i + 1} ({e.get("name", "?")}) has the behavior "{b}", which doesn\'t exist, so it just walks.',
                f"Use {', '.join(BEHAVIORS[:7])} (sine, straight or dive in a shooter), or write it in custom.js.")
    items = data.get("items") or []
    keys = set()
    for i, it in enumerate(items if isinstance(items, list) else []):
        k = str((it or {}).get("key", ""))
        if not re.fullmatch(r"[a-z]", k):
            add("error", f'Item {i + 1} ({(it or {}).get("name", "?")}) needs a "key": one lowercase letter, used in the maps.')
        elif k in keys:
            add("error", f'Two items use the letter "{k}".')
        keys.add(k)
        if (it or {}).get("effect") not in (None, *EFFECTS):
            add("error", f'Item "{k}" has the effect "{it.get("effect")}": use {", ".join(EFFECTS)}.')
        sprite(f'Item "{k}"', it or {})
    bosses = [("The boss", data["boss"])] if isinstance(data.get("boss"), dict) else []
    levels = data.get("levels")
    if not isinstance(levels, list) or not levels:
        add("error", 'The game has no "levels".', "Add at least one level with a map.")
        levels = []
    for i, lv in enumerate(levels):
        if isinstance(lv, dict) and isinstance(lv.get("boss"), dict):
            bosses.append((f"Level {i + 1}'s boss", lv["boss"]))
    for owner, b in bosses:
        sprite(owner, b)
        bad = [a for a in (b.get("attacks") or []) if a not in BOSS_MOVES]
        if bad:
            add("warn", f'{owner} has moves it can\'t do: {", ".join(bad)}.', f"Use {', '.join(BOSS_MOVES)}.")
    look = data.get("look") or {}
    if isinstance(look.get("palette"), str) and look["palette"] not in PALETTES:
        add("warn", f'The palette "{look["palette"]}" doesn\'t exist.', f"Use {', '.join(PALETTES)}, or your own colours.")
    for i, lv in enumerate(levels):
        n = i + 1
        if not isinstance(lv, dict):
            add("error", f"Level {n} should be {{ ... }} with a map in it.")
            continue
        rows = map_rows(lv)
        if not rows:
            add("error", f"Level {n} has no map.", 'Give it a "map": a list of text rows.')
            continue
        goal = level_goal(data, lv, rows)
        if lv.get("goal") not in (None, *GOALS):
            add("error", f'Level {n}\'s goal is "{lv.get("goal")}": use {", ".join(GOALS)}.')
        count = lambda ch: sum(r.count(ch) for r in rows)
        odd = {}
        for y, r in enumerate(rows):
            for ch in r:
                if ch in KNOWN or ch in keys:
                    continue
                if ch.isdigit() and ch != "0":
                    if int(ch) > min(9, len(enemies)):
                        odd.setdefault(f"enemy {ch}", y + 1)
                    continue
                odd.setdefault(ch, y + 1)
        for ch, y in odd.items():
            if ch.startswith("enemy"):
                add("error", f'Level {n} uses {ch}, but "enemies" only has {len(enemies)}.', f"Add that enemy, or change the map (first on row {y}).")
            else:
                add("error", f'Level {n}, row {y}: "{ch}" isn\'t in the map key.', "Use one of the map letters, or add an item with that letter.")
        if count("P") == 0:
            add("error", f"Level {n} has no start (P).", "Put a P where the hero starts.")
        elif count("P") > 1:
            add("warn", f"Level {n} has {count('P')} starts (P): only the first counts.")
        need = {"exit": None if genre == "shooter" else "E", "boss": "X", "destroy": "B", "collect": "C"}.get(goal)
        if need and not count(need):
            add("error", f'Level {n}\'s goal is "{goal}", but its map has no {need}.', f'Add one, or change "goal".')
        if genre in ("platformer", "runner", "rampage"):
            sunk = [(x, y, ch) for y, r in enumerate(rows) for x, ch in enumerate(r)
                    if ch not in ".#=^~BDE!" and 0 < x < len(r) - 1 and r[x - 1] in "#D" and r[x + 1] in "#D"]
            if sunk:
                x, y, ch = sunk[0]
                what = f"enemy {ch}" if ch.isdigit() else {"P": "the start", "X": "the boss"}.get(ch, f'"{ch}"')
                add("warn", f"Level {n}: {what} at column {x + 1}, row {y + 1} is set into the ground, with solid tiles on both sides, so it sits in a hole"
                    + (f" ({len(sunk)} places like that)." if len(sunk) > 1 else "."), "Every letter is one tile: put it on the empty row above the ground.")
        if isinstance(lv.get("boss"), dict) and not count("X"):
            add("warn", f"Level {n} has its own boss, but no X in its map, so the boss never shows up.", "Put an X where the fight should be.")
        if count("D") and not count("K"):
            add("error", f"Level {n} has locked doors (D) but no key (K).", "Add a K before the door.")
        widths = {len(r) for r in rows}
        if len(widths) > 1 and max(widths) - min(widths) > 2:
            add("note", f"Level {n}'s rows aren't all the same length ({min(widths)} to {max(widths)}): short rows are filled with empty space.")
        if goal == "destroy" and not 0 < float(lv.get("target", 70) or 70) <= 100:
            add("error", f'Level {n}\'s "target" is a percent of the city to smash: 1 to 100.')
    if art.exists():
        total = sum(f.stat().st_size for f in art.iterdir() if f.is_file())
        if total > 20 * 1048576:
            add("warn", f"The art folder is {size_text(total)}: the game will be slow to load on phones.", "Use smaller pictures (gamekit.py hero shrinks them).")
    return found


def show_found(found, limit=40):
    order = {"error": 0, "warn": 1, "note": 2}
    for kind, what, fix in sorted(found, key=lambda f: order[f[0]])[:limit]:
        out(kind.upper(), what)
        if fix:
            out("", "FIX " + fix)


def cmd_check(a):
    folder = find_game(a.game)
    data = read_game(folder)
    found = check_game(folder, data)
    show_found(found)
    errors = sum(1 for f in found if f[0] == "error")
    levels = data.get("levels") or []
    out("GAME", f'{data.get("title", "?")} ({data.get("genre", "platformer")}), {len(levels)} level{"s" if len(levels) != 1 else ""}: {folder}')
    if errors:
        out("RESULT", f"{errors} thing{'s' if errors != 1 else ''} to fix before it plays right.")
        return 1
    out("RESULT", "LOOKS GOOD" + (" (with notes above)" if found else ": nothing to fix"))
    return 0


# ---------------------------------------------------------------------------- building index.html

PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="theme-color" content="#000000">
<meta name="generator" content="Game Studio skill">
<title>%%TITLE%%</title>
<style>
html,body{margin:0;height:100%;background:#000;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#wrap{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}
#game{width:100vw;height:56.25vw;max-height:100vh;max-width:177.78vh;display:block;background:#000;outline:none}
#touch{position:fixed;inset:0;pointer-events:none;display:none}
#touch.on{display:block}
#touch .btn{position:absolute;pointer-events:auto;width:70px;height:70px;border-radius:50%;background:rgba(255,255,255,.16);border:2px solid rgba(255,255,255,.4);color:#fff;font:bold 26px system-ui,sans-serif;display:flex;align-items:center;justify-content:center;touch-action:none}
#touch .btn.down{background:rgba(255,255,255,.42)}
#touch .left{left:16px;bottom:22px}#touch .right{left:100px;bottom:22px}
#touch .up{left:76px;bottom:104px}#touch .down{left:76px;bottom:12px}#touch .left2{left:12px;bottom:58px}#touch .right2{left:140px;bottom:58px}
#touch .a{right:16px;bottom:22px;width:82px;height:82px}#touch .b{right:112px;bottom:36px}
</style>
</head>
<body>
<div id="wrap"><canvas id="game" tabindex="0" aria-label="%%TITLE%%"></canvas></div>
<div id="touch"></div>
<script>window.GAME_DATA = %%DATA%%;</script>
<script>window.GAME_ART = %%ART%%;</script>
<script>
%%ENGINE%%
</script>
<script>
%%CUSTOM%%
</script>
</body>
</html>
"""


def html_escape(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def script_safe(text):
    return text.replace("</", "<\\/")


def build(folder, data=None, quiet=False):
    if not ENGINE.exists():
        stop(f"engine.js is missing from {KIT}.", "Install the skill again.")
    data = data or read_game(folder)
    found = check_game(folder, data)
    errors = [f for f in found if f[0] == "error"]
    blocking = [f for f in errors if "no \"levels\"" in f[1] or "genre" in f[1]]
    if blocking:
        show_found(found)
        stop("Fix those first, then build again.")
    art = {}
    art_dir = folder / "art"
    used = set()
    for owner in [data.get("player") or {}, data.get("boss") or {}] + list(data.get("enemies") or []) + list(data.get("items") or []) + [
            (lv or {}).get("boss") or {} for lv in (data.get("levels") or []) if isinstance(lv, dict)]:
        if isinstance(owner, dict) and owner.get("sprite"):
            used.add(owner["sprite"])
    for name in sorted(used):
        f = art_dir / name
        if f.exists() and f.suffix.lower() in ART_TYPES:
            art[name] = f"data:{ART_TYPES[f.suffix.lower()]};base64," + base64.b64encode(f.read_bytes()).decode("ascii")
    engine = ENGINE.read_text(encoding="utf-8").rstrip("\n")
    custom_path = folder / "custom.js"
    custom = custom_path.read_text(encoding="utf-8").rstrip("\n") if custom_path.exists() else "/* no custom code */"
    values = {"TITLE": html_escape(data.get("title") or "My Game"), "DATA": script_safe(json.dumps(data, ensure_ascii=False)),
              "ART": script_safe(json.dumps(art)), "ENGINE": script_safe(engine), "CUSTOM": script_safe(custom)}
    page, starts = "", {}
    for i, piece in enumerate(re.split(r"%%([A-Z]+)%%", PAGE)):
        if i % 2 == 0:
            page += piece
            continue
        if piece in ("ENGINE", "CUSTOM"):
            starts[piece] = page.count("\n") + 1
        page += values[piece]
    engine_line, custom_line = starts["ENGINE"], starts["CUSTOM"]
    index = folder / "index.html"
    index.write_text(page, encoding="utf-8")
    meta = {"engine": [engine_line, engine_line + engine.count("\n")],
            "custom": [custom_line, custom_line + custom.count("\n")] if custom_path.exists() else None,
            "built": time.time()}
    (folder / ".build.json").write_text(json.dumps(meta), encoding="utf-8")
    if not quiet:
        show_found(found)
        levels = data.get("levels") or []
        out("BUILT", f"{index} ({size_text(index.stat().st_size)})")
        out("", f'{data.get("title", "My Game")}: {data.get("genre", "platformer")}, {len(levels)} level{"s" if len(levels) != 1 else ""}'
            + (f", {len(art)} drawing{'s' if len(art) != 1 else ''}" if art else "") + (", custom code" if custom_path.exists() else ""))
        if errors:
            out("NOTE", f"{len(errors)} problem{'s' if len(errors) != 1 else ''} above will show up when you play.")
    return index


def open_page(path, fragment=""):
    url = Path(path).resolve().as_uri() + (f"#{fragment}" if fragment else "")
    if sys.platform == "darwin":
        r = subprocess.run(["osascript", "-e", f'open location "{url}"'], capture_output=True)
        if r.returncode == 0:
            return url
    webbrowser.open(url)
    return url


def cmd_build(a):
    folder = find_game(a.game)
    index = build(folder)
    if a.open:
        open_page(index, f"level={a.level}" if a.level else "")
        out("OPENED", "in your browser")
    return 0


def cmd_play(a):
    folder = find_game(a.game)
    index = build(folder)
    open_page(index, "&".join(x for x in ("watch" if a.watch else "", f"level={a.level}" if a.level else "") if x))
    if a.watch:
        out("OPENED", "in your browser: the playtester is playing it on screen. Press any key to play it yourself.")
    else:
        out("OPENED", "in your browser" + (f", at level {a.level}" if a.level else "") + ". Keys: arrows to move, Space to jump, X to attack, P to pause, M for sound.")
    return 0


# ---------------------------------------------------------------------------- levels

def cmd_levels(a):
    folder = find_game(a.game)
    data = read_game(folder)
    levels = data.get("levels") or []
    if a.map:
        if not 1 <= a.map <= len(levels):
            stop(f"There's no level {a.map}: the game has {len(levels)}.")
        lv = levels[a.map - 1]
        rows = map_rows(lv)
        width = max((len(r) for r in rows), default=0)
        out("LEVEL", f'{a.map}: {lv.get("name", "")} ({level_goal(data, lv, rows)}), {width} wide, {len(rows)} tall')
        tens = "".join(str((x // 10) % 10) if x % 10 == 0 else " " for x in range(1, width + 1))
        ones = "".join(str(x % 10) for x in range(1, width + 1))
        print("     " + tens)
        print("     " + ones)
        for y, r in enumerate(rows):
            print(f"{y + 1:>3}  {r}")
        out("KEY", "  ".join(f"{k} {v}" for k, v in MAP_KEY.items()))
        return 0
    if not levels:
        out("LEVELS", "none yet")
        return 0
    for i, lv in enumerate(levels):
        rows = map_rows(lv)
        cnt = lambda pred: sum(1 for r in rows for ch in r if pred(ch))
        bits = [f"{max((len(r) for r in rows), default=0)}x{len(rows)}", level_goal(data, lv, rows)]
        e = cnt(str.isdigit)
        if e:
            bits.append(f"{e} enem{'ies' if e != 1 else 'y'}")
        if cnt(lambda c: c == "X"):
            bits.append("boss")
        if cnt(lambda c: c == "C"):
            bits.append(f"{cnt(lambda c: c == 'C')} coins")
        if lv.get("time"):
            bits.append(f"{lv['time']} s clock")
        out(f"LEVEL {i + 1}", f'{lv.get("name", "")}: {", ".join(bits)}')
    return 0


# ---------------------------------------------------------------------------- starting a game

def grid(width, height, fill="."):
    return [[fill] * width for _ in range(height)]


def put(g, x, y, text):
    for i, ch in enumerate(text):
        if 0 <= y < len(g) and 0 <= x + i < len(g[0]):
            g[y][x + i] = ch


def box(g, x, y, w, h, ch):
    for yy in range(y, y + h):
        put(g, x, yy, ch * w)


def rows_of(g):
    return ["".join(r) for r in g]


def side_level(width, height, ground, gaps=(), blocks=(), things=()):
    g = grid(width, height)
    box(g, 0, ground, width, height - ground, "#")
    for x0, x1 in gaps:
        box(g, x0, ground, x1 - x0 + 1, height - ground, ".")
    for x, y, w, h, ch in blocks:
        box(g, x, y, w, h, ch)
    for x, y, text in things:
        put(g, x, y, text)
    return rows_of(g)


def starter(genre, title):
    """A small game of each kind that works, to change into whatever you want."""
    base = {"title": title, "tagline": "", "genre": genre, "player": {}, "enemies": [], "items": [], "look": {}, "sound": {},
            "text": {"win": "You win!", "lose": "Game over", "credits": "Made with Claude"}, "levels": []}
    if genre in ("platformer", "custom"):
        base["player"] = {"name": "Frog", "emoji": "🐸", "attack": "stomp", "hp": 3, "lives": 3}
        base["enemies"] = [{"name": "Snail", "emoji": "🐌", "behavior": "walk"},
                           {"name": "Bee", "emoji": "🐝", "behavior": "fly"}]
        base["look"] = {"palette": "day", "background": "hills"}
        base["levels"] = [{"name": "First Steps", "goal": "exit", "intro": "Hop to the flag!", "map": side_level(
            72, 15, 12, gaps=[(16, 17), (43, 44)],
            blocks=[(20, 9, 5, 1, "="), (26, 6, 5, 1, "="), (33, 10, 2, 2, "#"), (56, 10, 2, 2, "#")],
            things=[(1, 11, "P"), (26, 5, "C.C.C"), (21, 8, "C.C.C"), (12, 11, "1"), (38, 11, "1"), (49, 7, "2"), (51, 11, "^^"),
                    (46, 11, "!"), (60, 11, "H"), (68, 11, "E")])}]
    elif genre == "runner":
        base["player"] = {"name": "Runner", "emoji": "🏃", "attack": "stomp", "hp": 3, "lives": 3}
        base["enemies"] = [{"name": "Crab", "emoji": "🦀", "behavior": "walk"}]
        base["look"] = {"palette": "sunset", "background": "hills"}
        base["levels"] = [{"name": "Sunset Sprint", "goal": "exit", "intro": "It runs by itself: you jump.", "map": side_level(
            150, 15, 12, gaps=[(22, 24), (48, 50), (84, 86), (114, 116)],
            blocks=[(34, 11, 1, 1, "#"), (62, 10, 1, 2, "#"), (98, 11, 2, 1, "#"), (126, 10, 1, 2, "#")],
            things=[(1, 11, "P"), (22, 8, "CCC"), (48, 8, "CCC"), (70, 11, "^^"), (56, 11, "1"), (104, 11, "1"), (84, 8, "CCC"), (146, 11, "E")])}]
    elif genre == "rampage":
        base["player"] = {"name": "Rex", "emoji": "🦖", "size": 2.4, "attack": "punch", "hp": 6, "lives": 3}
        base["enemies"] = [{"name": "Tank", "emoji": "🚜", "behavior": "walk", "shoots": True, "hp": 2, "points": 200}]
        base["look"] = {"palette": "city", "background": "city"}
        base["levels"] = [{"name": "Smash City", "goal": "destroy", "target": 70, "intro": "Knock the city down!", "map": side_level(
            80, 16, 13, blocks=[(10, 7, 4, 6, "B"), (20, 5, 5, 8, "B"), (31, 8, 3, 5, "B"), (40, 4, 6, 9, "B"), (52, 7, 4, 6, "B"), (62, 6, 5, 7, "B"), (72, 9, 3, 4, "B")],
            things=[(2, 12, "P"), (17, 12, "1"), (48, 12, "1"), (69, 12, "1")])}]
    elif genre == "topdown":
        base["player"] = {"name": "Wizard", "emoji": "🧙", "attack": "sword", "hp": 4, "lives": 3}
        base["enemies"] = [{"name": "Ghost", "emoji": "👻", "behavior": "chase", "speed": 0.8},
                           {"name": "Skull", "emoji": "💀", "behavior": "turret", "hp": 2}]
        base["look"] = {"palette": "forest", "background": "none"}
        g = grid(36, 17)
        box(g, 0, 0, 36, 1, "#"); box(g, 0, 16, 36, 1, "#"); box(g, 0, 0, 1, 17, "#"); box(g, 35, 0, 1, 17, "#")
        box(g, 11, 1, 1, 4, "#"); box(g, 11, 4, 5, 1, "#"); box(g, 18, 4, 5, 1, "#"); box(g, 22, 1, 1, 4, "#")
        box(g, 0, 8, 6, 1, "#"); box(g, 8, 8, 4, 1, "#"); box(g, 11, 7, 5, 1, "#"); box(g, 18, 7, 5, 1, "#"); box(g, 22, 7, 1, 8, "#")
        box(g, 11, 11, 1, 4, "#"); box(g, 11, 14, 5, 1, "#"); box(g, 18, 14, 5, 1, "#")
        box(g, 27, 8, 9, 1, "#"); box(g, 27, 12, 9, 1, "#"); box(g, 27, 8, 1, 5, "#")
        put(g, 27, 10, "D"); put(g, 31, 10, "E"); put(g, 1, 1, "P"); put(g, 12, 9, "K")
        for x, y, ch in [(16, 2, "C"), (5, 3, "C"), (29, 4, "C"), (21, 6, "C"), (6, 10, "C"), (28, 14, "C"), (28, 2, "1"), (3, 6, "1"), (16, 12, "1"), (3, 12, "2")]:
            put(g, x, y, ch)
        base["levels"] = [{"name": "The Maze", "goal": "exit", "intro": "Find the key, open the door, get out.", "map": rows_of(g)}]
    elif genre == "shooter":
        base["player"] = {"name": "Rocket", "emoji": "🚀", "attack": "shoot", "hp": 4, "lives": 3}
        base["enemies"] = [{"name": "Rock", "emoji": "🪨", "behavior": "straight", "hp": 2},
                           {"name": "UFO", "emoji": "🛸", "behavior": "sine"},
                           {"name": "Alien", "emoji": "👾", "behavior": "turret", "shoots": True, "hp": 2}]
        base["boss"] = {"name": "Mothership", "emoji": "🛸", "hp": 20, "size": 4, "attacks": ["shoot", "charge", "rain"], "says": "Turn back!"}
        base["look"] = {"palette": "space", "background": "space"}
        g = grid(150, 17)
        put(g, 2, 8, "P")
        for x, y, ch in [(30, 4, "1"), (36, 12, "1"), (44, 8, "2"), (52, 3, "2"), (60, 13, "3"), (66, 6, "1"), (74, 10, "2"),
                         (82, 4, "3"), (88, 12, "1"), (96, 7, "2"), (104, 3, "1"), (110, 13, "3"), (118, 8, "2"), (142, 8, "X")]:
            put(g, x, y, ch)
        for x, y, w, h in [(40, 0, 3, 3), (58, 14, 4, 3), (78, 0, 2, 4), (100, 13, 3, 4)]:
            box(g, x, y, w, h, "#")
        put(g, 70, 8, "S"); put(g, 92, 2, "H")
        base["levels"] = [{"name": "Star Run", "goal": "boss", "intro": "Blast through and beat the Mothership.", "map": rows_of(g)}]
    return base


def cmd_new(a):
    home = games_home()
    folder = home / folder_name(a.title)
    if (folder / "game.json").exists():
        stop(f'There\'s already a game called "{folder.name}".', "Pick another name, or keep working on that one with --game.")
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "art").mkdir(exist_ok=True)
    data = starter(a.genre, a.title)
    write_game(folder, data)
    out("NEW", f"{folder}")
    out("", f"A {a.genre} starter with one level. Change game.json into your game, then build it.")
    out("NEXT", f'gamekit.py play --game "{folder.name}"')
    return 0


def cmd_list(a):
    games = all_games()
    if not games:
        out("GAMES", f"none yet in {games_home()}")
        return 0
    for d in games:
        try:
            data = json.loads((d / "game.json").read_text(encoding="utf-8"))
            n = len(data.get("levels") or [])
            bits = f'{data.get("genre", "platformer")}, {n} level{"" if n == 1 else "s"}'
        except (ValueError, OSError):
            bits = "game.json has a typo"
        when = time.strftime("%b %d %H:%M", time.localtime((d / "game.json").stat().st_mtime))
        out("GAME", f"{d.name}: {bits}, changed {when}")
    return 0


def ago(t):
    s = max(0, time.time() - t)
    if s < 90:
        return "just now"
    if s < 5400:
        return f"{round(s / 60)} minutes ago"
    if s < 129600:
        return f"{round(s / 3600)} hours ago"
    return f"{round(s / 86400)} days ago"


def cmd_status(a):
    folder = find_game(a.game)
    data = read_game(folder)
    levels = data.get("levels") or []
    out("GAME", f'{data.get("title", "?")} ({data.get("genre", "platformer")}): {folder}')
    for i, lv in enumerate(levels):
        rows = map_rows(lv) if isinstance(lv, dict) else []
        out(f"LEVEL {i + 1}", f'{(lv or {}).get("name", "")} ({level_goal(data, lv or {}, rows)}), {max((len(r) for r in rows), default=0)} wide')
    art = sorted(p.name for p in (folder / "art").glob("*") if p.suffix.lower() in ART_TYPES) if (folder / "art").exists() else []
    out("ART", ", ".join(art) if art else "none (emoji)")
    if (folder / "custom.js").exists():
        out("CODE", "custom.js")
    index = folder / "index.html"
    newest = max([(folder / "game.json").stat().st_mtime] + [p.stat().st_mtime for p in (folder / "art").glob("*")] if (folder / "art").exists() else [(folder / "game.json").stat().st_mtime])
    if (folder / "custom.js").exists():
        newest = max(newest, (folder / "custom.js").stat().st_mtime)
    if not index.exists():
        out("BUILT", "not yet: gamekit.py build")
    elif index.stat().st_mtime + 1 < newest:
        out("BUILT", f"{ago(index.stat().st_mtime)}, but the game changed since: build again")
    else:
        out("BUILT", f"{ago(index.stat().st_mtime)}, up to date")
    rep = folder / "playtest" / "report.json"
    if rep.exists():
        try:
            r = json.loads(rep.read_text(encoding="utf-8"))
            out("PLAYTEST", f'{ago(rep.stat().st_mtime)}: {r.get("summary", "")}')
            if rep.stat().st_mtime + 1 < newest:
                out("", "the game changed since: playtest again")
        except ValueError:
            out("PLAYTEST", "the last report can't be read: playtest again")
    else:
        out("PLAYTEST", "not run yet: gamekit.py playtest")
    zips = sorted((folder / "share").glob("*.zip")) if (folder / "share").exists() else []
    if zips:
        out("SHARE", f"{zips[-1].name}, made {ago(zips[-1].stat().st_mtime)}")
    return 0


def cmd_doctor(a):
    ok = True
    out("PYTHON", f"{sys.version.split()[0]}" + ("" if sys.version_info >= (3, 9) else "  (needs 3.9 or newer)"))
    ok &= sys.version_info >= (3, 9)
    out("ENGINE", f"{ENGINE}" if ENGINE.exists() else f"missing from {KIT}: install the skill again")
    ok &= ENGINE.exists()
    b = find_browser()
    out("BROWSER", f"{b} (for the playtest)" if b else "none found: the playtest needs Chrome, Edge, Brave or Chromium (or set GAME_BROWSER to one)")
    ok &= bool(b)
    tool = "sips (built into macOS)" if (sys.platform == "darwin" and shutil.which("sips")) else (find_ffmpeg() or "")
    out("PICTURES", f"{tool} (for turning photos into sprites)" if tool else "only .png drawings can be used: install ffmpeg for photos (.jpg, .heic)")
    home = games_home()
    try:
        home.mkdir(parents=True, exist_ok=True)
        probe = home / ".write-test"
        probe.write_text("ok")
        probe.unlink()
        out("GAMES", f"{home}")
    except OSError as e:
        out("GAMES", f"{home} can't be written to ({e}): set GAME_HOME to another folder")
        ok = False
    out("RESULT", "READY" if ok else "see above")
    return 0 if ok else 1


# ---------------------------------------------------------------------------- pictures: reading, writing, cutting a drawing out of the paper

WORK = 440  # the size a photo is cut out at


class Pic:
    """An RGBA picture: w, h and a bytearray of w*h*4."""
    def __init__(self, w, h, px=None):
        self.w, self.h = w, h
        self.px = px if px is not None else bytearray(w * h * 4)


def png_write(path, pic):
    raw = bytearray()
    stride = pic.w * 4
    for y in range(pic.h):
        raw.append(0)
        raw += pic.px[y * stride:(y + 1) * stride]
    chunk = lambda kind, body: struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body) & 0xFFFFFFFF)
    Path(path).write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", pic.w, pic.h, 8, 6, 0, 0, 0))
                           + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b""))


def png_read(path):
    data = Path(path).read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    pos, idat, pal, trns, head = 8, [], None, None, None
    while pos + 8 <= len(data):
        n, kind = struct.unpack(">I4s", data[pos:pos + 8])
        body = data[pos + 8:pos + 8 + n]
        pos += 12 + n
        if kind == b"IHDR":
            head = struct.unpack(">IIBBBBB", body)
        elif kind == b"PLTE":
            pal = body
        elif kind == b"tRNS":
            trns = body
        elif kind == b"IDAT":
            idat.append(body)
        elif kind == b"IEND":
            break
    if not head:
        return None
    w, h, depth, ctype, _, _, inter = head
    if inter or ctype not in (0, 2, 3, 4, 6) or (depth != 8 and not (depth == 16 and ctype != 3)):
        return None
    ch = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[ctype]
    bpp = ch * depth // 8
    stride = w * bpp
    raw = zlib.decompress(b"".join(idat))
    lines, prev, i = [], bytearray(stride), 0
    for _ in range(h):
        f, line = raw[i], bytearray(raw[i + 1:i + 1 + stride])
        i += 1 + stride
        if f == 1:
            for x in range(bpp, stride):
                line[x] = (line[x] + line[x - bpp]) & 255
        elif f == 2:
            for x in range(stride):
                line[x] = (line[x] + prev[x]) & 255
        elif f == 3:
            for x in range(stride):
                line[x] = (line[x] + (((line[x - bpp] if x >= bpp else 0) + prev[x]) >> 1)) & 255
        elif f == 4:
            for x in range(stride):
                a = line[x - bpp] if x >= bpp else 0
                b = prev[x]
                c = prev[x - bpp] if x >= bpp else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[x] = (line[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        lines.append(line)
        prev = line
    pic = Pic(w, h)
    o = pic.px
    k = 0
    step = depth // 8
    for line in lines:
        for x in range(w):
            j = x * bpp
            if ctype == 3:
                idx = line[j]
                r, g, b = pal[idx * 3:idx * 3 + 3] if pal and idx * 3 + 2 < len(pal) else (0, 0, 0)
                a = trns[idx] if trns and idx < len(trns) else 255
            elif ctype == 0:
                r = g = b = line[j]
                a = 255
            elif ctype == 4:
                r = g = b = line[j]
                a = line[j + step]
            elif ctype == 2:
                r, g, b, a = line[j], line[j + step], line[j + 2 * step], 255
            else:
                r, g, b, a = line[j], line[j + step], line[j + 2 * step], line[j + 3 * step]
            o[k], o[k + 1], o[k + 2], o[k + 3] = r, g, b, a
            k += 4
    return pic


def bmp_read(path):
    b = Path(path).read_bytes()
    if b[:2] != b"BM":
        return None
    off = struct.unpack("<I", b[10:14])[0]
    w, h = struct.unpack("<ii", b[18:26])
    bpp = struct.unpack("<H", b[28:30])[0]
    if bpp not in (24, 32):
        return None
    top_down = h < 0
    h = abs(h)
    row = (w * bpp // 8 + 3) & ~3
    pic = Pic(w, h)
    o, k, n = pic.px, 0, bpp // 8
    for y in range(h):
        base = off + (y if top_down else h - 1 - y) * row
        for x in range(w):
            j = base + x * n
            o[k], o[k + 1], o[k + 2] = b[j + 2], b[j + 1], b[j]
            o[k + 3] = b[j + 3] if n == 4 else 255
            k += 4
    if n == 4 and not any(pic.px[3::4]):  # 32-bit with no alpha written: opaque
        pic.px[3::4] = b"\xff" * (w * h)
    return pic


def find_ffmpeg():
    for c in [shutil.which("ffmpeg"), "/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg"]:
        if c and Path(c).exists():
            return c
    return None


def jpeg_orientation(path):
    d = Path(path).read_bytes()[:262144]
    if d[:2] != b"\xff\xd8":
        return 1
    i = 2
    while i + 4 <= len(d) and d[i] == 0xFF:
        marker, n = d[i + 1], struct.unpack(">H", d[i + 2:i + 4])[0]
        if marker == 0xE1 and d[i + 4:i + 10] == b"Exif\x00\x00":
            t = d[i + 10:i + 2 + n]
            e = "<" if t[:2] == b"II" else ">"
            try:
                ifd = struct.unpack(e + "I", t[4:8])[0]
                for k in range(struct.unpack(e + "H", t[ifd:ifd + 2])[0]):
                    j = ifd + 2 + k * 12
                    if struct.unpack(e + "H", t[j:j + 2])[0] == 0x0112:
                        return struct.unpack(e + "H", t[j + 8:j + 10])[0]
            except struct.error:
                return 1
            return 1
        if marker == 0xDA:
            break
        i += 2 + n
    return 1


def turn(pic, orientation):
    if orientation not in (3, 6, 8):
        return pic
    w, h, src = pic.w, pic.h, pic.px
    nw, nh = (h, w) if orientation in (6, 8) else (w, h)
    o = Pic(nw, nh)
    for y in range(h):
        for x in range(w):
            if orientation == 3:
                nx, ny = w - 1 - x, h - 1 - y
            elif orientation == 6:
                nx, ny = h - 1 - y, x
            else:
                nx, ny = y, w - 1 - x
            s, t = (y * w + x) * 4, (ny * nw + nx) * 4
            o.px[t:t + 4] = src[s:s + 4]
    return o


def shrink(pic, most):
    """Make the long side at most `most` pixels, averaging (alpha-weighted) so it stays smooth."""
    scale = most / max(pic.w, pic.h)
    if scale >= 1:
        return pic
    nw, nh = max(1, round(pic.w * scale)), max(1, round(pic.h * scale))
    o = Pic(nw, nh)
    src, w = pic.px, pic.w
    for ny in range(nh):
        y0, y1 = int(ny / scale), max(int(ny / scale) + 1, int((ny + 1) / scale))
        for nx in range(nw):
            x0, x1 = int(nx / scale), max(int(nx / scale) + 1, int((nx + 1) / scale))
            r = g = b = a = n = 0
            for y in range(y0, min(y1, pic.h)):
                j = (y * w + x0) * 4
                for _ in range(x0, min(x1, w)):
                    al = src[j + 3]
                    r += src[j] * al
                    g += src[j + 1] * al
                    b += src[j + 2] * al
                    a += al
                    n += 1
                    j += 4
            k = (ny * nw + nx) * 4
            if a:
                o.px[k], o.px[k + 1], o.px[k + 2] = r // a, g // a, b // a
            o.px[k + 3] = a // max(1, n)
    return o


def read_picture(path, most=WORK):
    """Any photo or drawing as a Pic, at most `most` pixels on the long side, the right way up."""
    path = Path(path)
    ext = path.suffix.lower()
    if ext == ".png":
        try:
            pic = png_read(path) if path.stat().st_size < 6 * 1048576 else None
        except (zlib.error, struct.error, ValueError, IndexError):
            pic = None
        if pic:
            return shrink(pic, most)
    with tempfile.TemporaryDirectory(prefix="gamekit-") as tmp:
        if sys.platform == "darwin" and shutil.which("sips"):
            if ext == ".png":  # keep the see-through parts: shrink it as a PNG first
                small = Path(tmp) / "small.png"
                r = subprocess.run(["sips", "-Z", str(most), str(path), "--out", str(small)], capture_output=True)
                pic = png_read(small) if r.returncode == 0 and small.exists() else None
                if pic:
                    return shrink(pic, most)
            bmp = Path(tmp) / "pic.bmp"
            r = subprocess.run(["sips", "-Z", str(most), "-s", "format", "bmp", str(path), "--out", str(bmp)], capture_output=True)
            if r.returncode == 0 and bmp.exists():
                pic = bmp_read(bmp)
                if pic:
                    return shrink(pic, most)
        ff = find_ffmpeg()
        if ff:
            # ffmpeg turns phone photos upright on its own in some versions and not others: tell it not to, and do it here
            raw = Path(tmp) / "pic.rgba"
            r = subprocess.run([ff, "-hide_banner", "-noautorotate", "-i", str(path), "-frames:v", "1",
                                "-vf", f"scale=w='min(iw,{most})':h='min(ih,{most})':force_original_aspect_ratio=decrease",
                                "-f", "rawvideo", "-pix_fmt", "rgba", "-y", str(raw)], capture_output=True, text=True)
            sizes = re.findall(r"Video: rawvideo.*?(\d{2,5})x(\d{2,5})", r.stderr)
            if r.returncode == 0 and sizes and raw.exists():
                w, h = map(int, sizes[-1])
                data = raw.read_bytes()
                if len(data) >= w * h * 4:
                    pic = Pic(w, h, bytearray(data[:w * h * 4]))
                    if ext in (".jpg", ".jpeg"):
                        pic = turn(pic, jpeg_orientation(path))
                    return shrink(pic, most)
    stop(f"{path.name} couldn't be opened as a picture.",
         "Save it as a PNG or JPG and try again." + ("" if sys.platform == "darwin" or find_ffmpeg() else " (On this computer only PNG works without ffmpeg.)"))


def otsu(values, bins=100):
    hist = [0] * bins
    for v in values:
        hist[min(bins - 1, int(v * bins))] += 1
    total = len(values)
    sum_all = sum(i * c for i, c in enumerate(hist))
    best, best_t, w0, sum0 = -1, 0, 0, 0
    for t in range(bins):
        w0 += hist[t]
        if not w0 or w0 == total:
            continue
        sum0 += t * hist[t]
        m0, m1 = sum0 / w0, (sum_all - sum0) / (total - w0)
        between = w0 * (total - w0) * (m0 - m1) ** 2
        if between > best:
            best, best_t = between, t
    return (best_t + 0.5) / bins


def grow(mask, w, h, r):
    """Square dilation by r pixels (a mask is a bytearray of 0/1)."""
    if r <= 0:
        return bytearray(mask)
    tmp = bytearray(w * h)
    for y in range(h):
        row = y * w
        run = [i for i in range(w) if mask[row + i]]
        for i in run:
            for x in range(max(0, i - r), min(w, i + r + 1)):
                tmp[row + x] = 1
    out_ = bytearray(w * h)
    for x in range(w):
        for y in range(h):
            if tmp[y * w + x]:
                for yy in range(max(0, y - r), min(h, y + r + 1)):
                    out_[yy * w + x] = 1
    return out_


def shrink_mask(mask, w, h, r):
    inv = bytearray(1 - m for m in mask)
    g = grow(inv, w, h, r)
    return bytearray(1 - m for m in g)


def cut_out(pic):
    """Separate a drawing from the paper it's on. Returns (mask, colour-corrected Pic, how)."""
    w, h, px = pic.w, pic.h, pic.px
    n = w * h
    alpha = px[3::4]
    see_through = sum(1 for a in alpha if a < 200)
    if see_through > n * 0.03:  # it's already cut out
        mask = bytearray(1 if a >= 100 else 0 for a in alpha)
        return mask, pic, "it was already cut out"
    R, G, B = px[0::4], px[1::4], px[2::4]
    L = [(299 * R[i] + 587 * G[i] + 114 * B[i]) // 1000 for i in range(n)]
    # the paper's colour, block by block (paper is the brightest thing in each block), so shadows don't count as ink
    bs = max(12, max(w, h) // 12)
    gx, gy = (w + bs - 1) // bs, (h + bs - 1) // bs
    paper = [[None] * gx for _ in range(gy)]
    for by in range(gy):
        for bx in range(gx):
            idx = [y * w + x for y in range(by * bs, min(h, (by + 1) * bs)) for x in range(bx * bs, min(w, (bx + 1) * bs))]
            lum = sorted(L[i] for i in idx)
            cut = lum[int(len(lum) * 0.8)]
            top = [i for i in idx if L[i] >= cut]
            paper[by][bx] = (sum(R[i] for i in top) / len(top), sum(G[i] for i in top) / len(top), sum(B[i] for i in top) / len(top), cut)
    lights = sorted(p[3] for row in paper for p in row)
    bright = lights[len(lights) * 3 // 4]
    good = [p for row in paper for p in row if p[3] >= bright * 0.8]
    avg = tuple(sum(p[k] for p in good) / len(good) for k in range(3))
    for by in range(gy):
        for bx in range(gx):
            if paper[by][bx][3] < bright * 0.72:  # a block that's all ink: use the paper around it
                near = [paper[y][x] for y in range(max(0, by - 1), min(gy, by + 2)) for x in range(max(0, bx - 1), min(gx, bx + 2))
                        if paper[y][x][3] >= bright * 0.72]
                paper[by][bx] = tuple(sum(p[k] for p in near) / len(near) for k in range(3)) + (bright,) if near else avg + (bright,)
    def paper_at(x, y):
        fx = min(max((x + 0.5) / bs - 0.5, 0), gx - 1)
        fy = min(max((y + 0.5) / bs - 0.5, 0), gy - 1)
        x0, y0 = int(fx), int(fy)
        x1, y1 = min(x0 + 1, gx - 1), min(y0 + 1, gy - 1)
        tx, ty = fx - x0, fy - y0
        a, b, c, d = paper[y0][x0], paper[y0][x1], paper[y1][x0], paper[y1][x1]
        return [(a[k] * (1 - tx) + b[k] * tx) * (1 - ty) + (c[k] * (1 - tx) + d[k] * tx) * ty for k in range(3)]
    score = [0.0] * n
    bg = [None] * n
    for y in range(h):
        for x in range(w):
            i = y * w + x
            pr, pg, pb = paper_at(x, y)
            bg[i] = (pr, pg, pb)
            dr, dg, db = R[i] - pr, G[i] - pg, B[i] - pb
            score[i] = min(1.0, math.sqrt(dr * dr + dg * dg + db * db) / 300)
    thr = min(0.3, max(0.09, otsu(score)))
    ink = bytearray(1 if s > thr else 0 for s in score)
    r = max(1, round(min(w, h) / 200))
    wall = grow(ink, w, h, r)
    outside = bytearray(n)
    q = collections.deque()
    for x in range(w):
        for i in (x, (h - 1) * w + x):
            if not wall[i] and not outside[i]:
                outside[i] = 1
                q.append(i)
    for y in range(h):
        for i in (y * w, y * w + w - 1):
            if not wall[i] and not outside[i]:
                outside[i] = 1
                q.append(i)
    while q:
        i = q.popleft()
        x = i % w
        for j in (i - 1 if x else -1, i + 1 if x < w - 1 else -1, i - w, i + w):
            if 0 <= j < n and not outside[j] and not wall[j]:
                outside[j] = 1
                q.append(j)
    mask = shrink_mask(bytearray(1 - o for o in outside), w, h, r)
    # keep the drawing, drop specks and things at the edge of the photo
    label = [0] * n
    parts = []
    for s in range(n):
        if mask[s] and not label[s]:
            k = len(parts) + 1
            label[s] = k
            q = collections.deque([s])
            area, edge = 0, False
            while q:
                i = q.popleft()
                area += 1
                x, y = i % w, i // w
                if x == 0 or y == 0 or x == w - 1 or y == h - 1:
                    edge = True
                for j in (i - 1 if x else -1, i + 1 if x < w - 1 else -1, i - w, i + w):
                    if 0 <= j < n and mask[j] and not label[j]:
                        label[j] = k
                        q.append(j)
            parts.append((area, edge))
    if not parts:
        return None, pic, "nothing was found on the paper"
    biggest = max(a for a, _ in parts)
    inner = [a for a, e in parts if not e]
    keep = set()
    for k, (area, edge) in enumerate(parts, 1):
        if area < max(30, biggest * 0.03):
            continue
        if edge and inner and max(inner) >= area * 0.3:
            continue
        keep.add(k)
    mask = bytearray(1 if label[i] in keep else 0 for i in range(n))
    # even out the light: paper becomes white, ink keeps its colour
    fixed = Pic(w, h)
    o = fixed.px
    for i in range(n):
        pr, pg, pb = bg[i]
        k = i * 4
        for c, (v, p) in enumerate(((R[i], pr), (G[i], pg), (B[i], pb))):
            x_ = v * 255 / max(p, 40)
            x_ = (x_ - 12) * 255 / 235
            o[k + c] = 0 if x_ < 0 else 255 if x_ > 255 else int(x_)
        m = (o[k] + o[k + 1] + o[k + 2]) / 3
        for c in range(3):  # a little more colour, since photos of paper look washed out
            v = m + (o[k + c] - m) * 1.3
            o[k + c] = 0 if v < 0 else 255 if v > 255 else int(v)
        o[k + 3] = 255
    return mask, fixed, "cut out from the paper"


def sprite_from(pic, height=128, outline=True, round_=False):
    """Make a game sprite: cut out, cropped, smoothed, shrunk, with a dark outline so it shows up on any background."""
    w, h = pic.w, pic.h
    if round_:
        side = min(w, h)
        x0, y0 = (w - side) // 2, (h - side) // 2
        sq = Pic(side, side)
        for y in range(side):
            sq.px[y * side * 4:(y + 1) * side * 4] = pic.px[((y0 + y) * w + x0) * 4:((y0 + y) * w + x0 + side) * 4]
        c = (side - 1) / 2
        mask = bytearray(1 if (x - c) ** 2 + (y - c) ** 2 <= c * c else 0 for y in range(side) for x in range(side))
        pic, how, w, h = sq, "cut into a circle", side, side
    else:
        mask, pic, how = cut_out(pic)
        if mask is None:
            return None, how, 0
    xs = [i % w for i in range(w * h) if mask[i]]
    if not xs:
        return None, "nothing was found on the paper", 0
    ys = [i // w for i in range(w * h) if mask[i]]
    kept = len(xs) / (w * h)
    x0, x1, y0, y1 = max(0, min(xs) - 2), min(w - 1, max(xs) + 2), max(0, min(ys) - 2), min(h - 1, max(ys) + 2)
    cw, ch = x1 - x0 + 1, y1 - y0 + 1
    crop = Pic(cw, ch)
    for y in range(ch):
        for x in range(cw):
            i = (y0 + y) * w + x0 + x
            k = (y * cw + x) * 4
            crop.px[k:k + 3] = pic.px[i * 4:i * 4 + 3]
            # soft edge: the share of the 3x3 around it that's drawing
            s = 0
            for yy in (y0 + y - 1, y0 + y, y0 + y + 1):
                for xx in (x0 + x - 1, x0 + x, x0 + x + 1):
                    if 0 <= xx < w and 0 <= yy < h and mask[yy * w + xx]:
                        s += 1
            crop.px[k + 3] = min(255, s * 255 // 9 + (60 if mask[i] else 0)) if s else 0
    pad = 3 if outline else 0
    big = shrink(crop, height - 2 * pad) if max(cw, ch) > height - 2 * pad else crop
    final = Pic(big.w + 2 * pad, big.h + 2 * pad)
    for y in range(big.h):
        final.px[((y + pad) * final.w + pad) * 4:((y + pad) * final.w + pad + big.w) * 4] = big.px[y * big.w * 4:(y + 1) * big.w * 4]
    if outline:
        fw, fh = final.w, final.h
        solid = bytearray(1 if final.px[i * 4 + 3] > 110 else 0 for i in range(fw * fh))
        ring = grow(solid, fw, fh, 2)
        for i in range(fw * fh):
            k = i * 4
            if ring[i] and final.px[k + 3] < 255:
                a = final.px[k + 3] / 255
                for c, ink in enumerate((27, 27, 42)):
                    final.px[k + c] = int(final.px[k + c] * a + ink * (1 - a))
                final.px[k + 3] = 255
    return final, how, kept


def check_image(sprite, sky):
    """The sprite on a checkerboard and on the game's sky, twice the size: for looking at."""
    s = 2
    w, h = sprite.w * s, sprite.h * s
    o = Pic(w * 2 + 12, h + 8)
    for y in range(o.h):
        for x in range(o.w):
            k = (y * o.w + x) * 4
            if x < w + 6:
                v = 200 if ((x // 8) + (y // 8)) % 2 else 245
                o.px[k:k + 4] = bytes((v, v, v, 255))
            else:
                o.px[k:k + 4] = bytes(sky + (255,))
    for half in (0, 1):
        ox = 3 + half * (w + 6)
        for y in range(h):
            for x in range(w):
                j = ((y // s) * sprite.w + x // s) * 4
                a = sprite.px[j + 3] / 255
                if not a:
                    continue
                k = ((y + 4) * o.w + ox + x) * 4
                for c in range(3):
                    o.px[k + c] = int(sprite.px[j + c] * a + o.px[k + c] * (1 - a))
    return o


SKY = {"day": (110, 195, 255), "city": (127, 176, 230), "sunset": (255, 126, 95), "night": (11, 16, 48), "lava": (31, 7, 7), "ice": (185, 230, 255),
       "forest": (147, 211, 162), "space": (5, 2, 15), "candy": (255, 200, 239), "neon": (13, 2, 33), "desert": (249, 213, 138), "sea": (94, 198, 232)}
DEFAULT_PALETTE = {"platformer": "day", "runner": "sunset", "topdown": "forest", "rampage": "city", "shooter": "space", "custom": "day"}


def cmd_hero(a):
    folder = find_game(a.game)
    data = read_game(folder)
    photo = Path(a.photo).expanduser()
    if not photo.exists():
        stop(f"There's no picture at {photo}.")
    role = (a.role or "player").lower().replace(" ", ":")
    m = re.fullmatch(r"(player|hero|boss|enemy|item)(?::?(\w+))?", role)
    if not m:
        stop(f'--as "{a.role}" isn\'t a part of the game.', "Use player, boss (or boss:N for level N's own boss), enemy:1 to enemy:9, or item:x (its letter).")
    kind, which = m.group(1), m.group(2)
    kind = "player" if kind == "hero" else kind
    if kind == "enemy" and not (which and which.isdigit() and 1 <= int(which) <= 9):
        stop("Say which enemy: --as enemy:1 (up to enemy:9).")
    if kind == "item" and not (which and re.fullmatch(r"[a-z]", which)):
        stop("Say which item by its letter: --as item:g")
    name = a.name or {"player": "hero", "boss": "boss", "enemy": f"enemy-{which}", "item": f"item-{which}"}[kind]
    name = slug(name) + ".png"
    pic = read_picture(photo)
    sprite, how, kept = sprite_from(pic, height=a.height, outline=not a.no_outline, round_=a.round)
    if sprite is None:
        stop(f"Nothing could be cut out of {photo.name}: {how}.",
             "Use a photo of the drawing on plain paper, filling most of the picture, in good light. Or add --round to use the photo as a round sticker.")
    if not a.round and kept > 0.9:
        out("NOTE", "Almost the whole photo was kept: the paper didn't come out. Try a photo with plain paper around the drawing, or --round.")
    if not a.round and kept < 0.01:
        out("NOTE", "Only a tiny bit of the photo was kept: check the picture below.")
    art = folder / "art"
    art.mkdir(exist_ok=True)
    dest = art / name
    replaced = dest.exists()
    png_write(dest, sprite)
    look = data.get("look") or {}
    pal = look.get("palette") if isinstance(look.get("palette"), str) else DEFAULT_PALETTE.get(data.get("genre", "platformer"), "day")
    check = Path(tempfile.gettempdir()) / f"gamekit-check-{slug(Path(name).stem)}.png"
    png_write(check, check_image(sprite, SKY.get(pal, (110, 195, 255))))
    faces = a.faces
    if kind == "player":
        p = data.setdefault("player", {})
        p["sprite"] = name
        p["faces"] = faces or "right"
        p.pop("turn", None)
        where = "the hero"
    elif kind == "boss":
        home, label = data, "the boss"
        if which:
            levels = data.get("levels") or []
            if not (which.isdigit() and 1 <= int(which) <= len(levels)):
                stop(f"--as boss:{which}: there's no level {which}.", f"Use boss for the game's boss, or boss:1 to boss:{len(levels)} for one level's own boss.")
            home, label = levels[int(which) - 1], f"level {which}'s boss"
        b = home.get("boss") if isinstance(home.get("boss"), dict) else {"name": "The Boss", "hp": 12, "attacks": ["charge", "jump", "shoot"]}
        b["sprite"] = name
        b["faces"] = faces or "right"
        b.pop("turn", None)
        home["boss"] = b
        where = f'{label} ({b.get("name", "The Boss")})'
    elif kind == "enemy":
        enemies = data.setdefault("enemies", [])
        n = int(which)
        if n > len(enemies) + 1:
            stop(f"There are {len(enemies)} enemies: use --as enemy:{len(enemies) + 1} to add a new one.")
        if n == len(enemies) + 1:
            enemies.append({"name": f"Enemy {n}", "behavior": "walk"})
        enemies[n - 1]["sprite"] = name
        enemies[n - 1]["faces"] = faces or "right"
        enemies[n - 1].pop("turn", None)
        where = f'enemy {n} ({enemies[n - 1].get("name", "")})'
    else:
        items = data.setdefault("items", [])
        it = next((i for i in items if i.get("key") == which), None)
        if not it:
            it = {"key": which, "name": "Bonus", "effect": "points", "points": 100}
            items.append(it)
        it["sprite"] = name
        it.pop("turn", None)
        where = f'item "{which}" ({it.get("name", "")}), shown in maps as {which}'
    write_game(folder, data)
    out("SPRITE", f"{dest} ({sprite.w}x{sprite.h}), {how}" + (f", {round(kept * 100)}% of the photo" if not a.round else "") + (" (replaced the old one)" if replaced else ""))
    out("", f"Now {where} in game.json." + ("" if faces else " It's set to face right: if the drawing faces left, run it again with --faces left."))
    out("CHECK", f"{check}  (the sprite on a checkerboard and on the game's sky: look at it)")
    return 0


# ---------------------------------------------------------------------------- the playtest: a robot plays the game in a hidden browser

def find_browser():
    env = os.environ.get("GAME_BROWSER")
    if env and Path(env).expanduser().exists():
        return str(Path(env).expanduser())
    found = []
    if sys.platform == "darwin":
        for app in ["Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium", "Google Chrome Canary", "Google Chrome for Testing", "Vivaldi"]:
            for base in ["/Applications", str(Path.home() / "Applications")]:
                found.append(f"{base}/{app}.app/Contents/MacOS/{app}")
    elif os.name == "nt":
        for base in [os.environ.get("PROGRAMFILES", r"C:\Program Files"), os.environ.get("PROGRAMFILES(X86)", r"C:\Program Files (x86)"), os.environ.get("LOCALAPPDATA", "")]:
            for sub in [r"Google\Chrome\Application\chrome.exe", r"Microsoft\Edge\Application\msedge.exe", r"BraveSoftware\Brave-Browser\Application\brave.exe", r"Chromium\Application\chrome.exe"]:
                if base:
                    found.append(str(Path(base) / sub))
    else:
        for name in ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"]:
            w = shutil.which(name)
            if w:
                found.append(w)
    return next((f for f in found if Path(f).exists()), None)


def where_in_code(stack, folder):
    """Turn index.html:LINE into engine.js or custom.js line numbers."""
    try:
        meta = json.loads((folder / ".build.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return ""
    for m in re.finditer(r"index\.html:(\d+):(\d+)", stack or ""):
        line = int(m.group(1))
        for name in ("custom", "engine"):
            span = meta.get(name)
            if span and span[0] <= line <= span[1]:
                return f"{name}.js line {line - span[0] + 1}"
    return ""


def run_browser(browser, url, timeout):
    with tempfile.TemporaryDirectory(prefix="gamekit-browser-") as profile:
        cmd = [browser, "--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
               "--mute-audio", "--disable-background-networking", "--disable-sync", "--hide-scrollbars", f"--user-data-dir={profile}",
               "--window-size=960,540", "--virtual-time-budget=7200000", "--dump-dom", url]
        kw = {"start_new_session": True} if os.name != "nt" else {}
        out_path, err_path = Path(profile) / "dom.txt", Path(profile) / "log.txt"
        timed_out = False
        with open(out_path, "wb") as fo, open(err_path, "wb") as fe:
            proc = subprocess.Popen(cmd, stdout=fo, stderr=fe, **kw)
            try:
                proc.wait(timeout=timeout)
            except subprocess.TimeoutExpired:
                timed_out = True
                try:
                    if os.name != "nt":
                        os.killpg(proc.pid, 9)
                    else:
                        proc.kill()
                except OSError:
                    pass
                proc.wait()
        return out_path.read_text("utf-8", "replace"), err_path.read_text("utf-8", "replace"), timed_out


def describe_level(L, data):
    goal = L.get("goal")
    if L.get("result") == "not played":
        return "NOT PLAYED: the map has to be fixed first"
    head = {"beaten": "BEATEN", "game over": "GAME OVER", "stuck": "STUCK", "too long": "NOT FINISHED", "crashed": "CRASHED"}.get(L.get("result"), L.get("result", "?").upper())
    secs = L.get("seconds", 0)
    clock = f"{int(secs // 60)}:{int(secs % 60):02d}"
    bits = [f"{head} {'in' if L.get('beaten') else 'after'} {clock}"]
    if L.get("beaten"):
        bits[0] += f", {L.get('feel', '')}"
    deaths = L.get("deathsAt") or []
    if deaths:
        causes = collections.Counter(d.get("cause", "?") for d in deaths)
        bits.append(f"{len(deaths)} death{'s' if len(deaths) != 1 else ''} ({', '.join(c + (f' x{n}' if n > 1 else '') for c, n in causes.most_common(3))})")
    else:
        bits.append("no deaths")
    if L.get("hurt"):
        bits.append(f"hurt {L['hurt']} time{'s' if L['hurt'] != 1 else ''}")
    if goal == "destroy":
        bits.append(f"smashed {L.get('destroyed', 0)}%")
    if goal == "collect" or (L.get("coins") and L["coins"][1]):
        bits.append(f"coins {L['coins'][0]}/{L['coins'][1]}")
    b = L.get("boss")
    if b and b.get("appeared"):
        bits.append(f"{b['name']}: {'beaten in ' + str(b['seconds']) + ' s' if b.get('seconds') is not None else str(b.get('hits', 0)) + ' of ' + str(b.get('hp')) + ' hits'}")
    return ", ".join(bits)


def cmd_playtest(a):
    folder = find_game(a.game)
    data = read_game(folder)
    browser = find_browser()
    if not browser:
        stop("The playtest needs Chrome, Edge, Brave or Chromium, and none was found.",
             "Install Google Chrome (free), or set GAME_BROWSER to the path of one. The game itself still works in any browser.")
    index = build(folder, data, quiet=True)
    levels = data.get("levels") or []
    if a.level and not 1 <= a.level <= len(levels):
        stop(f"There's no level {a.level}: the game has {len(levels)}.")
    frag = "playtest" + (f"&level={a.level}" if a.level else "")
    url = index.resolve().as_uri() + "#" + frag
    which = f"level {a.level}" if a.level else f"{len(levels)} level{'s' if len(levels) != 1 else ''}"
    out("PLAYTEST", f'{data.get("title", "?")}: the robot is playing {which} in a hidden browser (a minute or two)...')
    sys.stdout.flush()
    start = time.time()
    stdout, stderr, timed_out = run_browser(browser, url, a.timeout)
    took = time.time() - start
    m = re.search(r"PLAYTEST:([A-Za-z0-9+/=]+):END", stdout)
    if not m:
        tail = [l for l in stderr.splitlines() if l.strip() and "CVDisplayLink" not in l and "allocator" not in l][-4:]
        stop("The playtest didn't finish" + (f" in {a.timeout} seconds." if timed_out else ": the browser closed without a report."),
             *(["The browser said: " + t[:200] for t in tail] if tail else []),
             "Open the game with gamekit.py play to see if it starts at all.")
    report = json.loads(base64.b64decode(m.group(1)).decode("utf-8"))
    pt = folder / "playtest"
    pt.mkdir(exist_ok=True)
    for old in list(pt.glob("*.jpg")):
        old.unlink()
    pictures = []
    for i, s in enumerate(report.get("shots") or [], 1):
        f = pt / f"{i:02d}-{slug(s.get('name', 'shot'))}.jpg"
        f.write_bytes(base64.b64decode(s.get("jpg", "")))
        pictures.append({"file": f.name, "label": s.get("label", "")})
    sheet = pt / "sheet.jpg"
    if report.get("sheet"):
        sheet.write_bytes(base64.b64decode(report["sheet"]))
    errors = report.get("errors") or []
    for e in errors:
        e["where"] = where_in_code(e.get("stack", ""), folder)
    problems = report.get("problems") or []
    played = report.get("levels") or []
    n_err = sum(1 for p in problems if p.get("kind") == "error") + len(errors)
    n_warn = sum(1 for p in problems if p.get("kind") == "warn")
    beaten = sum(1 for L in played if L.get("beaten"))
    if not report.get("done"):
        n_err += 1
    clear = report.get("done") and not n_err and beaten == len(played) and played
    summary = (f"ALL CLEAR: {beaten} of {len(played)} level{'s' if len(played) != 1 else ''} beaten" + (f", {n_warn} warning{'s' if n_warn != 1 else ''}" if n_warn else "")
               if clear else f"{beaten} of {len(played)} level{'s' if len(played) != 1 else ''} beaten, {n_err} error{'s' if n_err != 1 else ''}, {n_warn} warning{'s' if n_warn != 1 else ''}")
    saved = {k: v for k, v in report.items() if k not in ("shots", "sheet")}
    saved.update({"pictures": pictures, "summary": summary, "seconds": round(took, 1), "when": time.strftime("%Y-%m-%d %H:%M")})
    (pt / "report.json").write_text(json.dumps(saved, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    sims = report.get("simFrames", 0)
    hours = sims / 216000
    tried = (f"{hours:.0f} hours" if hours >= 1.5 else f"{sims / 3600:.0f} minutes") + " of moves in its head to pick each one"
    out("PLAYED", f"in {round(took)} s, trying {tried}" if sims else f"in {round(took)} s")
    for L in played:
        out(f"LEVEL {L.get('n')}", f'{L.get("name", "")}: {describe_level(L, data)}')
    order = {"error": 0, "warn": 1, "note": 2}
    for p in sorted(problems, key=lambda p: (order.get(p.get("kind"), 3), p.get("level") or 0)):
        out(p.get("kind", "note").upper(), p.get("what", ""))
        if p.get("fix"):
            out("", "FIX " + p["fix"])
    for e in errors[:8]:
        out("CRASH", f'{e.get("msg", "")}' + (f'  ({e["where"]})' if e.get("where") else "") + (f', during {e["when"]}' if e.get("when") else ""))
    if not report.get("done"):
        out("ERROR", "The playtest stopped before the end" + (f" ({a.timeout} s limit): run it again with --timeout 1200, or one level at a time with --level." if timed_out else "."))
    if sheet.exists():
        out("PICTURES", f"{sheet}  ({len(pictures)} screenshots: title, level starts, deaths, bosses, endings)")
    out("REPORT", f"{pt / 'report.json'}")
    out("RESULT", summary + ("" if clear else ": fix them, then playtest again"))
    return 0


# ---------------------------------------------------------------------------- sharing

def cmd_share(a):
    folder = find_game(a.game)
    data = read_game(folder)
    index = build(folder, data, quiet=True)
    share = folder / "share"
    share.mkdir(exist_ok=True)
    name = slug(data.get("title") or "game")
    z = share / f"{name}.zip"
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.write(index, "index.html")
    size = index.stat().st_size
    out("ZIP", f"{z} ({size_text(z.stat().st_size)}): index.html inside, to upload")
    out("FILE", f"{index} ({size_text(size)}): the whole game in one file; it opens in any browser")
    rep = folder / "playtest" / "report.json"
    newest = max(p.stat().st_mtime for p in [folder / "game.json"] + list((folder / "art").glob("*")) + [folder / "custom.js"] if p.exists())
    if not rep.exists():
        out("NOTE", "It hasn't been playtested: run gamekit.py playtest before you send it to people.")
    elif rep.stat().st_mtime + 1 < newest:
        out("NOTE", "The game changed since the last playtest: playtest it again before sharing.")
    if size > 190 * 1048576:
        out("WARN", "It's over 190 MB: itch.io takes up to 200 MB a file. Use smaller pictures.")
    out("ITCH", "itch.io/game/new (free account): kind of game HTML, upload the zip, tick the box to play it in the browser, embed 960 x 540, Mobile friendly; it starts private: set it to Public to share it")
    out("CLOUDFLARE", "cloudflare.com/drop (no account): drop the zip; the link works for 60 minutes unless you claim it with a Cloudflare account")
    out("NETLIFY", "app.netlify.com/drop: drop the zip; the link has a password until you sign in (or sign up free) to claim it")
    return 0


# ---------------------------------------------------------------------------- the command line

COMMANDS = ["new", "list", "check", "build", "play", "levels", "hero", "playtest", "share", "status", "doctor"]


class Parser(argparse.ArgumentParser):
    def error(self, message):
        m = re.search(r"invalid choice: '([^']*)'", message)
        if m:
            out("STOP", f'"{m.group(1)}" isn\'t a command. The commands: {", ".join(COMMANDS)}.')
        else:
            m = re.search(r"the following arguments are required: (.*)", message)
            out("STOP", f"it needs: {m.group(1)}." if m else message[0].upper() + message[1:] + ".")
        out("HELP", f"{self.prog} --help")
        sys.exit(2)


def main(argv=None):
    p = Parser(prog="gamekit.py", description="The Game Studio kit: make, build, playtest and share browser games.")
    p.add_argument("--game", dest="game_top", help=argparse.SUPPRESS)
    sub = p.add_subparsers(dest="cmd", parser_class=Parser, metavar="command")
    sub.required = True

    def cmd(name, fn, help_):
        sp = sub.add_parser(name, help=help_, description=help_)
        sp.add_argument("--game", help="the game's name or folder (default: the one you worked on last)")
        sp.set_defaults(fn=fn)
        return sp

    sp = cmd("new", cmd_new, "start a new game folder with a starter game.json")
    sp.add_argument("title")
    sp.add_argument("--genre", choices=GENRES, default="platformer")
    cmd("list", cmd_list, "the games you've made")
    cmd("check", cmd_check, "look over game.json for mistakes")
    sp = cmd("build", cmd_build, "make index.html, the whole game in one file")
    sp.add_argument("--open", action="store_true", help="open it in the browser too")
    sp.add_argument("--level", type=int, help="start at this level when it opens")
    sp = cmd("play", cmd_play, "build the game and open it in the browser")
    sp.add_argument("--level", type=int, help="start at this level")
    sp.add_argument("--watch", action="store_true", help="watch the playtester play it, in real time")
    sp = cmd("levels", cmd_levels, "list the levels, or print one map with a ruler")
    sp.add_argument("--map", type=int, metavar="N", help="print level N's map with column and row numbers")
    sp = cmd("hero", cmd_hero, "turn a drawing (or photo) into a sprite and put it in the game")
    sp.add_argument("photo")
    sp.add_argument("--as", dest="role", default="player", help="player (default), boss, boss:N (level N's own boss), enemy:N or item:x")
    sp.add_argument("--name", help="the picture's file name (default: hero, boss, enemy-N, item-x)")
    sp.add_argument("--faces", choices=["left", "right"], help="which way the drawing looks (default right)")
    sp.add_argument("--height", type=int, default=128, help="the sprite's size in pixels (default 128)")
    sp.add_argument("--no-outline", action="store_true", help="no dark outline around it")
    sp.add_argument("--round", action="store_true", help="for a photo (a face, a pet): cut a round sticker instead of cutting out a drawing")
    sp = cmd("playtest", cmd_playtest, "a robot plays every level in a hidden browser and reports what goes wrong")
    sp.add_argument("--level", type=int, help="only this level")
    sp.add_argument("--timeout", type=int, default=600, help="give up after this many seconds (default 600)")
    cmd("share", cmd_share, "make the zip to put the game online")
    cmd("status", cmd_status, "what's in the game folder, and how the last playtest went")
    cmd("doctor", cmd_doctor, "check this computer has what the kit needs")
    a = p.parse_args(argv)
    a.game = getattr(a, "game", None) or a.game_top
    if hasattr(a, "height") and not 24 <= a.height <= 512:
        stop("--height is the sprite's size in pixels: 24 to 512 (128 is the usual).")
    if hasattr(a, "level") and a.level is not None and a.level < 1:
        stop("--level counts from 1.")
    return a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
