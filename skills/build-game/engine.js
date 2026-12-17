/* The Game Studio engine: a whole game in one file, with no libraries.
   gamekit.py build puts it in index.html with the game's design (game.json), its art and any custom
   code. Add #playtest to the game's address and the playtester plays it instead of you.
   MIT licence. */
(function () {
"use strict";

const Studio = window.Studio = window.Studio || {};
Studio.hooks = {};
Studio.behaviors = {};
Studio.custom = null;
Studio.on = (name, fn) => { (Studio.hooks[name] = Studio.hooks[name] || []).push(fn); };
Studio.behavior = (name, fn) => { Studio.behaviors[name] = fn; };

const TEST = /^#playtest/.test(location.hash);
const WATCH = /^#watch/.test(location.hash);  // the playtester plays it on screen, in real time
const HASH = new URLSearchParams(location.hash.replace(/^#(playtest|watch)?&?/, ""));
const ERRORS = [];
let WHEN = "loading the game";
function noteError(msg, stack) {
  if (ERRORS.length < 40 && !ERRORS.some(e => e.msg === String(msg))) {
    ERRORS.push({msg: String(msg), stack: String(stack || ""), when: WHEN});
  }
}
window.addEventListener("error", e => noteError(e.message, (e.error && e.error.stack) || `at ${e.filename}:${e.lineno}:${e.colno}`));
window.addEventListener("unhandledrejection", e => {
  const r = e.reason || {};
  noteError("A promise failed: " + (r.message || r), r.stack);
});

// ------------------------------------------------------------------ numbers and small helpers

const TS = 16, W = 480, H = 270, RES = 2, DT = 1 / 60;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sign = v => (v < 0 ? -1 : v > 0 ? 1 : 0);
const lerp = (a, b, t) => a + (b - a) * t;
const overlap = (a, b, m = 0) => a.x + m < b.x + b.w && a.x + a.w - m > b.x && a.y + m < b.y + b.h && a.y + a.h - m > b.y;
const cx = b => b.x + b.w / 2;
const cy = b => b.y + b.h / 2;
function rnd(w) {  // the world's own dice: a copy of the world rolls the same numbers, so the bot can look ahead
  let t = (w.seed = (w.seed + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function hash(x, y) {  // the same number for the same tile, for the look of things
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function hook(name, ...args) {
  const list = Studio.hooks[name];
  if (!list) return;
  for (const fn of list) {
    try { fn(...args); } catch (err) { noteError(`custom code, ${name}: ${err.message}`, err.stack); }
  }
}

// ------------------------------------------------------------------ the design, with every default filled in

const GENRES = ["platformer", "runner", "topdown", "rampage", "shooter", "custom"];
const ATTACKS = ["stomp", "punch", "sword", "shoot", "none"];
const EFFECTS = ["points", "heal", "life", "power", "speed", "key"];
const GOALS = ["exit", "boss", "destroy", "collect", "survive"];
const HERO = {platformer: "🐸", runner: "🏃", topdown: "🧙", rampage: "🦖", shooter: "🚀", custom: "🙂"};
// Most emoji face left (Apple's do, which is what most phones show). These face right; rockets and planes point up and right.
const RIGHT_EMOJI = new Set(["🐌", "🦎", "🐎", "🐪", "🐫", "🏇", "🦌", "🚀", "✈️", "🛩️"]);
const TILTED = {"🚀": 45, "✈️": 45, "🛩️": 30};
function facing(given, sprite, emoji, fallback) {
  if (given === "left" || given === "right") return given;
  if (sprite) return "right";
  if (emoji) return RIGHT_EMOJI.has(emoji) ? "right" : "left";
  return fallback;
}
const SIZE = {platformer: [12, 15], runner: [12, 15], topdown: [12, 12], rampage: [12, 15], shooter: [18, 12], custom: [12, 15]};

const PALETTES = {
  day: {sky: ["#6ec3ff", "#d8f1ff"], far: "#a9d8f2", near: "#82c784", ground: "#8a5a35", top: "#5fbf45", block: "#c98a4b", liquid: "#2f8fe0", spike: "#dfe6ee", accent: "#ffd23f", ink: "#1d1d2c", build: ["#d9c2a0", "#b7c4d6", "#e0a98f", "#c9d6b0"]},
  city: {sky: ["#7fb0e6", "#e6f0fa"], far: "#a3b6cc", near: "#8294ab", ground: "#5c5c66", top: "#8a8a96", block: "#9a8f80", liquid: "#3c8fd6", spike: "#d5dbe3", accent: "#ffcc00", ink: "#1b1b26", build: ["#d6c4a6", "#a9b9cf", "#d99b84", "#bfcfa4", "#c7a2c9"]},
  sunset: {sky: ["#ff7e5f", "#ffd194"], far: "#d17a86", near: "#9d5674", ground: "#5b3a4b", top: "#ef9a6a", block: "#8f5a6d", liquid: "#ff8f40", spike: "#ffe3c4", accent: "#ffe066", ink: "#2a1424", build: ["#f2b38f", "#c88ea2", "#e9c7a1", "#b98ab8"]},
  night: {sky: ["#0b1030", "#2d3b6e"], far: "#1e2a55", near: "#27356a", ground: "#3a3f5c", top: "#7182b8", block: "#4c5680", liquid: "#2a6fd6", spike: "#c8d0f0", accent: "#ffd23f", ink: "#05060f", build: ["#3c4a7a", "#4a3c6e", "#2f5a6e", "#55507a"]},
  lava: {sky: ["#1f0707", "#6e1d0e"], far: "#45130f", near: "#5f1b12", ground: "#3b2420", top: "#ff7a1a", block: "#5c3a30", liquid: "#ff4a00", spike: "#ffcf9e", accent: "#ffb300", ink: "#120404", build: ["#6b3b30", "#7a4a2a", "#5a3040", "#6e5040"]},
  ice: {sky: ["#b9e6ff", "#f4fbff"], far: "#d2ecfa", near: "#a8d4ee", ground: "#6f9fc8", top: "#ffffff", block: "#9fcbe8", liquid: "#3a9cff", spike: "#ffffff", accent: "#ff6fa8", ink: "#16324a", build: ["#cfe8f7", "#b4d0e8", "#e2f1fb", "#a7c7e0"]},
  forest: {sky: ["#93d3a2", "#e8f6d6"], far: "#7fbf8a", near: "#4f9a5c", ground: "#5a3d2b", top: "#59b04a", block: "#7a5a3a", liquid: "#3d9bb5", spike: "#e6e1d0", accent: "#ffd54a", ink: "#14240f", build: ["#a68a64", "#8c9e6a", "#b59a7a", "#7f8f5a"]},
  space: {sky: ["#05020f", "#1b0d40"], far: "#2b1766", near: "#3d2185", ground: "#2c2c54", top: "#8e7cc3", block: "#43437c", liquid: "#00c6ff", spike: "#e0e0ff", accent: "#00e5ff", ink: "#000000", build: ["#3f3f7a", "#5a3f7a", "#3f5a7a", "#4a4a8a"]},
  candy: {sky: ["#ffc8ef", "#fff1fa"], far: "#ffb3d9", near: "#f792bd", ground: "#c0607e", top: "#ffd1a6", block: "#f67280", liquid: "#8fd3ff", spike: "#ffffff", accent: "#7a5cff", ink: "#3a1030", build: ["#ffb6c1", "#b5e8ff", "#ffe6a3", "#cdb4ff"]},
  neon: {sky: ["#0d0221", "#2a1454"], far: "#2e2157", near: "#4a1680", ground: "#1b1b3a", top: "#ff2bd6", block: "#2de2e6", liquid: "#16f4d0", spike: "#f9c80e", accent: "#f9c80e", ink: "#000000", build: ["#2b2d6e", "#3d1e6d", "#1e3d6d", "#47215f"]},
  desert: {sky: ["#f9d58a", "#fff3d1"], far: "#f0c27a", near: "#d9a45c", ground: "#b5793e", top: "#e8b86a", block: "#c99556", liquid: "#2fb4c9", spike: "#fff1d6", accent: "#e8442e", ink: "#3a220c", build: ["#e3c18f", "#d4a373", "#f0d6a8", "#c98f5e"]},
  sea: {sky: ["#5ec6e8", "#d4f4ff"], far: "#7fd3ea", near: "#3aa7c9", ground: "#d9b77a", top: "#f2dc9b", block: "#c8a060", liquid: "#1f7fc9", spike: "#ffffff", accent: "#ff7a59", ink: "#0e2a3a", build: ["#f3e1b6", "#bfe3ef", "#f5c3a8", "#d6e8c4"]},
};
const BACKDROPS = ["hills", "city", "space", "cave", "forest", "sea", "none"];
const BACKDROP = {platformer: "hills", runner: "hills", topdown: "none", rampage: "city", shooter: "space", custom: "hills"};
const PALETTE = {platformer: "day", runner: "sunset", topdown: "forest", rampage: "city", shooter: "space", custom: "day"};
const MOODS = ["happy", "action", "spooky", "chill", "epic", "none"];

const obj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const num = (v, d, lo, hi) => { v = Number(v); return clamp(isFinite(v) ? v : d, lo, hi); };
const str = (v, d) => (v === undefined || v === null || v === "" ? d : String(v));

function bossDef(b, genre) {
  b = obj(b);
  const attacks = (Array.isArray(b.attacks) ? b.attacks : ["charge", "jump", "shoot"]).map(String)
    .filter(a => ["charge", "jump", "shoot", "summon", "rain"].includes(a));
  const emoji = str(b.emoji, b.sprite ? "" : "👹");
  return {name: str(b.name, "The Boss"), sprite: str(b.sprite, ""), emoji,
    faces: facing(b.faces, b.sprite, emoji, "left"), turn: num(b.turn, 0, -360, 360), hp: Math.round(num(b.hp, 12, 1, 200)),
    size: num(b.size, genre === "rampage" ? 4 : 3, 1.5, 8), speed: num(b.speed, 1, 0.3, 3),
    attacks: attacks.length ? attacks : ["charge"], points: num(b.points, 2000, 0, 1e7),
    says: str(b.says, ""), summon: Math.round(num(b.summon, 1, 1, 9)), color: str(b.color, "#8e44ad")};
}

function normalize(R) {
  R = obj(R);
  const g = {};
  g.title = str(R.title, "My Game");
  g.tagline = str(R.tagline, "");
  const genre = String(R.genre || "platformer").toLowerCase();
  g.genre = GENRES.includes(genre) ? genre : "platformer";
  const P = obj(R.player);
  const heroEmoji = str(P.emoji, P.sprite ? "" : HERO[g.genre]);
  g.player = {
    name: str(P.name, "You"), sprite: str(P.sprite, ""), emoji: heroEmoji,
    faces: facing(P.faces, P.sprite, heroEmoji, "right"),
    turn: num(P.turn, g.genre === "shooter" && !P.sprite ? TILTED[heroEmoji] || 0 : 0, -360, 360),
    size: num(P.size, g.genre === "rampage" ? 2.4 : 1, 0.5, 4), speed: num(P.speed, 1, 0.3, 3),
    jump: num(P.jump, 1, 0.3, 3), hp: Math.round(num(P.hp, g.genre === "rampage" ? 6 : 3, 1, 30)),
    lives: Math.round(num(P.lives, 3, 1, 9)), double_jump: !!P.double_jump, color: str(P.color, "#ff5a5f"),
    attack: ATTACKS.includes(P.attack) ? P.attack : ({rampage: "punch", topdown: "sword", shooter: "shoot"}[g.genre] || "stomp"),
  };
  g.enemies = (Array.isArray(R.enemies) ? R.enemies : []).slice(0, 9).map((e, i) => {
    e = obj(e);
    const beh = str(e.behavior, g.genre === "shooter" ? "straight" : g.genre === "topdown" ? "wander" : "walk");
    const emoji = str(e.emoji, e.sprite ? "" : "👾");
    return {name: str(e.name, `Enemy ${i + 1}`), sprite: str(e.sprite, ""), emoji,
      faces: facing(e.faces, e.sprite, emoji, "left"), turn: num(e.turn, 0, -360, 360), behavior: beh, hp: Math.round(num(e.hp, 1, 1, 99)),
      speed: num(e.speed, 1, 0, 4), size: num(e.size, 1, 0.5, 4), damage: Math.round(num(e.damage, 1, 0, 10)),
      points: num(e.points, 100, 0, 1e6), shoots: !!e.shoots || beh === "turret", falls: !!e.falls,
      stompable: e.stompable !== false, color: str(e.color, "#7b4dff")};
  });
  g.items = (Array.isArray(R.items) ? R.items : []).map(it => {
    it = obj(it);
    return {key: str(it.key, "").slice(0, 1), name: str(it.name, "Bonus"), sprite: str(it.sprite, ""),
      emoji: str(it.emoji, it.sprite ? "" : "🎁"), turn: num(it.turn, 0, -360, 360), effect: EFFECTS.includes(it.effect) ? it.effect : "points",
      points: num(it.points, 50, 0, 1e6)};
  }).filter(it => /^[a-z]$/.test(it.key));
  g.boss = R.boss ? bossDef(R.boss, g.genre) : null;
  const look = obj(R.look);
  g.look = {palette: look.palette, background: BACKDROPS.includes(look.background) ? look.background : BACKDROP[g.genre],
    font: look.font === "pixel" ? "pixel" : "round", shake: look.shake !== false};
  const snd = obj(R.sound);
  g.sound = {music: MOODS.includes(snd.music) ? snd.music : (g.genre === "rampage" || g.genre === "shooter" ? "action" : "happy"),
    volume: num(snd.volume, 0.7, 0, 1)};
  const txt = obj(R.text);
  g.text = {start: str(txt.start, ""), win: str(txt.win, "You win!"), lose: str(txt.lose, "Game over"),
    credits: str(txt.credits, "Made with Claude")};
  g.levels = (Array.isArray(R.levels) ? R.levels : []).map((L, i) => {
    L = obj(L);
    let map = L.map;
    if (typeof map === "string") map = map.split("\n");
    map = (Array.isArray(map) ? map : []).map(r => String(r).replace(/ /g, "."));
    while (map.length && !map[map.length - 1].replace(/\./g, "")) map.pop();
    const has = ch => map.some(r => r.includes(ch));
    let goal = GOALS.includes(L.goal) ? L.goal : null;
    if (!goal) {
      if (g.genre === "rampage") goal = "destroy";
      else if (g.genre === "shooter") goal = has("X") ? "boss" : "exit";
      else goal = has("E") ? "exit" : has("X") ? "boss" : has("C") ? "collect" : "survive";
    }
    return {name: str(L.name, `Level ${i + 1}`), map, goal, time: num(L.time, goal === "survive" ? 60 : 0, 0, 3600),
      target: num(L.target, goal === "destroy" ? 70 : 0, 0, 100000), intro: str(L.intro, ""),
      palette: L.palette, background: BACKDROPS.includes(L.background) ? L.background : null,
      music: MOODS.includes(L.music) ? L.music : null, speed: num(L.speed, 1, 0.3, 4),
      boss: L.boss && typeof L.boss === "object" ? bossDef(L.boss, g.genre) : null, dark: !!L.dark};
  });
  g.seed = Math.round(num(R.seed, 7, 1, 1e9));
  return g;
}

let G = normalize(window.GAME_DATA);
Studio.game = G;

function palette(li) {
  const L = G.levels[li] || {};
  const pick = p => (typeof p === "string" && PALETTES[p] ? PALETTES[p] : p && typeof p === "object" ? Object.assign({}, PALETTES[PALETTE[G.genre]], p) : null);
  return pick(L.palette) || pick(G.look.palette) || PALETTES[PALETTE[G.genre]];
}

// ------------------------------------------------------------------ the world: one level, everything in it

const T = {EMPTY: 0, SOLID: 1, PLAT: 2, SPIKE: 3, LIQUID: 4, BUILD: 5, DOOR: 6, EXIT: 7, CHECK: 8};
const TILE_OF = {"#": 1, "=": 2, "^": 3, "~": 4, "B": 5, "D": 6, "E": 7, "!": 8};
const ITEMS = {C: {name: "Coin", emoji: "", effect: "coin", points: 10}, H: {name: "Heart", emoji: "❤️", effect: "heal", points: 0},
  K: {name: "Key", emoji: "🔑", effect: "key", points: 0}, S: {name: "Star", emoji: "⭐", effect: "power", points: 0}};
const KNOWN = new Set([".", "P", "X", ...Object.keys(TILE_OF), ...Object.keys(ITEMS)]);

function itemDef(key) {
  return ITEMS[key] || G.items.find(it => it.key === key) || null;
}
function bossFor(li) {
  const L = G.levels[li];
  return (L && L.boss) || G.boss || bossDef({}, G.genre);
}
function blank() { return {l: false, r: false, u: false, d: false, j: false, a: false}; }

function makeWorld(li, carry) {
  carry = carry || {};
  const L = G.levels[li];
  const rows = L.map.length ? L.map : ["P"];
  const w = Math.max(...rows.map(r => r.length)), h = rows.length;
  const kit = KITS[G.genre];
  const world = {
    li, w, h, tiles: new Uint8Array(w * h), thp: new Uint8Array(w * h), bid: new Int16Array(w * h).fill(-1),
    ents: [], shots: [], buildings: [], player: null, seed: (G.seed * 7919 + li * 104729) | 0, t: 0,
    status: "play", deadT: 0, clearT: 0, score: carry.score || 0, lives: carry.lives || G.player.lives,
    coins: 0, coinsTotal: 0, keys: 0, timeLeft: L.time || 0, input: blank(), prev: blank(), events: [],
    stats: {deaths: 0, hurt: 0, kills: 0, lastDeath: null, blocks: 0, blocksTotal: 0, bossHits: 0, doors: 0, fell: 0, bossFell: 0},
    cam: {x: 0, y: 0}, version: 0, checkpoint: null, bossId: -1, bossDown: false, nid: 1, vars: {},
    side: SIDE(G.genre), scrolling: false,
  };
  let start = null;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x] || ".";
      const i = y * w + x;
      if (TILE_OF[ch] !== undefined) {
        world.tiles[i] = TILE_OF[ch];
        if (ch === "B") { world.thp[i] = 2; world.stats.blocksTotal++; }
      } else if (ch === "P") {
        if (!start) start = {x, y};
      } else if (ch === "X") {
        addBoss(world, li, x, y);
      } else if (ch >= "1" && ch <= "9") {
        const t = ch.charCodeAt(0) - 49;
        if (G.enemies[t]) addEnemy(world, t, x, y);
      } else if (itemDef(ch)) {
        addItem(world, ch, x, y);
      }
    }
  }
  // buildings: each group of B blocks that touch is one building, and it falls down once it's mostly smashed
  for (let i = 0; i < w * h; i++) {
    if (world.tiles[i] !== T.BUILD || world.bid[i] >= 0) continue;
    const id = world.buildings.length, stack = [i];
    const b = {id, n: 0, left: 0, x0: w, x1: 0, y0: h, y1: 0, down: false};
    world.bid[i] = id;
    while (stack.length) {
      const k = stack.pop(), kx = k % w, ky = (k / w) | 0;
      b.n++; b.left++;
      b.x0 = Math.min(b.x0, kx); b.x1 = Math.max(b.x1, kx); b.y0 = Math.min(b.y0, ky); b.y1 = Math.max(b.y1, ky);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = kx + dx, ny = ky + dy, n = ny * w + nx;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && world.tiles[n] === T.BUILD && world.bid[n] < 0) {
          world.bid[n] = id; stack.push(n);
        }
      }
    }
    world.buildings.push(b);
  }
  world.coinsTotal = world.ents.filter(e => e.k === "item" && e.t === "C").length;
  const [bw, bh] = SIZE[G.genre];
  const s = G.player.size;
  const pw = Math.round(bw * s), ph = Math.round(bh * s);
  start = start || {x: 1, y: 1};
  world.start = {x: start.x * TS + TS / 2 - pw / 2, y: (start.y + 1) * TS - ph};
  world.player = {k: "player", x: world.start.x, y: world.start.y, w: pw, h: ph, vx: 0, vy: 0, on: false,
    facing: 1, fy: 0, hp: G.player.hp, maxhp: G.player.hp, inv: 0, power: 0, fast: 0, jbuf: 0, coyote: 0,
    jumps: 0, cool: 0, swing: 0, land: 0, air: 0, hitX: 0, hitY: 0};
  if (kit.init) kit.init(world);
  camera(world, true);
  hook("start", world, api);
  return world;
}

function addEnemy(world, t, x, y) {
  const d = G.enemies[t];
  const s = Math.round(14 * d.size);
  const air = /fly|sine|straight|dive/.test(d.behavior) || G.genre === "topdown" || G.genre === "shooter";
  const e = {k: "enemy", id: world.nid++, t, x: x * TS + TS / 2 - s / 2, y: air ? y * TS + TS / 2 - s / 2 : (y + 1) * TS - s,
    w: s, h: s, vx: 0, vy: 0, hp: d.hp, dir: -1, timer: 0, on: false, active: false, inv: 0, x0: 0, y0: 0, air,
    hitX: 0, hitY: 0, cool: 0};
  e.x0 = e.x; e.y0 = e.y;
  world.ents.push(e);
  return e;
}
function addItem(world, key, x, y) {
  const e = {k: "item", id: world.nid++, t: key, x: x * TS + 3, y: y * TS + 3, w: 10, h: 10, y0: y * TS + 3};
  world.ents.push(e);
  return e;
}
function addBoss(world, li, x, y) {
  const d = bossFor(li);
  const s = Math.round(TS * d.size);
  const e = {k: "boss", id: world.nid++, x: x * TS + TS / 2 - s / 2, y: G.genre === "shooter" || G.genre === "topdown" ? y * TS + TS / 2 - s / 2 : (y + 1) * TS - s,
    w: s, h: s, vx: 0, vy: 0, hp: d.hp, maxhp: d.hp, dir: -1, timer: 0, on: false, active: false, inv: 0,
    state: "wait", st: 0, n: 0, hitX: 0, hitY: 0, x0: 0, y0: 0};
  e.x0 = e.x; e.y0 = e.y;
  world.ents.push(e);
  world.bossId = e.id;
  return e;
}
function event(w, type, x, y, extra) {
  if (!w.sim) w.events.push(Object.assign({type, x, y}, extra || {}));
}

// ------------------------------------------------------------------ moving things through the map

function tileAt(w, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= w.w || ty >= w.h) return T.EMPTY;
  return w.tiles[ty * w.w + tx];
}
function solidAt(w, tx, ty) {
  if (tx < 0 || tx >= w.w) return true;        // the sides of the map are walls
  if (ty < 0 || ty >= w.h) return !w.side;     // side view: open sky above, a fall below
  const c = w.tiles[ty * w.w + tx];
  return c === T.SOLID || c === T.BUILD || c === T.DOOR || (c === T.LIQUID && !w.side);
}
function setTile(w, tx, ty, c) {
  if (tx < 0 || ty < 0 || tx >= w.w || ty >= w.h) return;
  w.tiles[ty * w.w + tx] = c;
  w.version++;
}

// Moves a body by (dx, dy) and stops it at walls. Platforms (=) only hold things up from above.
function move(w, b, dx, dy) {
  b.hitX = 0; b.hitY = 0;
  let on = false;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 6));
  const sx = dx / steps, sy = dy / steps;
  for (let s = 0; s < steps; s++) {
    if (sx) {
      b.x += sx;
      const tx = Math.floor((sx > 0 ? b.x + b.w - 0.001 : b.x) / TS);
      const y0 = Math.floor(b.y / TS), y1 = Math.floor((b.y + b.h - 0.001) / TS);
      for (let ty = y0; ty <= y1; ty++) {
        if (solidAt(w, tx, ty)) {
          b.x = sx > 0 ? tx * TS - b.w : (tx + 1) * TS;
          b.hitX = sign(sx);
          break;
        }
      }
    }
    if (sy) {
      const bottom = b.y + b.h;
      b.y += sy;
      const x0 = Math.floor(b.x / TS), x1 = Math.floor((b.x + b.w - 0.001) / TS);
      if (sy > 0) {
        const ty = Math.floor((b.y + b.h - 0.001) / TS);
        for (let tx = x0; tx <= x1; tx++) {
          const plat = tileAt(w, tx, ty) === T.PLAT && !b.drop && bottom <= ty * TS + 0.5;
          if (solidAt(w, tx, ty) || plat) {
            b.y = ty * TS - b.h; b.hitY = 1; on = true;
            break;
          }
        }
      } else {
        const ty = Math.floor(b.y / TS);
        for (let tx = x0; tx <= x1; tx++) {
          if (solidAt(w, tx, ty)) { b.y = (ty + 1) * TS; b.hitY = -1; break; }
        }
      }
    }
  }
  return on;
}
function groundAhead(w, b, dir) {  // is there floor just past the body's front foot?
  const tx = Math.floor((dir > 0 ? b.x + b.w + 1 : b.x - 1) / TS);
  const ty = Math.floor((b.y + b.h + 2) / TS);
  const c = tileAt(w, tx, ty);
  return solidAt(w, tx, ty) || c === T.PLAT;
}
function touching(w, b, code, inset = 2) {  // the first tile of this kind the body overlaps
  const x0 = Math.floor((b.x + inset) / TS), x1 = Math.floor((b.x + b.w - inset - 0.001) / TS);
  const y0 = Math.floor((b.y + inset) / TS), y1 = Math.floor((b.y + b.h - inset - 0.001) / TS);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (tileAt(w, tx, ty) === code) return {tx, ty};
  return null;
}

