---
name: share-game
description: "Get a link to your game that you can send to your friends, so they can play it on their phone or computer: it packs the game up and walks you through putting it online free (itch.io, Netlify Drop or Cloudflare Drop). Nothing is uploaded until you say so. Use for /share-game, \"share my game\", \"send my game to my friends\", \"get a link to my game\", \"put my game online\", \"publish my game\", \"play it on my phone\"."
argument-hint: "[where: itch.io, Netlify or Cloudflare, if they know]"
---

# /share-game

A link they can send to their friends, so anyone can play the game on a phone or a computer. The whole
game is one file, so putting it online is a drag and a drop: this skill packs it up, says which free
site to use, and walks them through it.

## The tool

```bash
python3 "${CLAUDE_SKILL_DIR}/../build-game/gamekit.py" share
```

If that path doesn't work, it's `~/.claude/skills/build-game/gamekit.py` (on Windows, `python`). It
works on the game they used last (`--game "Name"` for another).

## 1. Ready to share?

If the game changed since its last playtest (`gamekit.py status` says), playtest it first: read
`${CLAUDE_SKILL_DIR}/../playtest/SKILL.md`. A link is the first thing their friends see.

## 2. Pack it up

`gamekit.py share` rebuilds the game and makes two things:

- `ZIP`: `share/<name>.zip`, with `index.html` inside. This is what gets uploaded.
- `FILE`: `index.html`, the whole game in one file. It opens in any browser, offline too.

Open the folder for them (on a Mac, `open "<the game's share folder>"`), so they can drag the file.

## 3. Pick a site

All three are free. Recommend one, and say why in a line:

| Site | Best for | How |
| --- | --- | --- |
| **itch.io** (recommended) | A real game page that stays up, made for games. Needs a free account. | [itch.io/game/new](https://itch.io/game/new): give it a title, set the kind of game to **HTML**, upload the zip, and tick the box that says it will be **played in the browser**. In the embed options: **Embed in page** at **960 by 540**, and tick **Mobile friendly** and the **fullscreen button**. A new page starts private: **Save & view page** to try it, then set it to **Public**. The page's address is the link. |
| **Cloudflare Drop** | A link right now, no account: to try it on their own phone, or for a quick game night. | [cloudflare.com/drop](https://www.cloudflare.com/drop/): drag the zip onto the page. The link works for 60 minutes; **Claim** it with a Cloudflare account to keep it. |
| **Netlify Drop** | A plain link that stays up, if they already use Netlify. | [app.netlify.com/drop](https://app.netlify.com/drop): drag the zip onto the page. Until they sign in (or sign up free) to claim it, the link has a password, so friends can't open it yet. |

These pages change: if what they see doesn't match, look at the page with them and go by what it says.

## 4. Put it online

They do the upload: it's their account and their game. Walk them through it one step at a time. If
they'd like you to do the clicking in their browser, you can: they sign in themselves (never type a
password, and never make an account for them), and ask before anything that uploads or publishes:
**"Upload Dino Rampage to itch.io and make the page public?"** Nothing goes online until they say yes.

## 5. The link

Once it's up, open the link and check the game starts. Then hand them the link, with a line they can
send with it: "I made a game. Can you beat the Mecha-Mayor? <link>". On a phone it plays with buttons
on the screen.

To update it later: change the game, `gamekit.py share` again, and upload the new zip in the same place
(on itch.io, replace the file on the game's edit page; on Netlify, drop it on the site's deploys page).

## The fine print

- **The game has to be theirs to share:** their own idea, their own drawings, and nothing copied from
  a real game, film or brand. Music and sounds are made by the game itself, so those are fine.
- **People in it:** a photo of someone in a game that goes online needs their OK (and a parent's OK for
  a child).