// ------------------------------------------------------------------ the five kinds of game

const PHYS = {  // in pixels and frames (60 a second)
  platformer: {run: 1.7, accel: 0.28, grav: 0.36, fall: 6.5, jump: 6.1},
  runner: {run: 2.3, accel: 0.3, grav: 0.4, fall: 7, jump: 6.4},
  rampage: {run: 1.4, accel: 0.22, grav: 0.4, fall: 7.5, jump: 7.0},
  topdown: {run: 1.45},
  shooter: {run: 2.0, scroll: 0.75},
  custom: {run: 1.7, accel: 0.28, grav: 0.36, fall: 6.5, jump: 6.1},
};
const SIDE = g => g === "platformer" || g === "runner" || g === "rampage" || (g === "custom" && !(Studio.custom && Studio.custom.topdown));

function sidePlayer(w, p, k, auto) {
  const I = w.input, Pv = w.prev;
  const fast = p.fast > 0 ? 1.45 : 1;
  const max = k.run * G.player.speed * fast * (auto ? G.levels[w.li].speed : 1);
  const dir = auto ? 1 : (I.r ? 1 : 0) - (I.l ? 1 : 0);
  if (dir) {
    p.vx += dir * k.accel * (p.on ? 1 : 0.8);
    p.facing = dir;
  } else {
    p.vx *= p.on ? 0.72 : 0.94;
    if (Math.abs(p.vx) < 0.06) p.vx = 0;
  }
  p.vx = clamp(p.vx, -max, max);
  if (I.j && !Pv.j) p.jbuf = 7; else if (p.jbuf > 0) p.jbuf--;
  if (p.on) { p.coyote = 7; p.jumps = 0; } else if (p.coyote > 0) { p.coyote--; if (!p.coyote && !p.jumps) p.jumps = 1; }
  const jv = k.jump * Math.sqrt(G.player.jump);
  if (p.jbuf > 0 && (p.coyote > 0 || (G.player.double_jump && p.jumps < 2))) {
    p.vy = -jv; p.jbuf = 0; p.coyote = 0; p.jumps++; p.air = 1;
    event(w, "jump", cx(p), p.y + p.h);
  }
  if (!I.j && p.vy < -jv * 0.45) p.vy = -jv * 0.45;  // let go early for a little hop
  p.vy = Math.min(p.vy + k.grav, k.fall);
  p.drop = I.d && !auto;
  const was = p.on, vy = p.vy;
  p.on = move(w, p, p.vx, p.vy);
  if (p.hitY) p.vy = 0;
  if (p.hitX) p.vx = 0;
  if (p.on && !was) { p.land = vy; if (vy > 3.5) event(w, "land", cx(p), p.y + p.h, {big: vy > 6}); } else p.land = 0;
  if (!p.on) p.air++; else p.air = 0;
}

function hitbox(p, reach) {  // what a punch or a sword swing hits
  if (G.genre === "topdown") {
    const fx = p.fy ? 0 : p.facing, fy = p.fy;
    const s = reach || 18;
    return {x: cx(p) - s / 2 + fx * (p.w / 2 + s / 2), y: cy(p) - s / 2 + fy * (p.h / 2 + s / 2), w: s, h: s};
  }
  const r = reach || Math.max(14, p.w * 0.75);
  return {x: p.facing > 0 ? p.x + p.w - 4 : p.x - r + 4, y: p.y + p.h * 0.12, w: r, h: p.h * 0.76};
}

function attack(w, p) {
  const I = w.input, a = G.player.attack;
  if (p.cool > 0) p.cool--;
  if (p.swing > 0) p.swing--;
  if (a === "none" || a === "stomp" || !I.a || p.cool > 0) return;
  if (a === "shoot") {
    const fx = G.genre === "topdown" ? (p.fy ? 0 : p.facing) : G.genre === "shooter" ? 1 : p.facing;
    const fy = G.genre === "topdown" ? p.fy : 0;
    w.shots.push({x: cx(p) - 3 + fx * p.w / 2, y: cy(p) - 3 + fy * p.h / 2, w: 6, h: 6, vx: fx * 5.5, vy: fy * 5.5, mine: true, life: 70, dmg: 1});
    p.cool = G.genre === "shooter" ? 9 : 16;
    event(w, "shoot", cx(p), cy(p));
    return;
  }
  p.swing = 10; p.cool = a === "punch" ? 16 : 18;
  event(w, a === "punch" ? "punch" : "swing", cx(p), cy(p));
  const box = hitbox(p);
  smashTiles(w, box, 1);
  for (const e of w.ents) {
    if ((e.k === "enemy" || e.k === "boss") && overlap(box, e)) damage(w, e, 1, "hit");
  }
}

function smashTiles(w, box, dmg) {  // buildings (B) crumble, a block at a time
  const x0 = Math.floor(box.x / TS), x1 = Math.floor((box.x + box.w - 0.001) / TS);
  const y0 = Math.floor(box.y / TS), y1 = Math.floor((box.y + box.h - 0.001) / TS);
  let hit = 0;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (tileAt(w, tx, ty) !== T.BUILD) continue;
      const i = ty * w.w + tx;
      w.thp[i] = Math.max(0, w.thp[i] - dmg);
      hit++;
      if (!w.thp[i]) breakBlock(w, tx, ty, true);
      else event(w, "crack", tx * TS + 8, ty * TS + 8);
    }
  }
  return hit;
}
function breakBlock(w, tx, ty, scored) {
  const i = ty * w.w + tx;
  if (w.tiles[i] !== T.BUILD) return;
  setTile(w, tx, ty, T.EMPTY);
  w.thp[i] = 0;
  w.stats.blocks++;
  if (scored) w.score += 10;
  event(w, "break", tx * TS + 8, ty * TS + 8);
  const b = w.buildings[w.bid[i]];
  if (b && !b.down) {
    b.left--;
    let base = false;
    for (let x = b.x0; x <= b.x1; x++) if (w.tiles[b.y1 * w.w + x] === T.BUILD && w.bid[b.y1 * w.w + x] === b.id) { base = true; break; }
    if (!base || b.left <= b.n * 0.5) {  // knock out its bottom row (or half of it) and the rest comes down
      b.down = true;
      for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
        if (w.bid[y * w.w + x] === b.id && w.tiles[y * w.w + x] === T.BUILD) breakBlock(w, x, y, false);
      }
      w.score += 100 + b.n * 15;
      event(w, "collapse", (b.x0 + b.x1 + 1) * TS / 2, (b.y1 + 1) * TS, {n: b.n, points: 100 + b.n * 15});
    }
  }
}

const KITS = {
  platformer: {
    init(w) {},
    player(w, p) { sidePlayer(w, p, PHYS.platformer, false); },
  },
  runner: {
    init(w) {},
    player(w, p) { sidePlayer(w, p, PHYS.runner, true); },
  },
  rampage: {
    init(w) {},
    player(w, p) {
      sidePlayer(w, p, PHYS.rampage, false);
      if (p.land > 5.5) {  // a big landing stomps whatever's underfoot
        smashTiles(w, {x: p.x + 2, y: p.y + p.h, w: p.w - 4, h: 4}, 1);
      }
    },
  },
  topdown: {
    init(w) {},
    player(w, p) {
      const I = w.input;
      let dx = (I.r ? 1 : 0) - (I.l ? 1 : 0), dy = (I.d ? 1 : 0) - (I.u ? 1 : 0);
      if (dx || dy) {
        if (dx) { p.facing = dx; p.fy = 0; } else p.fy = dy;
        if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
      }
      const sp = PHYS.topdown.run * G.player.speed * (p.fast > 0 ? 1.45 : 1);
      p.vx = dx * sp; p.vy = dy * sp;
      move(w, p, p.vx, p.vy);
    },
  },
  shooter: {
    init(w) { w.cam.x = 0; },
    player(w, p) {
      const I = w.input;
      let dx = (I.r ? 1 : 0) - (I.l ? 1 : 0), dy = (I.d ? 1 : 0) - (I.u ? 1 : 0);
      if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
      const sp = PHYS.shooter.run * G.player.speed * (p.fast > 0 ? 1.3 : 1);
      move(w, p, dx * sp + (w.scrolling ? PHYS.shooter.scroll * G.levels[w.li].speed : 0), dy * sp);
      p.facing = 1;
      const minX = w.cam.x + 2, maxX = w.cam.x + W * 0.75 - p.w;
      if (p.x < minX) {
        move(w, p, minX - p.x, 0);
        if (p.x < minX - 0.5) { p.x = minX; die(w, "got squashed against a wall by the scrolling screen"); }
      }
      if (p.x > maxX) move(w, p, maxX - p.x, 0);
      p.y = clamp(p.y, w.cam.y + 2, w.cam.y + Math.min(H, w.h * TS) - p.h - 2);
    },
  },
  custom: {
    init(w) { if (Studio.custom && Studio.custom.init) safely("custom init", () => Studio.custom.init(w, api)); },
    player(w, p) {
      if (Studio.custom && Studio.custom.update) safely("custom update", () => Studio.custom.update(w, api));
      else sidePlayer(w, p, PHYS.custom, false);
    },
  },
};
function safely(what, fn) {
  try { return fn(); } catch (err) { noteError(`${what}: ${err.message}`, err.stack); return undefined; }
}

// ------------------------------------------------------------------ enemies, the boss, shots, pickups

function enemyStep(w, e) {
  const d = G.enemies[e.t], p = w.player, side = SIDE(G.genre);
  if (!e.active) {
    const near = G.genre === "shooter" ? e.x < w.cam.x + W + 24 : Math.abs(cx(e) - cx(p)) < W * 0.62 && Math.abs(cy(e) - cy(p)) < H * 0.9;
    if (!near) return;
    e.active = true;
    if (G.genre === "shooter" && d.behavior === "dive") {
      const a = Math.atan2(cy(p) - cy(e), cx(p) - cx(e));
      e.vx = Math.cos(a) * 1.6 * d.speed; e.vy = Math.sin(a) * 1.6 * d.speed;
    }
  }
  e.timer++;
  if (e.inv > 0) e.inv--;
  const sp = 0.55 * d.speed;
  const custom = Studio.behaviors[d.behavior];
  if (custom) {
    safely(`behavior "${d.behavior}"`, () => custom(e, w, api));
  } else if (G.genre === "shooter") {
    if (d.behavior === "turret") { /* stays put while the screen scrolls past */ }
    else if (d.behavior === "dive") { e.x += e.vx; e.y += e.vy; }
    else if (d.behavior === "sine") { e.x -= sp * 2; e.y = e.y0 + Math.sin(e.timer * 0.06) * 28; }
    else if (d.behavior === "chase") { e.x -= sp * 1.6; e.y += clamp(cy(p) - cy(e), -0.8, 0.8) * d.speed; }
    else { e.x -= sp * 2.4; }
    if (e.x + e.w < w.cam.x - 40 || e.y > w.h * TS + 40 || e.y + e.h < -40) e.dead = true;
  } else if (side) {
    const beh = d.behavior;
    if (beh === "fly") {
      e.dir = e.dir || -1;
      move(w, e, e.dir * sp, 0);
      if (e.hitX || Math.abs(e.x - e.x0) > 56) e.dir = -e.dir;
      e.y = e.y0 + Math.sin(e.timer * 0.05) * 10;
    } else {
      if (beh === "chase" && Math.abs(cx(p) - cx(e)) < 170 && Math.abs(cy(p) - cy(e)) < 90) e.dir = sign(cx(p) - cx(e)) || e.dir;
      if (beh === "hop" && e.on && e.timer % 80 === 0) { e.vy = -5.2; e.dir = sign(cx(p) - cx(e)) || e.dir; }
      const go = beh === "turret" ? 0 : beh === "chase" ? 1.35 : 1;
      if (e.on && !d.falls && beh !== "hop" && !groundAhead(w, e, e.dir)) e.dir = -e.dir;
      e.vx = e.dir * sp * go;
      e.vy = Math.min(e.vy + 0.36, 6.5);
      e.on = move(w, e, e.vx, e.vy);
      if (e.hitY) e.vy = 0;
      if (e.hitX) { if (beh === "chase" && e.on) e.vy = -5; else e.dir = -e.dir; }
      if (e.y > w.h * TS + 64) { e.dead = true; w.stats.fell++; }
    }
  } else {  // top-down
    const beh = d.behavior;
    let dx = 0, dy = 0;
    const near = Math.hypot(cx(p) - cx(e), cy(p) - cy(e)) < 140;
    if (beh === "chase" && near) {
      const a = Math.atan2(cy(p) - cy(e), cx(p) - cx(e));
      dx = Math.cos(a); dy = Math.sin(a);
    } else if (beh === "turret") {
      dx = 0; dy = 0;
    } else if (beh === "walk" || beh === "patrol") {
      dx = e.dir;
    } else {  // wander
      if (e.timer % 70 === 1) { const a = Math.floor(rnd(w) * 4); e.wx = [1, -1, 0, 0][a]; e.wy = [0, 0, 1, -1][a]; }
      dx = e.wx || 0; dy = e.wy || 0;
    }
    move(w, e, dx * sp * 1.1, dy * sp * 1.1);
    if (e.hitX) { e.dir = -e.dir; e.wx = -(e.wx || 0); }
    if (e.hitY) e.wy = -(e.wy || 0);
    if (dx) e.dir = sign(dx);
  }
  if (d.shoots && e.timer % 100 === 50) {
    const dist = Math.hypot(cx(p) - cx(e), cy(p) - cy(e));
    if (dist < 220 && cx(e) > w.cam.x - 8 && cx(e) < w.cam.x + W + 8) fireAt(w, e, p, 2.1, 0);
  }
}

function fireAt(w, from, to, speed, spread) {
  const a = Math.atan2(cy(to) - cy(from), cx(to) - cx(from)) + (spread || 0);
  w.shots.push({x: cx(from) - 3, y: cy(from) - 3, w: 6, h: 6, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, mine: false, life: 240, dmg: 1});
  event(w, "eshoot", cx(from), cy(from));
}

function bossStep(w, b) {
  const d = bossFor(w.li), p = w.player, side = SIDE(G.genre);
  if (!b.active) {
    const near = G.genre === "shooter" ? b.x < w.cam.x + W - 8 : Math.abs(cx(b) - cx(p)) < W * 0.5 && Math.abs(cy(b) - cy(p)) < H;
    if (!near) return;
    b.active = true; b.state = "rest"; b.st = 40;
    event(w, "boss", cx(b), cy(b), {name: d.name, says: d.says});
  }
  b.timer++;
  if (b.inv > 0) b.inv--;
  const sp = d.speed;
  if (b.st > 0) b.st--;
  if (b.st === 0) {  // the next move
    if (b.state === "rest") {
      b.state = d.attacks[b.n % d.attacks.length]; b.n++;
      b.st = {charge: 110, jump: 90, shoot: 100, summon: 40, rain: 110}[b.state] || 90;
      b.dir = sign(cx(p) - cx(b)) || -1;
      if (b.state === "jump" && side) { b.vy = -7.2; b.vx = b.dir * 1.6 * sp; }
      if (b.state === "summon" && G.enemies.length) {
        const kids = w.ents.filter(e => e.k === "enemy" && e.fromBoss && !e.dead).length;
        if (kids < 3) {
          const t = Math.min(d.summon, G.enemies.length) - 1;
          const e = addEnemy(w, t, Math.floor(cx(b) / TS), Math.floor((b.y + b.h - 1) / TS));
          e.fromBoss = true; e.active = true; e.x = cx(b) - e.w / 2; e.y = Math.min(e.y, b.y + b.h - e.h);
          event(w, "summon", cx(b), cy(b));
        }
      }
    } else {
      b.state = "rest"; b.st = 55; b.vx = 0;
    }
  }
  if (G.genre === "shooter") {
    const home = w.cam.x + W - b.w - 20;
    b.x += (home - b.x) * 0.05 + (b.state === "charge" ? -Math.sin((110 - b.st) / 110 * Math.PI) * 4 * sp : 0);
    const mid = Math.min(H, w.h * TS) / 2;
    b.y = mid - b.h / 2 + Math.sin(b.timer * 0.025 * sp) * (mid - b.h / 2 - 10);
    if ((b.state === "shoot" || b.state === "rain") && b.st % 24 === 0) for (const s of [-0.3, 0, 0.3]) fireAt(w, b, p, 2.3, s);
    return;
  }
  if (side) {
    if (b.state === "charge") { b.vx = b.dir * 2.3 * sp; }
    else if (b.state !== "jump") b.vx *= 0.8;
    b.vy = Math.min(b.vy + 0.4, 8);
    const was = b.on, vy = b.vy;
    b.on = move(w, b, b.vx, b.vy);
    if (b.hitY) b.vy = 0;
    if (b.hitX && b.state === "charge") { b.state = "rest"; b.st = 60; event(w, "thud", cx(b), cy(b)); }
    if (b.on && !was && vy > 4) {  // a landing sends shockwaves along the ground
      event(w, "quake", cx(b), b.y + b.h);
      for (const dir of [-1, 1]) w.shots.push({x: cx(b) - 4, y: b.y + b.h - 8, w: 8, h: 8, vx: dir * 2.4, vy: 0, mine: false, life: 90, dmg: 1, wave: true});
      if (b.state === "jump") { b.state = "rest"; b.st = 50; b.vx = 0; }
    }
    if (b.y > w.h * TS + 80) { b.x = b.x0; b.y = b.y0; b.vy = 0; w.stats.bossFell++; }
  } else {
    if (b.state === "charge") {
      const a = Math.atan2(cy(p) - cy(b), cx(p) - cx(b));
      move(w, b, Math.cos(a) * 1.5 * sp, Math.sin(a) * 1.5 * sp);
    }
  }
  if (b.state === "shoot" && b.st % 22 === 0) for (const s of [-0.28, 0, 0.28]) fireAt(w, b, p, 2.2, s);
  if (b.state === "rain" && b.st % 12 === 0) {
    w.shots.push({x: w.cam.x + rnd(w) * W, y: w.cam.y - 8, w: 7, h: 7, vx: 0, vy: 2.4, mine: false, life: 200, dmg: 1});
  }
}

function damage(w, e, n, how) {
  if (e.dead || e.inv > 0) return false;
  e.hp -= n;
  e.inv = e.k === "boss" ? 32 : 8;
  event(w, e.k === "boss" ? "bosshit" : "hit", cx(e), cy(e));
  if (e.k === "boss") w.stats.bossHits++;
  hook("hit", w, e, how, api);
  if (e.hp <= 0) {
    e.dead = true;
    if (e.k === "boss") {
      const d = bossFor(w.li);
      w.score += d.points; w.bossDown = true;
      event(w, "bossdown", cx(e), cy(e), {points: d.points});
      for (const s of w.ents) if (s.fromBoss) s.dead = true;
      if (G.levels[w.li].goal === "boss") w.clearT = 100;
    } else {
      const d = G.enemies[e.t];
      w.score += d.points; w.stats.kills++;
      event(w, "pop", cx(e), cy(e), {points: d.points});
    }
    hook("defeat", w, e, api);
  }
  return true;
}

function hurt(w, cause, n = 1) {
  const p = w.player;
  if (p.inv > 0 || p.power > 0 || w.status !== "play") return false;
  p.hp -= n; p.inv = 90; w.stats.hurt++;
  event(w, "hurt", cx(p), cy(p));
  if (SIDE(G.genre)) { p.vy = -3.6; p.vx = -p.facing * 2.2; }
  if (p.hp <= 0) die(w, cause);
  return true;
}
function die(w, cause) {
  if (w.status !== "play") return;
  const p = w.player;
  p.hp = 0;
  w.status = "dead"; w.deadT = 0; w.lives--; w.stats.deaths++;
  w.stats.lastDeath = {cause, x: Math.round(cx(p) / TS), y: Math.round(cy(p) / TS), t: Math.round(w.t / 60)};
  event(w, "die", cx(p), cy(p), {cause});
}
function respawn(w) {
  const p = w.player, at = w.checkpoint || w.start;
  p.x = at.x; p.y = at.y; p.vx = p.vy = 0; p.hp = p.maxhp; p.inv = 120; p.power = 0; p.on = false;
  if (G.genre === "shooter") { p.x = w.cam.x + 30; p.y = clamp(at.y, 10, Math.min(H, w.h * TS) - p.h - 10); }
  if (G.levels[w.li].time) w.timeLeft = G.levels[w.li].time;
  w.status = "play";
  for (const s of w.shots) if (!s.mine) s.dead = true;
}

function pickup(w, it) {
  const d = itemDef(it.t), p = w.player;
  if (!d) return;
  it.dead = true;
  const fx = d.effect;
  if (fx === "coin") { w.coins++; w.score += d.points; }
  else if (fx === "points") w.score += d.points;
  else if (fx === "heal") p.hp = Math.min(p.maxhp, p.hp + 1);
  else if (fx === "life") w.lives++;
  else if (fx === "power") p.power = 480;
  else if (fx === "speed") p.fast = 480;
  else if (fx === "key") w.keys++;
  if (fx !== "coin" && fx !== "points") w.score += d.points || 0;
  event(w, fx === "coin" ? "coin" : "item", cx(it), cy(it), {name: d.name, points: d.points});
  hook("pickup", w, it, api);
}

// ------------------------------------------------------------------ one step of the game (1/60 s)

function stepWorld(w) {
  w.events.length = 0;
  const p = w.player, L = G.levels[w.li];
  w.t++;
  if (w.status === "dead") {
    w.deadT++;
    if (w.deadT >= 70) { if (w.lives > 0) respawn(w); else w.status = "over"; }
    w.prev = Object.assign({}, w.input);
    return;
  }
  if (w.status !== "play") return;
  if (G.genre === "shooter") {
    const end = w.w * TS - W;
    const boss = w.ents.find(e => e.k === "boss" && !e.dead);
    w.scrolling = w.cam.x < end && !(boss && boss.active);
    if (w.scrolling) w.cam.x = Math.min(end, w.cam.x + PHYS.shooter.scroll * L.speed);
  }
  if (p.inv > 0) p.inv--;
  if (p.power > 0) p.power--;
  if (p.fast > 0) p.fast--;
  KITS[G.genre].player(w, p);
  if ((p.hitX || p.hitY) && w.keys > 0) {  // bump into a locked door with a key, and it opens
    const d = touching(w, {x: p.x - 2, y: p.y - 2, w: p.w + 4, h: p.h + 4}, T.DOOR, 0);
    if (d) {
      w.keys--; w.stats.doors++;
      for (let y = d.ty; y < w.h && tileAt(w, d.tx, y) === T.DOOR; y++) setTile(w, d.tx, y, T.EMPTY);
      for (let y = d.ty - 1; y >= 0 && tileAt(w, d.tx, y) === T.DOOR; y--) setTile(w, d.tx, y, T.EMPTY);
      event(w, "door", d.tx * TS + 8, d.ty * TS + 8);
    }
  }
  if (G.genre !== "custom" || !(Studio.custom && Studio.custom.update)) attack(w, p);
  // the floor, the spikes, the lava
  if (SIDE(G.genre) && p.y > w.h * TS + 24) { die(w, "fell off the map"); }
  else if (touching(w, p, T.LIQUID, 3)) { die(w, G.genre === "topdown" ? "walked into the water" : "fell in the " + (palette(w.li).liquid === PALETTES.lava.liquid ? "lava" : "water")); }
  else if (touching(w, p, T.SPIKE, 3)) { if (hurt(w, "spikes") && SIDE(G.genre)) p.vy = -5; }
  const cp = touching(w, p, T.CHECK, 2);
  if (cp) {
    const at = {x: cp.tx * TS + TS / 2 - p.w / 2, y: (cp.ty + 1) * TS - p.h};
    if (!w.checkpoint || w.checkpoint.x !== at.x) { w.checkpoint = at; event(w, "checkpoint", at.x, at.y); }
  }
  // everything else
  for (const e of w.ents) {
    if (e.dead) continue;
    if (e.k === "enemy") enemyStep(w, e);
    else if (e.k === "boss") bossStep(w, e);
  }
  for (const s of w.shots) {
    s.x += s.vx; s.y += s.vy; s.life--;
    if (s.life <= 0) { s.dead = true; continue; }
    if (s.wave) { if (!solidAt(w, Math.floor(cx(s) / TS), Math.floor((s.y + s.h + 2) / TS))) s.dead = true; }
    if (solidAt(w, Math.floor(cx(s) / TS), Math.floor(cy(s) / TS))) {
      if (s.mine) smashTiles(w, s, 1);
      s.dead = true; event(w, "spark", cx(s), cy(s)); continue;
    }
    if (s.mine) {
      for (const e of w.ents) {
        if ((e.k === "enemy" || e.k === "boss") && !e.dead && e.active !== false && overlap(s, e)) { damage(w, e, s.dmg, "shot"); s.dead = true; break; }
      }
    } else if (w.status === "play" && overlap(s, p, 1)) {
      s.dead = true; hurt(w, "a shot");
    }
  }
  // touching things
  for (const e of w.ents) {
    if (e.dead || w.status !== "play") continue;
    if (e.k === "item") {
      if (overlap(p, e, -1)) pickup(w, e);
      continue;
    }
    if (e.active === false || !overlap(p, e, 2)) continue;
    const name = e.k === "boss" ? bossFor(w.li).name : G.enemies[e.t].name;
    if (p.power > 0) { damage(w, e, e.k === "boss" ? 1 : 99, "star"); continue; }
    const stompable = e.k === "boss" || G.enemies[e.t].stompable;
    const fromAbove = SIDE(G.genre) && p.vy > 0.5 && p.y + p.h - p.vy <= e.y + Math.max(6, e.h * 0.35);
    if (fromAbove && stompable && G.player.attack !== "none") {
      damage(w, e, 1, "stomp");
      p.vy = -PHYS[G.genre === "rampage" ? "rampage" : "platformer"].jump * (w.input.j ? 0.95 : 0.62);
      p.jumps = 1;
      event(w, "stomp", cx(e), e.y);
    } else if (G.genre === "rampage" && e.k === "enemy" && G.enemies[e.t].size < G.player.size * 0.6 && p.swing > 0) {
      damage(w, e, 1, "smash");
    } else if (e.k === "boss" || G.enemies[e.t].damage > 0) {
      hurt(w, e.k === "boss" ? name : `the ${name}`, e.k === "boss" ? 1 : G.enemies[e.t].damage);
    }
  }
  w.ents = w.ents.filter(e => !e.dead);
  w.shots = w.shots.filter(s => !s.dead && s.x > w.cam.x - 80 && s.x < w.cam.x + W + 80 && s.y > w.cam.y - 80 && s.y < w.cam.y + H + 80);
  hook("update", w, api);
  // the clock, and the goal
  if (L.time && w.status === "play") {
    w.timeLeft = Math.max(0, w.timeLeft - DT);
    if (w.timeLeft <= 0) { if (L.goal === "survive") clear(w); else die(w, "the clock ran out"); }
  }
  if (w.status === "play") {
    const boss = w.ents.some(e => e.k === "boss");
    if (L.goal === "exit") {
      if (G.genre === "shooter") { if (w.cam.x >= w.w * TS - W - 0.5 && !boss) clear(w); }
      else if (touching(w, p, T.EXIT, 3) && !boss) clear(w);
    } else if (L.goal === "destroy") {
      if (goalShare(w) >= L.target) clear(w);
    } else if (L.goal === "collect") {
      if (w.coins >= (L.target || w.coinsTotal) && w.coinsTotal) clear(w);
    }
    if (w.clearT > 0 && --w.clearT === 0) clear(w);
  }
  camera(w, false);
  w.prev = Object.assign({}, w.input);
}
function clear(w) {
  if (w.status !== "play") return;
  w.status = "clear";
  const L = G.levels[w.li];
  const bonus = L.time ? Math.round(w.timeLeft) * 10 : 0;
  w.score += bonus + 250;
  w.bonus = bonus + 250;
  event(w, "clear", cx(w.player), cy(w.player));
}
function goalShare(w) {  // destroy: how much of the city is down, in percent
  return w.stats.blocksTotal ? Math.floor(100 * w.stats.blocks / w.stats.blocksTotal) : 100;
}
function camera(w, snap) {
  const p = w.player, mw = w.w * TS, mh = w.h * TS;
  if (G.genre === "shooter") {
    w.cam.y = mh > H ? clamp(cy(p) - H / 2, 0, mh - H) : mh - H;
    return;
  }
  const lead = G.genre === "runner" ? 90 : SIDE(G.genre) ? p.facing * 26 : 0;
  const tx = mw > W ? clamp(cx(p) - W / 2 + lead, 0, mw - W) : (mw - W) / 2;
  let ty = cy(p) - H * (w.side ? 0.56 : 0.5);
  ty = mh > H ? clamp(ty, 0, mh - H) : w.side ? mh - H : (mh - H) / 2;
  if (snap) { w.cam.x = tx; w.cam.y = ty; return; }
  w.cam.x += (tx - w.cam.x) * (G.genre === "runner" ? 0.2 : 0.12);
  w.cam.y += (ty - w.cam.y) * 0.1;
}

// What custom code can use: Studio.on("update", (world, api) => ...) and Studio.behavior("name", (enemy, world, api) => ...)
const api = {TS, W, H, T, tileAt, solidAt, setTile, move, overlap, hurt, die, damage, clear, fireAt, rnd, event,
  addEnemy, addItem, smashTiles, game: () => G, center: b => ({x: cx(b), y: cy(b)})};
Studio.api = api;

// ------------------------------------------------------------------ drawing

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = W * RES; canvas.height = H * RES;
const FONT = () => (G.look.font === "pixel" ? '"Courier New", Courier, monospace' : '"Trebuchet MS", "Arial Rounded MT Bold", "Segoe UI", system-ui, sans-serif');
const IMAGES = {};
const EMOJI = {};

function loadArt() {
  const jobs = [];
  for (const [name, src] of Object.entries(window.GAME_ART || {})) {
    const img = new Image();
    jobs.push(new Promise(ok => {
      img.onload = () => ok(); img.onerror = () => { noteError(`The picture ${name} couldn't be opened.`); ok(); };
    }));
    img.src = src;
    IMAGES[name] = img;
  }
  return Promise.all(jobs);
}
function emojiCanvas(ch) {  // emoji drawn once, big, then scaled: much faster than text every frame
  if (EMOJI[ch]) return EMOJI[ch];
  const c = document.createElement("canvas");
  c.width = c.height = 72;
  const g = c.getContext("2d");
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = '58px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.fillText(ch, 36, 40);
  EMOJI[ch] = c;
  return c;
}
// A character, drawn into its box: their picture, else their emoji, else a little blob with eyes.
function drawThing(def, b, o) {
  o = o || {};
  const img = def.sprite && IMAGES[def.sprite] && IMAGES[def.sprite].complete && IMAGES[def.sprite].naturalWidth ? IMAGES[def.sprite] : null;
  const look = o.facing || 1;
  const flip = (def.faces === "left" ? -1 : 1) * look < 0;
  const bw = b.w * (o.scale || 1), bh = b.h * (o.scale || 1);
  const sx = o.sx || 1, sy = o.sy || 1;
  ctx.save();
  ctx.translate(cx(b), b.y + b.h + (o.dy || 0));
  if (o.rot) ctx.rotate(o.rot);
  ctx.scale(flip ? -sx : sx, sy);
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  if (def.turn) ctx.rotate(def.turn * Math.PI / 180);
  if (img) {  // a drawing: as tall as the body, and it can be wider than it
    const k = Math.min(bh * 1.3 / img.naturalHeight, bw * 2.4 / img.naturalWidth);
    const iw = img.naturalWidth * k, ih = img.naturalHeight * k;
    ctx.drawImage(img, -iw / 2, -ih, iw, ih);
  } else if (def.emoji) {
    const s = Math.max(bw, bh) * 1.3;
    ctx.drawImage(emojiCanvas(def.emoji), -s / 2, -s * 0.97, s, s);
  } else {
    ctx.fillStyle = def.color || "#e74c3c";
    roundRect(-bw / 2, -bh, bw, bh, Math.min(bw, bh) * 0.35); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(bw * 0.12, -bh * 0.62, bw * 0.13, 0, 7); ctx.arc(bw * 0.34, -bh * 0.62, bw * 0.13, 0, 7); ctx.fill();
    ctx.fillStyle = "#111";
    ctx.beginPath(); ctx.arc(bw * 0.15, -bh * 0.6, bw * 0.06, 0, 7); ctx.arc(bw * 0.37, -bh * 0.6, bw * 0.06, 0, 7); ctx.fill();
  }
  if (o.flash) {
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillRect(-bw, -bh * 1.4, bw * 2, bh * 1.5);
  }
  ctx.restore();
}
function coin(x, y, r, t) {
  const s = Math.abs(Math.cos(t * 0.06)) * 0.8 + 0.2;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, 1);
  ctx.fillStyle = "#c98a00"; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.arc(0, 0, r * 0.76, 0, 7); ctx.fill();
  ctx.fillStyle = "#fff3a6"; ctx.fillRect(-r * 0.22, -r * 0.5, r * 0.28, r);
  ctx.restore();
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(s, x, y, size, color, align, o) {
  o = o || {};
  ctx.font = `${o.weight || "bold"} ${size}px ${FONT()}`;
  ctx.textAlign = align || "left"; ctx.textBaseline = o.base || "alphabetic";
  if (o.max) { let k = size; while (k > 7 && ctx.measureText(s).width > o.max) { k -= 1; ctx.font = `${o.weight || "bold"} ${k}px ${FONT()}`; } }
  if (o.outline !== false) {
    ctx.lineJoin = "round"; ctx.lineWidth = Math.max(2, size / 5); ctx.strokeStyle = o.outline || "rgba(0,0,0,0.75)";
    ctx.strokeText(s, x, y);
  }
  ctx.fillStyle = color; ctx.fillText(s, x, y);
  return ctx.measureText(s).width;
}
function wrapText(s, max, size) {
  ctx.font = `bold ${size}px ${FONT()}`;
  const out = []; let line = "";
  for (const word of String(s).split(/\s+/)) {
    const t = line ? line + " " + word : word;
    if (ctx.measureText(t).width > max && line) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

const VIEW = {parts: [], shake: 0, flash: 0, pops: [], banner: null};

function backdrop(w, pal, kind) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, pal.sky[0]); g.addColorStop(1, pal.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const cam = w.cam;
  if (kind === "none") {  // a floor, seen from above
    ctx.fillStyle = pal.near; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = pal.far;
    const ox = Math.floor(cam.x / 32), oy = Math.floor(cam.y / 32);
    for (let y = oy; y < oy + 10; y++) for (let x = ox; x < ox + 17; x++) {
      if ((x + y) % 2 === 0) ctx.fillRect(x * 32 - cam.x, y * 32 - cam.y, 32, 32);
    }
    return;
  }
  if (kind === "space") {
    for (let i = 0; i < 90; i++) {
      const depth = i % 3 === 0 ? 0.35 : 0.12;
      const x = ((hash(i, 1) * 1600 - cam.x * depth) % W + W) % W, y = hash(i, 2) * H;
      ctx.fillStyle = i % 7 ? "rgba(255,255,255,0.75)" : pal.accent;
      ctx.fillRect(x, y, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
    }
    ctx.fillStyle = pal.far;
    ctx.beginPath(); ctx.arc(W * 0.78 - cam.x * 0.05, H * 0.28, 34, 0, 7); ctx.fill();
    return;
  }
  const layer = (depth, color, base, amp, kindL) => {
    ctx.fillStyle = color;
    const off = cam.x * depth;
    if (kindL === "city") {
      const bw = 34;
      const first = Math.floor(off / bw) - 1;
      for (let i = first; i < first + W / bw + 3; i++) {
        const hgt = base + hash(i, depth * 100) * amp;
        const x = i * bw - off;
        ctx.fillRect(x, H - hgt - cam.y * depth * 0.3, bw - 3, hgt + 400);
        ctx.fillStyle = "rgba(255,240,180,0.35)";
        for (let wy = 0; wy < hgt - 10; wy += 9) for (let wx = 4; wx < bw - 8; wx += 8) {
          if (hash(i * 31 + wx, wy) > 0.55) ctx.fillRect(x + wx, H - hgt + 6 + wy - cam.y * depth * 0.3, 3, 4);
        }
        ctx.fillStyle = color;
      }
      return;
    }
    if (kindL === "forest") {
      for (let i = Math.floor(off / 22) - 1; i < Math.floor(off / 22) + W / 22 + 3; i++) {
        const x = i * 22 - off, hgt = base + hash(i, depth * 50) * amp, yb = H - cam.y * depth * 0.3;
        ctx.beginPath(); ctx.moveTo(x - 14, yb - 6); ctx.lineTo(x, yb - hgt); ctx.lineTo(x + 14, yb - 6); ctx.fill();
        ctx.fillRect(x - 14, yb - 8, 28, 400);
      }
      return;
    }
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) {
      const u = (x + off) * 0.012;
      ctx.lineTo(x, H - base - amp * (0.5 + 0.3 * Math.sin(u) + 0.2 * Math.sin(u * 2.3 + 1)) - cam.y * depth * 0.3);
    }
    ctx.lineTo(W, H); ctx.fill();
  };
  if (kind === "city") { layer(0.18, pal.far, 60, 90, "city"); layer(0.36, pal.near, 30, 70, "city"); }
  else if (kind === "forest") { layer(0.2, pal.far, 70, 60, "forest"); layer(0.4, pal.near, 40, 50, "forest"); }
  else if (kind === "cave") { layer(0.2, pal.far, 120, 60); layer(0.4, pal.near, 60, 50); }
  else if (kind === "sea") {
    ctx.fillStyle = pal.far; ctx.fillRect(0, H * 0.62 - cam.y * 0.1, W, H);
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    for (let i = 0; i < 12; i++) ctx.fillRect(((hash(i, 9) * W - cam.x * 0.2) % W + W) % W, H * 0.62 + 6 + i * 7, 30, 1);
  } else { layer(0.2, pal.far, 70, 50); layer(0.45, pal.near, 35, 45); }
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  if (kind === "hills" || kind === "sea") for (let i = 0; i < 4; i++) {  // clouds
    const x = ((hash(i, 3) * 900 - cam.x * 0.08 - w.t * 0.05) % (W + 80) + W + 80) % (W + 80) - 40, y = 20 + hash(i, 4) * 60;
    ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.arc(x + 12, y - 4, 13, 0, 7); ctx.arc(x + 26, y, 10, 0, 7); ctx.fill();
  }
}

function drawTiles(w, pal) {
  const cam = w.cam;
  const x0 = Math.max(0, Math.floor(cam.x / TS)), x1 = Math.min(w.w - 1, Math.floor((cam.x + W) / TS));
  const y0 = Math.max(0, Math.floor(cam.y / TS)), y1 = Math.min(w.h - 1, Math.floor((cam.y + H) / TS));
  const top = G.genre !== "topdown";
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const c = w.tiles[ty * w.w + tx];
      if (!c) continue;
      const x = Math.round(tx * TS - cam.x), y = Math.round(ty * TS - cam.y);
      const above = ty > 0 ? w.tiles[(ty - 1) * w.w + tx] : 0;
      if (c === T.SOLID) {
        ctx.fillStyle = pal.ground; ctx.fillRect(x, y, TS, TS);
        ctx.fillStyle = "rgba(0,0,0,0.12)";
        if (hash(tx, ty) > 0.5) ctx.fillRect(x + 3 + hash(ty, tx) * 8, y + 6 + hash(tx + 1, ty) * 6, 3, 2);
        if (top && above !== T.SOLID) {
          ctx.fillStyle = pal.top; ctx.fillRect(x, y, TS, 4);
          ctx.fillStyle = "rgba(255,255,255,0.25)"; ctx.fillRect(x, y, TS, 1);
        } else if (!top) {
          ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(x, y, TS, 2);
          ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fillRect(x, y + TS - 3, TS, 3);
        }
      } else if (c === T.PLAT) {
        ctx.fillStyle = pal.block; ctx.fillRect(x, y, TS, 5);
        ctx.fillStyle = "rgba(255,255,255,0.3)"; ctx.fillRect(x, y, TS, 1);
        ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.fillRect(x, y + 5, TS, 1);
      } else if (c === T.SPIKE) {
        ctx.fillStyle = pal.spike; ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.lineWidth = 1;
        for (let k = 0; k < 2; k++) {
          ctx.beginPath(); ctx.moveTo(x + k * 8, y + TS); ctx.lineTo(x + k * 8 + 4, y + 5); ctx.lineTo(x + k * 8 + 8, y + TS);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      } else if (c === T.LIQUID) {
        ctx.fillStyle = pal.liquid; ctx.fillRect(x, y, TS, TS);
        if (above !== T.LIQUID) {
          ctx.fillStyle = "rgba(255,255,255,0.45)";
          const o = Math.sin((w.t + tx * 9) * 0.08) * 2;
          ctx.fillRect(x, y + 2 + o * 0.5, TS, 2);
        }
      } else if (c === T.BUILD) {
        const b = w.bid[ty * w.w + tx];
        ctx.fillStyle = pal.build[(b < 0 ? 0 : b) % pal.build.length]; ctx.fillRect(x, y, TS, TS);
        ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fillRect(x + TS - 1, y, 1, TS);
        ctx.fillStyle = hash(tx, ty) > 0.35 ? "#ffe9a8" : "#5f6f86";
        ctx.fillRect(x + 3, y + 3, 4, 5); ctx.fillRect(x + 9, y + 3, 4, 5);
        ctx.fillStyle = hash(tx + 7, ty) > 0.35 ? "#ffe9a8" : "#5f6f86";
        ctx.fillRect(x + 3, y + 10, 4, 4); ctx.fillRect(x + 9, y + 10, 4, 4);
        if (w.thp[ty * w.w + tx] === 1) {
          ctx.strokeStyle = "rgba(0,0,0,0.6)"; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x + 2, y + 4); ctx.lineTo(x + 8, y + 9); ctx.lineTo(x + 6, y + 14); ctx.moveTo(x + 8, y + 9); ctx.lineTo(x + 14, y + 7); ctx.stroke();
        }
      } else if (c === T.DOOR) {
        ctx.fillStyle = "#7a4a22"; ctx.fillRect(x + 1, y, TS - 2, TS);
        ctx.fillStyle = "#5a3415"; ctx.fillRect(x + 1, y + 7, TS - 2, 2);
        ctx.fillStyle = "#ffd23f"; ctx.fillRect(x + 6, y + 9, 4, 4);
      } else if (c === T.EXIT) {
        const boss = w.ents.some(e => e.k === "boss");
        if (G.genre === "topdown") {
          ctx.fillStyle = boss ? "rgba(80,80,80,0.6)" : pal.accent;
          ctx.beginPath(); ctx.arc(x + 8, y + 8, 6 + Math.sin(w.t * 0.1) * 1.5, 0, 7); ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.beginPath(); ctx.arc(x + 8, y + 8, 3, 0, 7); ctx.fill();
        } else {
          ctx.fillStyle = "#dddddd"; ctx.fillRect(x + 3, y - 18, 2, TS + 18);
          ctx.fillStyle = boss ? "#777777" : pal.accent;
          const flap = Math.sin(w.t * 0.12) * 2;
          ctx.beginPath(); ctx.moveTo(x + 5, y - 18); ctx.lineTo(x + 16 + flap, y - 13); ctx.lineTo(x + 5, y - 8); ctx.fill();
        }
      } else if (c === T.CHECK) {
        const on = w.checkpoint && Math.abs(w.checkpoint.x - (tx * TS + TS / 2 - w.player.w / 2)) < 1;
        ctx.fillStyle = "#bbbbbb"; ctx.fillRect(x + 7, y + 2, 2, TS - 2);
        ctx.fillStyle = on ? pal.accent : "#8a8a8a"; ctx.fillRect(x + 9, y + 2, 6, 5);
      }
    }
  }
}

function drawWorld(w, o) {
  o = o || {};
  const pal = palette(w.li), L = G.levels[w.li];
  ctx.save();
  ctx.setTransform(RES, 0, 0, RES, 0, 0);
  if (VIEW.shake > 0 && G.look.shake && !TEST) ctx.translate((Math.random() - 0.5) * VIEW.shake, (Math.random() - 0.5) * VIEW.shake);
  backdrop(w, pal, L.background || G.look.background);
  drawTiles(w, pal);
  const cam = w.cam;
  ctx.save();
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));
  for (const e of w.ents) {
    if (e.x > cam.x + W + 64 || e.x + e.w < cam.x - 64) continue;
    if (e.k === "item") {
      const d = itemDef(e.t) || {};
      const bob = Math.sin((w.t + e.id * 13) * 0.08) * 1.5;
      if (d.effect === "coin" && !d.sprite) coin(cx(e), cy(e) + bob, 5.5, w.t + e.id * 7);
      else drawThing(d, {x: e.x, y: e.y + bob, w: e.w, h: e.h}, {});
    } else if (e.k === "enemy") {
      const d = G.enemies[e.t];
      const squish = e.on ? 1 + Math.sin(e.timer * 0.25) * 0.04 : 1;
      drawThing(d, e, {facing: e.dir || -1, sx: 1 / squish, sy: squish, flash: e.inv > 0 && e.inv % 4 < 2});
    } else if (e.k === "boss") {
      const d = bossFor(w.li);
      const angry = e.state !== "rest" && e.state !== "wait";
      drawThing(d, e, {facing: sign(cx(w.player) - cx(e)) || -1, flash: e.inv > 0 && e.inv % 6 < 3,
        sy: angry ? 1 + Math.sin(e.timer * 0.3) * 0.04 : 1});
    }
  }
  const p = w.player;
  if (w.status !== "dead" || w.deadT < 40) {
    const def = G.player;
    let sx = 1, sy = 1;
    if (!p.on && SIDE(G.genre)) { const v = clamp(-p.vy / 12, -0.12, 0.18); sx = 1 - v; sy = 1 + v; }
    if (p.land > 3) { sx = 1.18; sy = 0.84; }
    const run = SIDE(G.genre) && p.on && Math.abs(p.vx) > 0.3;
    const blink = p.inv > 0 && Math.floor(p.inv / 4) % 2 === 0 && w.status === "play";
    if (p.power > 0) {
      ctx.save(); ctx.globalAlpha = 0.5;
      ctx.fillStyle = `hsl(${(w.t * 12) % 360},100%,60%)`;
      ctx.beginPath(); ctx.ellipse(cx(p), cy(p), p.w * 0.85, p.h * 0.75, 0, 0, 7); ctx.fill(); ctx.restore();
    }
    drawThing(def, p, {facing: p.facing, sx, sy, dy: run ? -Math.abs(Math.sin(w.t * 0.35)) * 1.5 : 0,
      rot: run ? sign(p.vx) * 0.06 : G.genre === "shooter" ? clamp(w.input.d - w.input.u, -1, 1) * 0.12 : 0,
      alpha: blink ? 0.35 : w.status === "dead" ? Math.max(0, 1 - w.deadT / 40) : 1});
    if (p.swing > 0 && G.player.attack !== "shoot") {
      const hb = hitbox(p);
      ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 2;
      ctx.beginPath();
      if (G.genre === "topdown") ctx.arc(cx(hb), cy(hb), hb.w * 0.55, 0, 7);
      else ctx.arc(cx(p) + p.facing * p.w * 0.3, cy(p), p.w * 0.75, p.facing > 0 ? -1 : 2.1, p.facing > 0 ? 1 : 4.1);
      ctx.stroke();
    }
  }
  for (const s of w.shots) {
    ctx.fillStyle = s.mine ? pal.accent : "#ff4d4d";
    ctx.beginPath(); ctx.arc(cx(s), cy(s), s.w / 2 + 0.5, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.beginPath(); ctx.arc(cx(s) - 1, cy(s) - 1, s.w / 5, 0, 7); ctx.fill();
  }
  for (const q of VIEW.parts) {
    ctx.globalAlpha = clamp(q.life / q.max, 0, 1);
    ctx.fillStyle = q.c;
    if (q.text) { ctx.globalAlpha = 1; text(q.text, q.x, q.y, 9, q.c, "center"); }
    else ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s);
  }
  ctx.globalAlpha = 1;
  hook("draw", ctx, w, api);
  ctx.restore();
  if (L.dark) {  // a dark level: only around you is lit
    const g = ctx.createRadialGradient(cx(p) - cam.x, cy(p) - cam.y, 30, cx(p) - cam.x, cy(p) - cam.y, 150);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.88)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (VIEW.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${VIEW.flash / 20})`; ctx.fillRect(0, 0, W, H); }
  if (!o.noHud) hud(w, pal);
  ctx.restore();
}

function heart(x, y, full) {
  ctx.fillStyle = full ? "#ff4d6d" : "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.arc(x + 3, y + 3, 3, 0, 7); ctx.arc(x + 8, y + 3, 3, 0, 7); ctx.moveTo(x, y + 4); ctx.lineTo(x + 5.5, y + 10); ctx.lineTo(x + 11, y + 4); ctx.fill();
}
function hud(w, pal) {
  const p = w.player, L = G.levels[w.li];
  for (let i = 0; i < Math.min(p.maxhp, 12); i++) heart(8 + i * 13, 8, i < p.hp);
  text(`×${Math.max(0, w.lives)}`, 8, 32, 10, "#fff");
  text(String(w.score).padStart(6, "0"), W / 2, 18, 13, "#fff", "center");
  text(L.name, W / 2, 30, 8, "rgba(255,255,255,0.85)", "center", {weight: "normal"});
  let y = 18;
  if (L.time) { text(`${Math.ceil(w.timeLeft)}`, W - 10, y, 13, w.timeLeft < 10 ? "#ff6b6b" : "#fff", "right"); y += 14; }
  if (L.goal === "destroy") {
    const share = goalShare(w);
    const bw = 90, x = W - 10 - bw;
    ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillRect(x, y - 7, bw, 8);
    ctx.fillStyle = share >= L.target ? "#6bff8f" : pal.accent; ctx.fillRect(x, y - 7, bw * Math.min(1, share / 100), 8);
    ctx.fillStyle = "#fff"; ctx.fillRect(x + bw * L.target / 100, y - 9, 1, 12);
    text(`${share}% / ${L.target}%`, x - 4, y, 8, "#fff", "right");
  } else if (L.goal === "collect" && w.coinsTotal) {
    const tw = text(`${w.coins}/${L.target || w.coinsTotal}`, W - 10, y, 10, "#fff", "right");
    coin(W - 18 - tw, y - 3.5, 4.5, 0);
  }
  if (w.keys) text(`🔑×${w.keys}`, 8, 46, 9, "#fff");
  const boss = w.ents.find(e => e.k === "boss" && e.active);
  if (boss) {
    const d = bossFor(w.li), bw = 160, x = W / 2 - bw / 2, by = H - 16;
    ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(x - 2, by - 2, bw + 4, 9);
    ctx.fillStyle = "#ff4757"; ctx.fillRect(x, by, bw * boss.hp / boss.maxhp, 5);
    text(d.name.toUpperCase(), W / 2, by - 4, 8, "#fff", "center");
  }
  if (VIEW.banner && VIEW.banner.t > 0) {
    ctx.globalAlpha = clamp(VIEW.banner.t / 30, 0, 1);
    text(VIEW.banner.s, W / 2, H * 0.3, 16, pal.accent, "center", {max: W - 40});
    ctx.globalAlpha = 1;
  }
}

function particles(n, x, y, colors, speed, life, size, up) {
  for (let i = 0; i < n; i++) {
    if (VIEW.parts.length > 400) VIEW.parts.shift();
    const a = Math.random() * Math.PI * 2, v = Math.random() * speed;
    VIEW.parts.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (up || 0), life, max: life, s: size || 2,
      c: colors[i % colors.length], g: 0.12});
  }
}
function popText(x, y, s, c) { VIEW.parts.push({x, y, vx: 0, vy: -0.6, life: 50, max: 50, text: s, c: c || "#fff", g: 0}); }
function stepView() {
  for (const q of VIEW.parts) { q.x += q.vx; q.y += q.vy; q.vy += q.g; q.life--; }
  VIEW.parts = VIEW.parts.filter(q => q.life > 0);
  if (VIEW.shake > 0) VIEW.shake *= 0.86;
  if (VIEW.shake < 0.3) VIEW.shake = 0;
  if (VIEW.flash > 0) VIEW.flash--;
  if (VIEW.banner && VIEW.banner.t > 0) VIEW.banner.t--;
}
function react(w) {  // sounds, sparks and shakes for what just happened
  const pal = palette(w.li);
  for (const e of w.events) {
    const x = e.x, y = e.y;
    switch (e.type) {
      case "jump": Sound.play("jump"); particles(4, x, y, ["#ffffff"], 1, 14, 2); break;
      case "land": particles(e.big ? 10 : 5, x, y, ["#eeeeee", pal.top], e.big ? 2 : 1.2, 16, 2, 0.5); if (e.big) { VIEW.shake = 4; Sound.play("thud"); } break;
      case "coin": Sound.play("coin"); particles(6, x, y, [pal.accent, "#fff"], 1.5, 16, 2); break;
      case "item": Sound.play("power"); particles(10, x, y, [pal.accent, "#fff", "#7cf"], 2, 22, 2); popText(x, y - 8, e.name); break;
      case "hit": Sound.play("hit"); particles(6, x, y, ["#fff", "#ffd"], 2, 12, 2); break;
      case "stomp": Sound.play("stomp"); break;
      case "pop": Sound.play("pop"); particles(12, x, y, ["#fff", pal.accent, "#ff6b6b"], 2.5, 22, 3); popText(x, y - 6, `+${e.points}`, pal.accent); break;
      case "hurt": Sound.play("hurt"); VIEW.shake = 5; VIEW.flash = 4; break;
      case "die": Sound.play("die"); particles(24, x, y, ["#fff", "#ff4d6d", pal.accent], 3, 34, 3); VIEW.shake = 8; break;
      case "punch": case "swing": Sound.play("swing"); break;
      case "shoot": Sound.play("shoot"); break;
      case "eshoot": Sound.play("eshoot"); break;
      case "crack": particles(3, x, y, ["#cccccc", "#888888"], 1.5, 14, 2); break;
      case "break": Sound.play("crash"); particles(7, x, y, ["#bbbbbb", "#8a8a8a", "#d9c2a0"], 2.6, 30, 3, 1); VIEW.shake = Math.max(VIEW.shake, 3); break;
      case "collapse": Sound.play("boom"); particles(40, x, y - 20, ["#bbbbbb", "#8a8a8a", "#d9c2a0", "#666"], 4, 50, 4, 1.5); VIEW.shake = 12; popText(x, y - 40, `+${e.points}`, pal.accent); break;
      case "spark": particles(3, x, y, ["#fff"], 1, 8, 1); break;
      case "door": Sound.play("power"); particles(10, x, y, ["#ffd23f"], 2, 20, 2); break;
      case "checkpoint": Sound.play("coin"); VIEW.banner = {s: "Checkpoint!", t: 70}; break;
      case "boss": Sound.play("roar"); VIEW.shake = 8; VIEW.banner = {s: e.says ? `${e.name}: "${e.says}"` : e.name.toUpperCase(), t: 120}; break;
      case "bosshit": Sound.play("bosshit"); VIEW.shake = 6; particles(10, x, y, ["#fff", "#ff4757"], 3, 20, 3); break;
      case "bossdown": Sound.play("boom"); VIEW.shake = 16; VIEW.flash = 12; particles(60, x, y, ["#fff", "#ff4757", pal.accent, "#ffa502"], 5, 60, 4); popText(x, y - 20, `+${e.points}`, pal.accent); break;
      case "quake": Sound.play("thud"); VIEW.shake = 10; break;
      case "thud": Sound.play("thud"); VIEW.shake = 6; break;
      case "summon": Sound.play("power"); break;
      case "clear": Sound.play("win"); break;
      default: break;
    }
  }
}

// ------------------------------------------------------------------ sound: made on the spot, nothing to download

const Sound = {
  ac: null, master: null, music: null, muted: false, nextNote: 0, step: 0, mood: null, timer: null,
  start() {
    if (this.ac || TEST) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ac = new AC();
    this.master = this.ac.createGain(); this.master.gain.value = G.sound.volume; this.master.connect(this.ac.destination);
    this.music = this.ac.createGain(); this.music.gain.value = 0.32; this.music.connect(this.master);
    const len = this.ac.sampleRate * 0.6, buf = this.ac.createBuffer(1, len, this.ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  },
  resume() { if (this.ac && this.ac.state === "suspended") this.ac.resume(); },
  mute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : G.sound.volume; },
  tone(type, f0, f1, dur, vol, when, dest) {
    const ac = this.ac, t = when || ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(dest || this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  hiss(dur, vol, freq, when, dest) {
    const ac = this.ac, t = when || ac.currentTime;
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    s.buffer = this.noise; f.type = "lowpass"; f.frequency.value = freq || 2000;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.master); s.start(t); s.stop(t + dur + 0.02);
  },
  play(name) {
    if (!this.ac || this.muted) return;
    const t = this.ac.currentTime;
    switch (name) {
      case "jump": this.tone("square", 300, 620, 0.14, 0.08); break;
      case "coin": this.tone("square", 988, 0, 0.06, 0.07); this.tone("square", 1319, 0, 0.14, 0.07, t + 0.06); break;
      case "power": [523, 659, 784, 1047].forEach((f, i) => this.tone("triangle", f, 0, 0.09, 0.1, t + i * 0.06)); break;
      case "hit": this.hiss(0.08, 0.15, 3000); break;
      case "stomp": this.tone("square", 220, 80, 0.12, 0.12); break;
      case "pop": this.tone("square", 660, 120, 0.12, 0.08); this.hiss(0.1, 0.1, 2500); break;
      case "hurt": this.tone("sawtooth", 440, 110, 0.25, 0.1); break;
      case "die": this.tone("square", 520, 60, 0.6, 0.12); break;
      case "swing": this.hiss(0.09, 0.1, 1200); break;
      case "shoot": this.tone("square", 900, 300, 0.07, 0.05); break;
      case "eshoot": this.tone("sawtooth", 500, 250, 0.1, 0.04); break;
      case "crash": this.hiss(0.22, 0.2, 900); this.tone("triangle", 140, 60, 0.18, 0.12); break;
      case "boom": this.hiss(0.7, 0.35, 600); this.tone("sine", 90, 30, 0.6, 0.3); break;
      case "thud": this.tone("sine", 120, 40, 0.25, 0.3); break;
      case "roar": this.tone("sawtooth", 110, 70, 0.8, 0.14); this.tone("sawtooth", 116, 72, 0.8, 0.1); break;
      case "bosshit": this.tone("square", 300, 90, 0.2, 0.14); this.hiss(0.12, 0.15, 2000); break;
      case "win": [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone("square", f, 0, 0.14, 0.07, t + i * 0.1)); break;
      case "lose": [392, 330, 262, 196].forEach((f, i) => this.tone("triangle", f, 0, 0.25, 0.12, t + i * 0.18)); break;
      default: break;
    }
  },
  song(mood) {  // a little looping tune in the game's mood
    if (!this.ac || mood === this.mood) return;
    this.mood = mood;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (!mood || mood === "none") return;
    const S = {
      happy: {bpm: 128, chords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], root: 60, wave: "square", drums: false},
      action: {bpm: 148, chords: [[0, 3, 7], [10, 14, 17], [8, 12, 15], [10, 14, 17]], root: 57, wave: "square", drums: true},
      spooky: {bpm: 92, chords: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [11, 14, 17]], root: 55, wave: "triangle", drums: false},
      chill: {bpm: 88, chords: [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 17]], root: 60, wave: "triangle", drums: false},
      epic: {bpm: 120, chords: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 11, 14]], root: 55, wave: "sawtooth", drums: true},
    }[mood];
    const midi = n => 440 * Math.pow(2, (n - 69) / 12);
    const sixteenth = 60 / S.bpm / 4;
    this.nextNote = this.ac.currentTime + 0.1; this.step = 0;
    this.timer = setInterval(() => {
      if (!this.ac || this.muted) return;
      while (this.nextNote < this.ac.currentTime + 0.2) {
        const st = this.step % 64, bar = Math.floor(st / 16), ch = S.chords[bar], t = this.nextNote;
        if (st % 4 === 0) this.tone("triangle", midi(S.root - 24 + ch[0]), 0, sixteenth * 3.5, 0.18, t, this.music);
        if (st % 2 === 0) {
          const n = ch[(st / 2) % ch.length] + (st % 16 >= 8 ? 12 : 0);
          this.tone(S.wave, midi(S.root + n), 0, sixteenth * 1.6, S.wave === "sawtooth" ? 0.03 : 0.045, t, this.music);
        }
        if (S.drums) {
          if (st % 8 === 0) this.tone("sine", 150, 40, 0.12, 0.4, t, this.music);
          if (st % 8 === 4) this.hiss(0.1, 0.12, 2500, t, this.music);
          if (st % 2 === 1) this.hiss(0.03, 0.04, 8000, t, this.music);
        }
        this.nextNote += sixteenth; this.step++;
      }
    }, 50);
  },
};

// ------------------------------------------------------------------ screens: title, level cards, game over, the end

const Game = {mode: "title", world: null, li: 0, timer: 0, levelScore: 0, best: 0, paused: false, titleWorld: null, t: 0};
const GOAL_TEXT = {
  exit: L => (G.genre === "shooter" ? "Make it to the end" : "Reach the flag"),
  boss: L => `Beat ${bossFor(G.levels.indexOf(L)).name}`,
  destroy: L => `Smash ${L.target}% of the city`,
  collect: L => `Grab ${L.target ? L.target : "all the"} coins`,
  survive: L => `Survive ${Math.round(L.time)} seconds`,
};
function bestKey() { return "studio-best-" + G.title; }
function loadBest() { try { Game.best = Number(localStorage.getItem(bestKey())) || 0; } catch (e) { Game.best = 0; } }
function saveBest(score) {
  if (score <= Game.best) return false;
  Game.best = score;
  try { localStorage.setItem(bestKey(), String(score)); } catch (e) { /* private mode */ }
  return true;
}
function controlsText() {
  const touch = TOUCH.on;
  const a = G.player.attack, hit = a === "punch" ? "punch" : a === "sword" ? "swing" : a === "shoot" ? "shoot" : "";
  if (touch) return G.genre === "shooter" ? "Use the arrows to fly. It shoots by itself." : "Tap the buttons to play.";
  if (G.text.start) return G.text.start;  // the game's own line, for games with their own controls
  if (G.genre === "shooter") return "Arrow keys to fly · it shoots by itself";
  if (G.genre === "topdown") return "Arrow keys to move" + (hit ? ` · Space to ${hit}` : "");
  if (G.genre === "runner") return "Space to jump" + (hit ? ` · X to ${hit}` : "");
  return "Arrow keys to move · Space to jump" + (hit ? ` · X to ${hit}` : "");
}
function shade(alpha) { ctx.fillStyle = `rgba(0,0,0,${alpha})`; ctx.fillRect(0, 0, W, H); }
function panel(y, h) {
  ctx.fillStyle = "rgba(10,10,25,0.72)";
  roundRect(W / 2 - 190, y, 380, h, 12); ctx.fill();
}
function renderTitle() {
  if (!G.levels.length) return renderEmpty();
  const w = Game.titleWorld || (Game.titleWorld = makeWorld(0));
  const span = Math.max(0, w.w * TS - W);
  w.cam.x = span * (0.5 - 0.5 * Math.cos(Game.t * 0.0025));
  w.t = Game.t;
  drawWorld(w, {noHud: true});
  ctx.save(); ctx.setTransform(RES, 0, 0, RES, 0, 0);
  shade(0.35);
  const pal = palette(0);
  const lines = wrapText(G.title, W - 60, 34);
  let y = 92 - (lines.length - 1) * 18;
  for (const line of lines.slice(0, 3)) { text(line, W / 2, y, 34, "#fff", "center", {max: W - 40, outline: pal.ink}); y += 36; }
  if (G.tagline) text(G.tagline, W / 2, y - 6, 12, pal.accent, "center", {max: W - 60});
  const bob = Math.abs(Math.sin(Game.t * 0.08)) * 6;
  heroBetween(G.tagline ? y + 6 : y - 14, 204 - bob, 198, 34 * Math.min(1.6, Math.max(0.8, G.player.size)));
  if (Math.floor(Game.t / 30) % 2 === 0) text(TOUCH.on ? "Tap to start" : "Press Space to start", W / 2, 222, 13, "#fff", "center");
  text(controlsText(), W / 2, 242, 9, "rgba(255,255,255,0.85)", "center", {weight: "normal", max: W - 30});
  if (Game.best) text(`Best: ${Game.best}`, W / 2, 258, 9, pal.accent, "center");
  ctx.restore();
}
function heroBetween(top, bottom, lowest, want) {  // the hero on the title and end screens: big, but clear of the text
  const h = Math.max(12, Math.min(want, (lowest - top) / 1.3));
  drawThing(G.player, {x: W / 2 - h / 2, y: bottom - h, w: h, h}, {facing: 1});
}
function renderEmpty() {
  ctx.save(); ctx.setTransform(RES, 0, 0, RES, 0, 0);
  ctx.fillStyle = "#1b1b2c"; ctx.fillRect(0, 0, W, H);
  text(G.title, W / 2, 110, 24, "#fff", "center", {max: W - 40});
  text("This game has no levels yet.", W / 2, 150, 12, "#ffd23f", "center");
  ctx.restore();
}
function renderCard(title, lines, sub) {
  ctx.save(); ctx.setTransform(RES, 0, 0, RES, 0, 0);
  const n = lines.length;
  panel(72, 74 + n * 16);
  text(title, W / 2, 106, 24, "#fff", "center", {max: 360});
  let y = 128;
  for (const l of lines) { text(l, W / 2, y, 11, "rgba(255,255,255,0.92)", "center", {weight: "normal", max: 350}); y += 16; }
  if (sub) text(sub, W / 2, y + 6, 10, palette(Game.li).accent, "center");
  ctx.restore();
}
function introLines(L) {
  const lines = [];
  if (L.intro) lines.push(...wrapText(L.intro, 340, 11).slice(0, 3));
  lines.push(GOAL_TEXT[L.goal](L) + (L.time && L.goal !== "survive" ? ` in ${Math.round(L.time)} seconds` : ""));
  return lines;
}
function renderWin() {
  ctx.save(); ctx.setTransform(RES, 0, 0, RES, 0, 0);
  const pal = palette(G.levels.length - 1);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, pal.sky[0]); g.addColorStop(1, pal.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  shade(0.3);
  for (let i = 0; i < 40; i++) {  // confetti
    const x = (hash(i, 5) * W + Game.t * (0.3 + hash(i, 6))) % W, y = (hash(i, 7) * H + Game.t * (0.6 + hash(i, 8))) % H;
    ctx.fillStyle = ["#ff4d6d", "#ffd23f", "#4dd2ff", "#7cff6b", "#c77dff"][i % 5];
    ctx.fillRect(x, y, 3, 5);
  }
  text(G.text.win, W / 2, 80, 30, "#fff", "center", {max: W - 40, outline: pal.ink});
  heroBetween(100, 162 - Math.abs(Math.sin(Game.t * 0.1)) * 10, 152, 40 * Math.min(1.5, Math.max(0.8, G.player.size)));
  const score = Game.world ? Game.world.score : 0;
  text(`Score: ${score}`, W / 2, 176, 15, pal.accent, "center");
  text(Game.newBest ? "New best score!" : `Best: ${Game.best}`, W / 2, 194, 10, "#fff", "center");
  if (G.text.credits) text(G.text.credits, W / 2, 222, 10, "rgba(255,255,255,0.85)", "center", {weight: "normal", max: W - 40});
  if (Math.floor(Game.t / 30) % 2 === 0) text(TOUCH.on ? "Tap to play again" : "Press Space to play again", W / 2, 250, 11, "#fff", "center");
  ctx.restore();
}
function renderPause() {
  ctx.save(); ctx.setTransform(RES, 0, 0, RES, 0, 0);
  shade(0.45);
  text("Paused", W / 2, H / 2, 26, "#fff", "center");
  text(TOUCH.on ? "Tap to keep going" : "Press P to keep going · M for sound on/off", W / 2, H / 2 + 22, 10, "#fff", "center", {weight: "normal"});
  ctx.restore();
}
function renderMuted() {
  if (!Sound.muted) return;
  ctx.save(); ctx.setTransform(RES, 0, 0, RES, 0, 0);
  text("🔇", W - 14, H - 8, 10, "#fff", "right", {outline: false});
  ctx.restore();
}

// ------------------------------------------------------------------ the flow of a game

function music(li) {
  const L = G.levels[li];
  Sound.song((L && L.music) || G.sound.music);
}
function startLevel(li, carry) {
  Game.li = li;
  WHEN = `starting level ${li + 1}`;
  Game.world = makeWorld(li, carry);
  Game.levelScore = Game.world.score;
  Game.mode = "intro"; Game.timer = 0;
  VIEW.parts = []; VIEW.banner = null;
  music(li);
}
function newGame(li) {
  Game.newBest = false;
  startLevel(li || 0, {score: 0, lives: G.player.lives});
}
function confirmPressed() {  // Space, Enter, a tap or a button: moves on from any card
  Sound.start(); Sound.resume();
  if (Game.mode === "title") { if (G.levels.length) newGame(0); }
  else if (Game.mode === "intro" && Game.timer > 20) Game.mode = "play";
  else if (Game.mode === "over" && Game.timer > 40) { startLevel(Game.li, {score: Game.levelScore, lives: G.player.lives}); }
  else if (Game.mode === "win" && Game.timer > 60) { Game.mode = "title"; Game.timer = 0; music(0); }
  else if (Game.paused) Game.paused = false;
}
function update() {
  Game.t++; Game.timer++;
  const w = Game.world;
  if (Game.mode === "intro") {
    if (Game.timer > 150) Game.mode = "play";
  } else if (Game.mode === "play" && !Game.paused) {
    w.input = readInput();
    WHEN = `playing level ${w.li + 1}, ${Math.floor(w.t / 3600)}:${String(Math.floor(w.t / 60) % 60).padStart(2, "0")} in`;
    const hadBoss = w.ents.some(e => e.k === "boss" && e.active);
    stepWorld(w);
    react(w);
    if (!hadBoss && w.ents.some(e => e.k === "boss" && e.active) && G.sound.music !== "none") Sound.song("epic");
    if (w.status === "clear") { Game.mode = "clear"; Game.timer = 0; Sound.song(null); }
    else if (w.status === "over") { Game.mode = "over"; Game.timer = 0; Sound.song(null); Sound.play("lose"); saveBest(w.score); }
  } else if (Game.mode === "clear") {
    if (Game.timer > 170) {
      if (Game.li + 1 < G.levels.length) startLevel(Game.li + 1, {score: w.score, lives: w.lives});
      else { Game.mode = "win"; Game.timer = 0; Game.newBest = saveBest(w.score); Sound.song("happy"); }
    }
  }
  stepView();
}
function render() {
  const m = Game.mode;
  if (m === "title") renderTitle();
  else if (m === "win") renderWin();
  else if (Game.world) {
    drawWorld(Game.world);
    const L = G.levels[Game.li];
    if (m === "intro") renderCard(L.name, introLines(L), TOUCH.on ? "Tap to go" : "Press Space to go");
    else if (m === "clear") renderCard(G.levels.length > 1 ? "Level clear!" : G.text.win, [`Bonus: ${Game.world.bonus || 0}`, `Score: ${Game.world.score}`]);
    else if (m === "over") renderCard(G.text.lose, [`Score: ${Game.world.score}`], Game.timer > 40 ? (TOUCH.on ? "Tap to try again" : "Press Space to try again") : "");
    if (Game.paused) renderPause();
  }
  renderMuted();
}

// ------------------------------------------------------------------ keys, gamepads and touch

const KEYS = {};
const PAD = {l: false, r: false, u: false, d: false, j: false, a: false};
const TOUCH = {on: false};
const GAME_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "KeyW", "KeyA", "KeyS", "KeyD", "KeyZ", "KeyX", "KeyJ", "KeyK", "KeyF"]);
function listen() {
  window.addEventListener("keydown", e => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    KEYS[e.code] = true;
    if (e.code === "Space" || e.code === "Enter") confirmPressed();
    else if (Game.mode === "title" || Game.mode === "win" || Game.mode === "over") { if (/^Key[ZXJK]$/.test(e.code)) confirmPressed(); }
    if ((e.code === "KeyP" || e.code === "Escape") && Game.mode === "play") Game.paused = !Game.paused;
    if (e.code === "KeyM") { Sound.start(); Sound.mute(); }
  });
  window.addEventListener("keyup", e => { KEYS[e.code] = false; });
  window.addEventListener("blur", () => {
    for (const k in KEYS) KEYS[k] = false;
    if (Game.mode === "play") Game.paused = true;
  });
  canvas.addEventListener("pointerdown", () => confirmPressed());
  touchControls();
}
function readInput() {
  const k = c => !!KEYS[c];
  const side = Game.world ? Game.world.side : SIDE(G.genre);
  let l = k("ArrowLeft") || k("KeyA") || PAD.l, r = k("ArrowRight") || k("KeyD") || PAD.r;
  let u = k("ArrowUp") || k("KeyW") || PAD.u, d = k("ArrowDown") || k("KeyS") || PAD.d;
  let j = k("Space") || k("KeyZ") || k("KeyK") || PAD.j || (side && u);
  let a = k("KeyX") || k("KeyJ") || k("KeyF") || k("ShiftLeft") || k("ShiftRight") || PAD.a;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp) continue;
    const b = i => gp.buttons[i] && gp.buttons[i].pressed;
    l = l || gp.axes[0] < -0.4 || b(14); r = r || gp.axes[0] > 0.4 || b(15);
    u = u || gp.axes[1] < -0.4 || b(12); d = d || gp.axes[1] > 0.4 || b(13);
    j = j || b(0); a = a || b(2) || b(1);
  }
  if (!side) { a = a || j; j = false; }
  if (G.genre === "shooter") a = true;  // it shoots by itself
  return {l, r, u, d, j, a};
}
function touchControls() {
  const box = document.getElementById("touch");
  TOUCH.on = !!box && (("ontouchstart" in window) || (window.matchMedia && matchMedia("(pointer: coarse)").matches));
  if (!TOUCH.on) return;
  box.className = "on";
  const side = SIDE(G.genre);
  const add = (cls, label, key) => {
    const b = document.createElement("div");
    b.className = "btn " + cls; b.textContent = label; b.dataset.key = key;
    box.appendChild(b);
  };
  if (G.genre === "runner") { /* it runs by itself */ }
  else if (side) { add("left", "◀", "l"); add("right", "▶", "r"); }
  else { add("up", "▲", "u"); add("down", "▼", "d"); add("left2", "◀", "l"); add("right2", "▶", "r"); }
  if (side) add("a", "⤒", "j");
  const at = G.player.attack;
  if (at !== "none" && at !== "stomp" && G.genre !== "shooter") add(side ? "b" : "a", at === "punch" ? "👊" : at === "sword" ? "⚔️" : "✦", "a");
  const held = new Map();
  const refresh = () => {
    for (const key in PAD) PAD[key] = false;
    for (const key of held.values()) if (key) PAD[key] = true;
    for (const b of box.children) b.classList.toggle("down", [...held.values()].includes(b.dataset.key));
  };
  const keyAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.dataset ? el.dataset.key || null : null; };
  box.addEventListener("pointerdown", e => {
    const key = keyAt(e.clientX, e.clientY);
    if (!key) return;
    e.preventDefault(); Sound.start(); Sound.resume();
    if (Game.mode !== "play") confirmPressed();
    held.set(e.pointerId, key); refresh();
  });
  box.addEventListener("pointermove", e => { if (held.has(e.pointerId)) { held.set(e.pointerId, keyAt(e.clientX, e.clientY)); refresh(); } });
  const up = e => { held.delete(e.pointerId); refresh(); };
  box.addEventListener("pointerup", up);
  box.addEventListener("pointercancel", up);
}

// ------------------------------------------------------------------ the main loop

let lastT = 0, acc = 0;
function frame(t) {
  requestAnimationFrame(frame);
  if (!lastT) lastT = t;
  acc += Math.min(0.1, (t - lastT) / 1000);
  lastT = t;
  let n = 0;
  while (acc >= DT && n < 5) {
    try { update(); } catch (err) { noteError(err.message, err.stack); }
    acc -= DT; n++;
  }
  try { render(); } catch (err) { noteError(err.message, err.stack); }
}

Studio.boot = async function () {
  WHEN = "loading the pictures";
  await loadArt();
  loadBest();
  if (TEST) { Playtest.run(); return; }
  if (WATCH) { Playtest.watch(); return; }
  listen();
  const pick = parseInt(HASH.get("level"), 10);
  if (pick >= 1 && pick <= G.levels.length) newGame(pick - 1);
  else music(0);
  requestAnimationFrame(frame);
};
window.addEventListener("load", () => { Studio.boot().catch(err => noteError(err.message, err.stack)); });

// ------------------------------------------------------------------ the playtester: a robot that plays every level and writes down what goes wrong
// Open the game with #playtest on the end of its address. gamekit.py playtest does that in a hidden browser and reads the report.

const Playtest = (() => {
  const R = {version: 1, done: false, title: G.title, genre: G.genre, levels: [], problems: [], errors: [], shots: [], sheet: "", simFrames: 0};
  const THUMBS = [];
  let out = null;
  const only = parseInt(HASH.get("level"), 10) || 0;
  const MAX_SHOTS = 16;
  let LIVE = false;  // watching: no pictures, no report

  function b64(s) {
    const bytes = new TextEncoder().encode(s);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function save() {
    R.errors = ERRORS.slice();
    if (!out) {
      out = document.createElement("pre");
      out.id = "playtest-report"; out.style.display = "none";
      document.body.appendChild(out);
    }
    out.textContent = "PLAYTEST:" + b64(JSON.stringify(R)) + ":END";
  }
  function problem(level, kind, what, fix, at) {
    if (R.problems.some(p => p.level === level && p.what === what)) return;
    R.problems.push({level, kind, what, fix: fix || "", at: at || null});
  }
  function shot(name, label, force) {
    if (LIVE || (R.shots.length >= MAX_SHOTS && !force)) return;
    const url = canvas.toDataURL("image/jpeg", 0.88);
    R.shots.push({name, label, jpg: url.slice(url.indexOf(",") + 1)});
    const t = document.createElement("canvas");
    t.width = W; t.height = H;
    t.getContext("2d").drawImage(canvas, 0, 0, W, H);
    THUMBS.push({label, img: t});
  }
  function sheet() {
    if (!THUMBS.length) return;
    const cols = Math.min(3, THUMBS.length), rows = Math.ceil(THUMBS.length / cols), lh = 26;
    const c = document.createElement("canvas");
    c.width = cols * W; c.height = rows * (H + lh);
    const g = c.getContext("2d");
    g.fillStyle = "#111"; g.fillRect(0, 0, c.width, c.height);
    THUMBS.forEach((t, i) => {
      const x = (i % cols) * W, y = Math.floor(i / cols) * (H + lh);
      g.drawImage(t.img, x, y);
      g.fillStyle = "#222"; g.fillRect(x, y + H, W, lh);
      g.fillStyle = "#fff"; g.font = 'bold 14px "Trebuchet MS", system-ui, sans-serif'; g.textBaseline = "middle";
      g.fillText(`${i + 1}. ${t.label}`.slice(0, 64), x + 8, y + H + lh / 2);
      g.strokeStyle = "#000"; g.strokeRect(x + 0.5, y + 0.5, W - 1, H + lh - 1);
    });
    const url = c.toDataURL("image/jpeg", 0.85);
    R.sheet = url.slice(url.indexOf(",") + 1);
  }
  const at = (x, y) => ({x: Math.floor(x / TS), y: Math.floor(y / TS)});
  const clock = f => `${Math.floor(f / 3600)}:${String(Math.floor(f / 60) % 60).padStart(2, "0")}`;

  // ---------------------------------------------------------------- before playing: is the level put together right?

  function staticChecks(li) {
    const L = G.levels[li], n = li + 1, rows = L.map;
    const count = ch => rows.reduce((k, r) => k + r.split(ch).length - 1, 0);
    if (!rows.length) { problem(n, "error", `Level ${n} has no map.`, "Give it a \"map\": rows of text, like the other levels."); return false; }
    const bad = new Map();
    rows.forEach((r, y) => {
      for (const ch of r) {
        if (KNOWN.has(ch) || G.items.some(it => it.key === ch)) continue;
        if (ch >= "1" && ch <= "9") {
          if (!G.enemies[ch.charCodeAt(0) - 49]) problem(n, "error", `Level ${n} uses enemy ${ch}, but "enemies" only has ${G.enemies.length}.`, `Add enemy number ${ch} to "enemies", or change the ${ch}s in the map.`);
          continue;
        }
        if (!bad.has(ch)) bad.set(ch, y + 1);
      }
    });
    for (const [ch, y] of bad) problem(n, "error", `Level ${n}, map row ${y}: "${ch}" isn't in the map key, so it's ignored.`, "Use one of the map letters, or add an item with that letter to \"items\".");
    const P = count("P");
    if (!P) problem(n, "error", `Level ${n} has no start (P).`, "Put a P where the hero starts.");
    if (P > 1) problem(n, "warn", `Level ${n} has ${P} starts (P): only the first one counts.`, "Keep one P.");
    const need = {exit: G.genre === "shooter" ? null : "E", boss: "X", destroy: "B", collect: "C"}[L.goal];
    if (need && !count(need)) {
      const what = {E: "an exit (E)", X: "a boss (X)", B: "buildings (B)", C: "coins (C)"}[need];
      problem(n, "error", `Level ${n}'s goal is "${L.goal}", but its map has no ${what}.`, `Add ${what} to the map, or change the level's "goal".`);
    }
    if (count("X") && L.goal !== "boss" && L.goal !== "exit") problem(n, "note", `Level ${n} has a boss, but its goal is "${L.goal}", so the boss is optional.`, "");
    const D = count("D"), K = count("K");
    if (D && !K) problem(n, "error", `Level ${n} has locked doors (D) and no key (K) to open them.`, "Add a K somewhere the hero can reach before the door.");
    const wide = Math.max(...rows.map(r => r.length));
    if (G.genre !== "topdown" && wide < 30) problem(n, "note", `Level ${n} is only ${wide} tiles wide: it's over in a few seconds.`, "Make it 60 to 200 tiles wide for a proper level.");
    if (L.intro.length > 120) problem(n, "warn", `Level ${n}'s intro is ${L.intro.length} characters: only the first 3 lines show.`, "Keep the intro to one or two short sentences.");
    if (L.name.length > 32) problem(n, "note", `Level ${n}'s name is long, so it's drawn smaller.`, "");
    return !!P;
  }
  function spawnChecks(w) {
    const n = w.li + 1, p = w.player;
    const inWall = b => {
      for (let ty = Math.floor((b.y + 1) / TS); ty <= Math.floor((b.y + b.h - 1.001) / TS); ty++)
        for (let tx = Math.floor((b.x + 1) / TS); tx <= Math.floor((b.x + b.w - 1.001) / TS); tx++) if (solidAt(w, tx, ty)) return true;
      return false;
    };
    if (inWall(p)) {
      const tall = Math.ceil(p.h / TS), wide = Math.ceil(p.w / TS);
      problem(n, "error", `Level ${n}: the hero starts inside a wall. It's ${wide} tiles wide and ${tall} tall, and the start (P) doesn't have that much room.`, `Clear ${tall} tiles above the P and ${wide} across.`, at(cx(p), cy(p)));
    }
    const stuck = w.ents.filter(e => (e.k === "enemy" || e.k === "boss") && inWall(e));
    if (stuck.length) {
      const e = stuck[0];
      problem(n, "warn", `Level ${n}: ${stuck.length === 1 ? "an enemy starts" : stuck.length + " enemies start"} inside a wall (the first at column ${Math.floor(cx(e) / TS) + 1}, row ${Math.floor(cy(e) / TS) + 1}).`, "Give them an empty space, with room for their size.", at(cx(e), cy(e)));
    }
  }

  // ---------------------------------------------------------------- the robot

  const BLOCKS = new Set([T.SOLID, T.BUILD, T.DOOR, T.SPIKE, T.LIQUID]);
  function passable(w, i) { return !BLOCKS.has(w.tiles[i]); }
  function field(w, goals) {
    const d = new Uint16Array(w.w * w.h).fill(65535), q = new Int32Array(w.w * w.h);
    let head = 0, tail = 0;
    for (const g of goals) if (d[g] === 65535) { d[g] = 0; q[tail++] = g; }
    while (head < tail) {
      const i = q[head++], x = i % w.w, nd = d[i] + 1;
      const go = j => { if (d[j] === 65535 && passable(w, j)) { d[j] = nd; q[tail++] = j; } };
      if (x > 0) go(i - 1);
      if (x < w.w - 1) go(i + 1);
      if (i >= w.w) go(i - w.w);
      if (i < w.w * (w.h - 1)) go(i + w.w);
    }
    return d;
  }
  function cellOf(w, b) {
    const x = clamp(Math.floor(cx(b) / TS), 0, w.w - 1), y = clamp(Math.floor(cy(b) / TS), 0, w.h - 1);
    return y * w.w + x;
  }
  function targets(w) {
    const L = G.levels[w.li], out = [];
    const near = (tx, ty) => {  // the open cells next to a tile
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = tx + dx, y = ty + dy;
        if (x >= 0 && y >= 0 && x < w.w && y < w.h && passable(w, y * w.w + x)) out.push(y * w.w + x);
      }
    };
    const boss = w.ents.find(e => e.k === "boss");
    if (boss && (L.goal === "boss" || L.goal === "exit")) {
      const x0 = Math.floor(boss.x / TS), x1 = Math.floor((boss.x + boss.w - 1) / TS);
      const y0 = Math.floor(boss.y / TS) - (w.side ? 1 : 0), y1 = Math.floor((boss.y + boss.h - 1) / TS);
      for (let y = Math.max(0, y0); y <= Math.min(w.h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(w.w - 1, x1); x++) out.push(y * w.w + x);
      return out;
    }
    if (L.goal === "exit") { for (let i = 0; i < w.tiles.length; i++) if (w.tiles[i] === T.EXIT) out.push(i); }
    else if (L.goal === "destroy") { for (let i = 0; i < w.tiles.length; i++) if (w.tiles[i] === T.BUILD) near(i % w.w, Math.floor(i / w.w)); }
    else if (L.goal === "collect") { for (const e of w.ents) if (e.k === "item" && e.t === "C") out.push(cellOf(w, e)); }
    return out;
  }
  function plan(w, B) {  // the distance from every cell to what the robot is going for
    let goals = targets(w);
    B.goals = goals.length;
    if (!goals.length) { B.field = null; return; }
    let f = field(w, goals);
    const me = cellOf(w, w.player);
    if (f[me] === 65535) {  // walled off: go for a key, or a door if it has one
      const keys = w.ents.filter(e => e.k === "item" && itemDef(e.t) && itemDef(e.t).effect === "key").map(e => cellOf(w, e));
      const doors = [];
      for (let i = 0; i < w.tiles.length; i++) if (w.tiles[i] === T.DOOR) {
        const x = i % w.w, y = Math.floor(i / w.w);
        for (const j of [i - 1, i + 1, i - w.w, i + w.w]) if (j >= 0 && j < w.tiles.length && Math.abs((j % w.w) - x) <= 1 && passable(w, j)) doors.push(j);
      }
      const alt = w.keys > 0 && doors.length ? doors : keys.length ? keys : [];
      if (alt.length) f = field(w, alt);
    }
    B.field = f;
  }
  function dist(w, B) {
    if (!B.field) return 0;
    const i = cellOf(w, w.player);
    let d = B.field[i];
    if (d === 65535) {
      const x = i % w.w;
      for (const j of [i - 1, i + 1, i - w.w, i + w.w, i - w.w - 1, i - w.w + 1]) {
        if (j >= 0 && j < B.field.length && Math.abs((j % w.w) - x) <= 1) d = Math.min(d, B.field[j] + 1);
      }
    }
    return d >= 65535 ? 400 : d;
  }
  function danger(w) {
    const p = w.player, px = cx(p), py = cy(p);
    let v = 0;
    const near = (b, r) => { const d = Math.hypot(cx(b) - px, cy(b) - py); return d < r ? 1 - d / r : 0; };
    for (const s of w.shots) if (!s.mine) v += near(s, 40);
    for (const e of w.ents) {
      if (e.k === "boss" && e.active) v += near(e, 30 + e.w / 2) * 0.5;
      else if (e.k === "enemy" && e.active && G.enemies[e.t].damage > 0) v += near(e, 24 + e.w / 2) * (w.side && e.y > p.y + p.h - 4 ? 0.3 : 0.6);
    }
    return v;
  }
  function progress(w, B) {
    const L = G.levels[w.li], d = dist(w, B);
    if (L.goal === "survive") return w.t;
    if (L.goal === "destroy") return w.stats.blocks * 10 - d * 0.1;
    if (L.goal === "collect") return w.coins * 100 - d;
    if (G.genre === "shooter" && L.goal === "exit") return w.cam.x / TS + w.stats.bossHits * 100;
    return w.stats.bossHits * 100 - d;
  }
  function value(w0, s, B) {
    if (s.status === "clear") return 1e9 - s.t;
    let v = 0;
    v -= (s.stats.deaths - w0.stats.deaths) * 1e7;
    if (s.status === "dead") v += s.endT * 2000;  // if every way dies, put it off: the next look may find a way through
    v -= (s.stats.hurt - w0.stats.hurt) * 2e4;
    v += (s.stats.bossHits - w0.stats.bossHits) * 2e4;
    v += (s.stats.blocks - w0.stats.blocks) * 700;
    v += (s.coins - w0.coins) * 5000;
    v += (s.stats.doors - w0.stats.doors) * 9000 + (s.keys - w0.keys) * 8000;
    v += (s.stats.kills - w0.stats.kills) * 1500;
    v += Math.max(0, s.player.hp - w0.player.hp) * 3000;
    if (s.player.power > 0 && !w0.player.power) v += 2000;
    v -= dist(s, B) * B.dw;
    const i = cellOf(s, s.player);
    v += B.nw / (1 + B.visits[i]);
    v -= danger(s) * 900;
    return v;
  }
  function macros() {
    const a = G.player.attack, hits = a === "punch" || a === "sword" || a === "shoot";
    const m = (name, o) => Object.assign({name, l: 0, r: 0, u: 0, d: 0, j: 0, a: 0}, o);
    if (G.genre === "shooter") {
      return [m("stay", {}), m("up", {u: 1}), m("down", {d: 1}), m("left", {l: 1}), m("right", {r: 1}),
        m("up-left", {u: 1, l: 1}), m("up-right", {u: 1, r: 1}), m("down-left", {d: 1, l: 1}), m("down-right", {d: 1, r: 1})].map(x => (x.a = 1, x));
    }
    if (!SIDE(G.genre)) {
      return [m("stay", {}), m("up", {u: 1}), m("down", {d: 1}), m("left", {l: 1}), m("right", {r: 1}),
        m("up-left", {u: 1, l: 1}), m("up-right", {u: 1, r: 1}), m("down-left", {d: 1, l: 1}), m("down-right", {d: 1, r: 1})].map(x => (x.a = hits ? 1 : 0, x));
    }
    if (G.genre === "runner") {
      const list = [m("run", {}), m("jump", {j: 1}), m("hop", {j: 2})];
      if (G.player.double_jump) list.push(m("double jump", {j: 3}));
      if (hits) list.push(m("hit", {a: 1}), m("jump+hit", {j: 1, a: 1}));
      return list;
    }
    const list = [m("right", {r: 1}), m("right+jump", {r: 1, j: 1}), m("right+hop", {r: 1, j: 2}), m("left", {l: 1}), m("left+jump", {l: 1, j: 1}),
      m("left+hop", {l: 1, j: 2}), m("jump", {j: 1}), m("wait", {}), m("drop", {d: 1})];
    if (G.player.double_jump) list.push(m("right+double jump", {r: 1, j: 3}), m("left+double jump", {l: 1, j: 3}));
    if (hits) list.push(m("hit", {a: 1}), m("right+hit", {r: 1, a: 1}), m("left+hit", {l: 1, a: 1}), m("right+jump+hit", {r: 1, j: 1, a: 1}), m("left+jump+hit", {l: 1, j: 1, a: 1}));
    return list;
  }
  // j: 1 jump and hold, 2 a short hop, 0 let go. A new jump needs the key let go first, but only if it's held on the ground:
  // in the air, holding on keeps the jump going (letting go for a frame would cut it short).
  function inputAt(m, t, held, ground) {
    const from = held && ground ? 1 : 0;
    const j = m.j === 1 ? t >= from : m.j === 2 ? t >= from && t < from + 8 : m.j === 3 ? t >= from && (t < from + 10 || t >= from + 12) : false;
    return {l: !!m.l, r: !!m.r, u: !!m.u, d: !!m.d, j, a: !!m.a};
  }
  function rollout(w, seq, B) {  // play a copy of the world ahead with these moves and see how it turns out
    const s = structuredClone(w);
    s.sim = true;
    let t = 0;
    for (const [m, n] of seq) {
      const held = s.prev.j, ground = s.player.on;
      for (let k = 0; k < n && s.status === "play"; k++, t++) { s.input = inputAt(m, k, held, ground); stepWorld(s); }
    }
    const last = seq[seq.length - 1][0];
    for (let k = 0; k < 45 && s.side && s.status === "play" && !s.player.on; k++, t++) { s.input = inputAt(last, 99, true, false); stepWorld(s); }
    s.endT = t;
    B.sim += t;
    return s;
  }
  // The moves it weighs each time: every macro held on, the same jump a little later (so it waits for the edge
  // instead of jumping too soon), and a jump that stops moving in the air (to land on something small).
  function candidates(B) {
    if (B.T) return B.T;
    const H = 32, list = B.M.map(m => [[m, H]]);
    for (const m of B.M) {
      if (!m.j) continue;
      const base = B.M.find(b => !b.j && b.l === m.l && b.r === m.r && b.u === m.u && b.d === m.d && b.a === m.a);
      if (base) for (const n of [6, 12, 18, 24]) list.push([[base, n], [m, H]]);
      if (m.l || m.r) {
        const coast = Object.assign({}, m, {name: m.name + ", then stop", l: 0, r: 0, j: m.j === 1 ? 1 : 0});
        for (const n of [8, 16]) list.push([[m, n], [coast, H - n]]);
      }
    }
    return (B.T = list);
  }
  function decide(w, B) {
    plan(w, B);
    let best = null, bestV = -Infinity;
    const tries = candidates(B).slice();
    if (B.explore) for (const m of B.M) tries.push([[m, 64]]);
    if (B.explore) for (let i = 0; i < 18; i++) tries.push([[B.M[Math.floor(B.rng() * B.M.length)], 24], [B.M[Math.floor(B.rng() * B.M.length)], 44]]);
    for (const seq of tries) {
      let v;
      try { v = value(w, rollout(w, seq, B), B); } catch (err) { noteError(err.message, err.stack); v = -Infinity; }
      if (seq[0][0] === B.last) v += 60;
      v += B.rng() * 5;
      if (v > bestV) { bestV = v; best = seq; }
    }
    B.seq = best || [[B.M[0], 8]];
    B.last = B.seq[0][0];
    B.held = w.prev.j; B.ground = w.player.on;
    B.k = 0;
    B.left = B.explore ? 12 : 8;
  }
  function rng(seed) {
    let a = seed | 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ---------------------------------------------------------------- playing one level

  function levelRun(li, score) {
    const L = G.levels[li], n = li + 1;
    const w = makeWorld(li, {score, lives: G.player.lives});
    spawnChecks(w);
    const B = {M: macros(), visits: new Uint16Array(w.w * w.h), field: null, explore: false, rng: rng(li * 7919 + 17),
      best: -Infinity, bestT: 0, left: 0, seq: null, k: 0, last: null, sim: 0, dw: 100, nw: 300, goals: 0};
    const rec = {n, name: L.name, goal: L.goal, result: "", beaten: false, seconds: 0, timeLimit: L.time || 0, deaths: 0, deathsAt: [],
      hurt: 0, kills: 0, coins: [0, w.coinsTotal], blocks: [0, w.stats.blocksTotal], destroyed: 0, boss: null, feel: "", stuckAt: null};
    const bossE = w.ents.find(e => e.k === "boss");
    if (bossE) rec.boss = {name: bossFor(li).name, hp: bossE.maxhp, hits: 0, seconds: null, appeared: false};
    const cap = 60 * Math.max(180, (L.time || 0) * 1.5 + 20);
    let inWall = 0, crash = 0, shotStart = false, shotBoss = false, deathShots = 0, lastDeaths = 0, bossSince = 0, warnedCrowd = false;
    const state = {w, B, rec, done: false};
    state.step = (frames = 90) => {
      for (let f = 0; f < frames && !state.done; f++) {
        WHEN = `the playtest, level ${n}, ${clock(w.t)} in`;
        if (w.status === "play") {
          if (B.left <= 0) decide(w, B);
          if (B.k >= B.seq[0][1] && B.seq.length > 1) { B.seq = B.seq.slice(1); B.k = 0; B.held = w.prev.j; B.ground = w.player.on; }
          w.input = inputAt(B.seq[0][0], B.k, B.held, B.ground);
          B.k++; B.left--;
        } else w.input = blank();
        try { stepWorld(w); crash = 0; } catch (err) {
          noteError(err.message, err.stack);
          if (++crash > 3) { rec.result = "crashed"; problem(n, "error", `The game crashed while playing level ${n}: ${err.message}`, "Fix the code the error points to."); state.done = true; break; }
        }
        react(w); stepView();
        const p = w.player;
        if (!shotStart && w.t >= 40) { shotStart = true; drawWorld(w); shot(`level-${n}-start`, `Level ${n}: ${L.name}, the start`); }
        if (w.t % 4 === 0) { const i = cellOf(w, p); if (B.visits[i] < 65000) B.visits[i]++; }
        if (!isFinite(p.x) || !isFinite(p.y) || !isFinite(p.vx) || !isFinite(p.vy)) {
          problem(n, "error", `Level ${n}: the hero's position broke (it became "not a number") at ${clock(w.t)}.`, "Check any custom code that moves the hero.");
          rec.result = "crashed"; state.done = true; break;
        }
        if (w.status === "play" && !p.inv && (() => {
          for (let ty = Math.floor((p.y + 3) / TS); ty <= Math.floor((p.y + p.h - 3.001) / TS); ty++)
            for (let tx = Math.floor((p.x + 3) / TS); tx <= Math.floor((p.x + p.w - 3.001) / TS); tx++) if (tx >= 0 && tx < w.w && solidAt(w, tx, ty)) return true;
          return false;
        })()) {
          if (++inWall === 20) problem(n, "error", `Level ${n}: the hero got stuck inside a wall at column ${Math.floor(cx(p) / TS) + 1}, row ${Math.floor(cy(p) / TS) + 1}.`, "Something pushed the hero into a solid tile there: give that spot more room.", at(cx(p), cy(p)));
        } else inWall = 0;
        if (!warnedCrowd && (w.ents.length > 400 || w.shots.length > 300)) {
          warnedCrowd = true;
          problem(n, "warn", `Level ${n} piles up ${w.ents.length} things and ${w.shots.length} shots at once, which can slow phones down.`, "Use fewer enemies that shoot, or make them shoot less often.");
        }
        const boss = w.ents.find(e => e.k === "boss");
        if (rec.boss && boss && boss.active && !rec.boss.appeared) { rec.boss.appeared = true; bossSince = w.t; }
        if (rec.boss && boss && boss.active && !shotBoss && w.t - bossSince > 90) { shotBoss = true; drawWorld(w); shot(`level-${n}-boss`, `Level ${n}: fighting ${rec.boss.name}`); }
        if (rec.boss && boss) rec.boss.hits = w.stats.bossHits;
        if (rec.boss && !boss && rec.boss.seconds === null && w.bossDown) rec.boss.seconds = Math.round((w.t - bossSince) / 6) / 10;
        if (w.stats.deaths > lastDeaths) {
          lastDeaths = w.stats.deaths;
          const d = w.stats.lastDeath;
          rec.deathsAt.push(d);
          if (deathShots < 2) { deathShots++; drawWorld(w); shot(`level-${n}-death-${deathShots}`, `Level ${n}: died (${d.cause}) at ${clock(w.t)}`); }
        }
        if (w.status === "play") {
          const pr = progress(w, B);
          if (pr > B.best + 0.5) { B.best = pr; B.bestT = w.t; if (B.explore) { B.explore = false; B.dw = 100; B.nw = 300; } }
          else if (!B.explore && w.t - B.bestT > 300) { B.explore = true; B.dw = 15; B.nw = 6000; }
          if (w.t - B.bestT > 3000) {
            rec.result = "stuck";
            rec.stuckAt = at(cx(p), cy(p));
            drawWorld(w); shot(`level-${n}-stuck`, `Level ${n}: the robot got stuck here`, true);
            problem(n, "error", `Level ${n}: the robot got stuck at column ${rec.stuckAt.x + 1}, row ${rec.stuckAt.y + 1} and couldn't get any further in 50 seconds.`,
              "Look at the stuck picture: a gap too wide, a wall too high, or no way past. Change the map there.", rec.stuckAt);
            state.done = true; break;
          }
        }
        if (w.status === "clear") { rec.result = "beaten"; rec.beaten = true; state.done = true; drawWorld(w); shot(`level-${n}-end`, `Level ${n}: cleared at ${clock(w.t)}`); break; }
        if (w.status === "over") {
          rec.result = "game over"; state.done = true;
          drawWorld(w); shot(`level-${n}-over`, `Level ${n}: game over at ${clock(w.t)}`, true);
          break;
        }
        if (w.t > cap) {
          rec.result = "too long"; state.done = true;
          drawWorld(w); shot(`level-${n}-timeout`, `Level ${n}: still going after ${clock(w.t)}`, true);
          problem(n, "error", `Level ${n}: the robot played for ${clock(w.t)} and didn't finish it.`, "The goal may be out of reach, or the level is very long.", at(cx(p), cy(p)));
          break;
        }
      }
      if (state.done) finish();
    };
    function finish() {
      const p = w.player;
      R.simFrames += B.sim;
      rec.seconds = Math.round(w.t / 6) / 10;
      rec.deaths = w.stats.deaths; rec.hurt = w.stats.hurt; rec.kills = w.stats.kills;
      rec.coins[0] = w.coins; rec.blocks[0] = w.stats.blocks; rec.destroyed = goalShare(w);
      rec.score = w.score;
      rec.feel = !rec.beaten ? "not beaten" : rec.deaths >= 2 ? "hard" : rec.deaths === 1 || rec.hurt >= 3 ? "fair" : "easy";
      if (w.stats.fell) problem(n, "note", `Level ${n}: ${w.stats.fell} ${w.stats.fell === 1 ? "enemy" : "enemies"} fell off the map (they were probably put over a gap).`, "Move them onto solid ground, unless that's the joke.");
      if (w.stats.bossFell) problem(n, "warn", `Level ${n}: the boss fell off the map ${w.stats.bossFell} times and was put back.`, "Give the boss solid ground all around where it fights.");
      if (rec.result === "game over") {
        const d = rec.deathsAt[rec.deathsAt.length - 1] || {};
        problem(n, "error", `Level ${n}: the robot lost all its lives and couldn't beat it. Last death: ${d.cause || "?"} at column ${(d.x || 0) + 1}, row ${(d.y || 0) + 1}.`,
          "If the robot can't beat it, most people can't either: make that part easier (fewer enemies, a smaller gap, more hearts).", {x: d.x, y: d.y});
      }
      if (rec.beaten) {
        if (rec.deaths >= 3) problem(n, "warn", `Level ${n} is hard: the robot died ${rec.deaths} times to beat it (${rec.deathsAt.map(d => d.cause).slice(0, 3).join(", ")}).`, "It sees the future, so people will die more: make the worst part easier.");
        if (rec.seconds < 8 && G.genre !== "topdown") problem(n, "note", `Level ${n} was beaten in ${rec.seconds} seconds.`, "Make it longer if it should be a full level.");
        if (L.time && L.goal !== "survive" && w.timeLeft < L.time * 0.12) problem(n, "warn", `Level ${n}: the robot finished with only ${Math.ceil(w.timeLeft)} seconds left on the clock.`, `People are slower than the robot: give it more time (now ${L.time}).`);
        if (rec.boss && rec.boss.seconds !== null && rec.boss.seconds < 4) problem(n, "note", `Level ${n}: ${rec.boss.name} went down in ${rec.boss.seconds} seconds.`, "Give the boss more \"hp\" if it should be a real fight.");
      }
      if (rec.boss && !rec.boss.appeared && (L.goal === "boss" || L.goal === "exit")) problem(n, "warn", `Level ${n}: ${rec.boss.name} never showed up while the robot played.`, "Put the boss (X) where the hero will pass.");
      if (rec.boss && rec.boss.appeared && !rec.boss.hits && rec.result !== "beaten") problem(n, "warn", `Level ${n}: the robot couldn't hurt ${rec.boss.name} once.`, G.player.attack === "none" ? "The hero has no attack (\"attack\": \"none\"): give it one." : "Make sure the hero can reach the boss: not too high, not behind a wall.");
      if (L.goal === "collect" && rec.beaten === false && w.coinsTotal) problem(n, "note", `Level ${n}: the robot got ${w.coins} of ${w.coinsTotal} coins.`, "");
      if (p) rec.end = at(cx(p), cy(p));
    }
    return state;
  }

  // ---------------------------------------------------------------- the whole test

  function titleShot() {
    TOUCH.on = false; Game.t = 60; Game.mode = "title";
    try { renderTitle(); shot("title", "The title screen"); } catch (err) { noteError(err.message, err.stack); }
  }
  function textChecks() {
    if (G.title.length > 34) problem(null, "note", `The title is ${G.title.length} characters, so it's drawn smaller.`, "");
    if (G.boss && G.boss.says.length > 50) problem(null, "note", "The boss's line is long, so it's drawn small.", "Keep \"says\" under 40 characters.");
    for (const [i, e] of G.enemies.entries()) if (Studio.behaviors[e.behavior] === undefined && !["walk", "patrol", "chase", "hop", "fly", "turret", "wander", "straight", "sine", "dive"].includes(e.behavior)) {
      problem(null, "warn", `Enemy ${i + 1} (${e.name}) has the behavior "${e.behavior}", which doesn't exist, so it just walks.`, "Use walk, chase, hop, fly, turret or wander (sine, straight or dive in a shooter), or write it in custom.js.");
    }
    const want = new Set([G.player.sprite, ...G.enemies.map(e => e.sprite), ...G.items.map(e => e.sprite), G.boss && G.boss.sprite, ...G.levels.map(l => l.boss && l.boss.sprite)].filter(Boolean));
    for (const s of want) if (!IMAGES[s] || !IMAGES[s].naturalWidth) problem(null, "error", `The picture "${s}" is missing, so an emoji or a blob shows instead.`, "Put it in the art folder and build again.");
  }
  function run() {
    Sound.muted = true;
    WHEN = "the playtest";
    if (!G.levels.length) { problem(null, "error", "The game has no levels.", "Add a level to \"levels\"."); R.done = true; save(); return; }
    titleShot();
    textChecks();
    const list = only ? [only - 1] : G.levels.map((_, i) => i);
    let k = 0, score = 0, cur = null;
    const tick = () => {
      try {
        if (!cur) {
          while (k < list.length && !staticChecks(list[k])) {
            R.levels.push({n: list[k] + 1, name: G.levels[list[k]].name, goal: G.levels[list[k]].goal, result: "not played", beaten: false});
            k++;
          }
          if (k >= list.length) return end();
          cur = levelRun(list[k], score);
        }
        cur.step();
        if (cur.done) {
          R.levels.push(cur.rec);
          score = cur.rec.score || score;
          cur = null; k++;
          save();
        }
      } catch (err) {
        noteError(err.message, err.stack);
        problem(null, "error", `The playtest itself hit an error: ${err.message}`, "");
        return end();
      }
      setTimeout(tick, 0);
    };
    const end = () => {
      if (R.levels.length && R.levels.every(l => l.beaten) && !only) {
        Game.world = Game.world || makeWorld(G.levels.length - 1);
        Game.world.score = score; Game.mode = "win"; Game.t = 30; Game.timer = 100; Game.newBest = true;
        try { renderWin(); shot("win", "The ending", true); } catch (err) { noteError(err.message, err.stack); }
      }
      sheet();
      R.done = true;
      save();
      ctx.save(); ctx.setTransform(RES, 0, 0, RES, 0, 0); shade(0.6);
      text("Playtest done", W / 2, H / 2, 20, "#fff", "center"); ctx.restore();
    };
    save();
    setTimeout(tick, 0);
  }
  // ---------------------------------------------------------------- watching it play (gamekit.py play --watch)

  function watch() {
    LIVE = true;
    TOUCH.on = false;
    const first = only ? only - 1 : 0, last = only ? only - 1 : G.levels.length - 1;
    let li = first, cur = null, shown = null, score = 0, beaten = 0, played = 0, card = null, wait = 0, done = false, acc = 0, before = 0;
    const back = () => location.replace(location.href.split("#")[0]);
    window.addEventListener("keydown", back);
    window.addEventListener("pointerdown", back);
    function next() {
      while (li <= last && !staticChecks(li)) li++;
      if (li > last) {
        done = true;
        if (played && beaten === played && !only) {
          Game.world = shown || makeWorld(last); Game.world.score = score; Game.mode = "win"; Game.t = 30; Game.newBest = false;
        } else card = [beaten === played ? "The robot beat it!" : "The robot didn't make it", [`It beat ${beaten} of ${played} level${played === 1 ? "" : "s"}.`, "The playtest says what went wrong."]];
        return;
      }
      cur = levelRun(li, score);
      shown = cur.w;
      card = [`Level ${li + 1}: ${G.levels[li].name}`, introLines(G.levels[li])];
      wait = 100;
    }
    function tick() {
      if (done) { Game.t++; return; }
      if (wait > 0) { if (--wait === 0) card = null; return; }
      if (!cur) return next();
      cur.step(1);
      if (cur.done) {
        played++;
        if (cur.rec.beaten) beaten++;
        score = cur.rec.score || score;
        const r = cur.rec;
        card = [r.beaten ? "Level clear!" : r.result === "stuck" ? "The robot got stuck" : "Game over",
          [`${r.seconds} seconds, ${r.deaths} death${r.deaths === 1 ? "" : "s"}`, `Score: ${score}`]];
        cur = null; li++; wait = 140;
      }
    }
    function frameW(now) {
      acc = Math.min(acc + (before ? now - before : 1000 / 60), 200);
      before = now;
      while (acc >= 1000 / 60) { acc -= 1000 / 60; tick(); }
      if (done && Game.mode === "win") renderWin();
      else {
        if (shown) drawWorld(shown);
        if (card) renderCard(card[0], card[1]);
      }
      ctx.save(); ctx.setTransform(RES, 0, 0, RES, 0, 0);
      ctx.fillStyle = "rgba(10,10,25,0.6)"; roundRect(W / 2 - 128, 34, 256, 15, 7.5); ctx.fill();
      text("The playtester is playing · press any key to play it yourself", W / 2, 44.5, 7.5, "#fff", "center", {weight: "normal"});
      ctx.restore();
      requestAnimationFrame(frameW);
    }
    next();
    requestAnimationFrame(frameW);
  }

  return {run, watch, report: R};
})();
Studio.playtest = Playtest;

})();
