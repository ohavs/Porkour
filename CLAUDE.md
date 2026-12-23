# Porkour — CLAUDE.md (living doc)

> Update at every milestone and **before** telling the user they can `/clear`. Keep it short: status + decisions + next.

## The game (design = `GDD.md`, still evolving — user: "a very initial idea that needs developing")
Browser game, online co-op for up to 4 players: **4 equal pigs** (fart / sprint-ram / mud wallow, stand on 2 legs, grab & throw,
ragdoll) rob and wreck a farm while **farmer Bob** goes about his daily routine. Spotted → he grabs you (or slaps you) → cage → BBQ;
teammates bash him (only strong hits count) or free you. Day/night clock, wolves at night. ~10-min rounds, several farms,
missions (steal / wreck / pranks), coins + XP → shop later. Inspirations: Untitled Goose Game, Burglin' Gnomes, Hello Neighbor,
Dead by Daylight, Party Animals.

## Working with the user
- **Every reply in Hebrew** (code / paths / UI names stay English). This file is English. User has no game-dev experience.
- **Save tokens**: short answers. At the end of every stage: commit + push, update this file, and say explicitly
  whether it is safe to `/clear`.
- **Pending checks (user 2026-11-13)**: the user `/clear`s and forgets. EVERY final reply of an update ends with the full
  list from "Pending user checks" below (in Hebrew), until the user reports on an item → then remove it from the list.
- **Work autonomously** — the user downloads things only when at a PC; do everything possible without them.
- **Finish to the end (user 2026-12-15, angry)**: never do half a job and stop / ask "shall I do the rest?". A list the
  user approved is done ALL of it, then the next one, non-stop; report what's still open as unfinished work only when
  it truly needs the user. Things that need the user wait for the very end (user's call).
  **RULE #1 (user 2026-12-15, said twice, angry): a task that was started is finished IN THE SAME RUN, to the very
  end — every item of it, without breaking the sequence in the middle. Asking questions is allowed (a new task, a
  choice of taste); stopping halfway through a started task / list is not. Between one task and the next there is the
  agreed break (commit + push + CLAUDE.md + "safe to /clear"), but inside a task: no stops, no "shall I go on?".**
- **Performance first (user 2026-11-19)**: "it must run smooth and never get stuck". Measure what new content costs
  (`perf.cjs`-style: triangles, `height()` µs, nav build ms); "Auto" graphics measures the real FPS while playing and
  steps the preset down (`Game.autoTune`, settings "⚡ Test my PC" = measure again).
- **Languages: English + Spanish + Hebrew (s34), full support, forever.** Every new UI string goes through `t()` (`web/src/i18n.ts`)
  with an `en`, an `es` AND a `he` entry (`i18nHe.ts`, natural Israeli Hebrew, masculine singular imperative) in the same
  change (`es` / `HE` are typed `Record<Key, string>`, so a missing entry fails `tsc`). **RTL**: `setLang` sets `<html dir>`;
  CSS uses logical properties only (`margin-inline-start`, `padding-inline-end`, `text-align: start` — never left / right for
  text spacing); corner panels mirror in `index.html` (`html[dir=rtl] …` block: party / play box / clock / missions / status /
  buttons / help / admin swap sides); key sequences that must stay LTR (WASD) go in `<span class="kseq">`; Latin-only inputs
  (codes, server) get `dir="ltr"`, free text `dir="auto"`; "▸" arrows use `isRtl()`. Hebrew title glyphs = Secular One
  (OFL, `public/fonts/TitleHe.ttf`, Hebrew-only subset, same `Title` family via `unicode-range`); the body font (Fredoka)
  has Hebrew. Canvas text in the world (the cage's BBQ sign) goes through `t()` too (`sign.bbq`).
- **GitHub: Claude handles it** (user 2026-11-12): push the session branch, open the PR (GitHub MCP), merge it when it is ready,
  watch Pages. If something is needed from the user (permissions, settings), write exact steps.
- **Sounds: real recordings only** (user: "Claude always uses the same sounds, you can hear it"). No Kenney audio, no synthesized
  placeholders. Sources = open-source games on GitHub (see Assets). Missing ones → listed in `web/sfx_user/README.md` for the user.
- **Less text on screen (user 2026-11-17)**: "too much text, every item comes with explanations". Show, don't tell:
  prompts = key/mouse icon + action icon (`game/icons.ts` `IC`, `kc()`), status = icon badges, events = icon pops over
  the actor (`hud.emote(actor, icon)`), toasts only for coins / prank done / danger / round beats (one short line +
  icon, never a subtitle). New features get an icon or a world cue, not a hint sentence.
- **Owner account (user 2026-11-18)**: the user's Google account (only its e-mail's SHA-256 is in the code: `OWNER_HASH` in
  `net/auth.ts` + `OWNER_HASHES` in server.js — the repo is public, never write the e-mail) = all coins + level 99
  (`ownerPerks`), and the admin panel's 👑 tab: players online (server op `users`) → give coins / levels (`gift`) or the
  admin mode (`grant`, kept in that browser's localStorage). **Admin mode = the owner + whoever the owner granted it to**
  (`canAdmin()`; localhost test builds too). Accounts with the admin mode for good (s56): `ADMIN_HASHES` in `net/auth.ts` +
  `hub.js` (SHA-256 only, same list in both; no tester code needed, no 👑 tab).
- **Few HUD buttons (user 2026-11-19)**: top-right = first person (👁) + **full screen (back, user s26)** + settings;
  sound on/off and controls live in the settings menu (keys M / H still work). Lobby top bar: full screen + settings.
  Keep new toggles in settings.
- **Universal icons (user 2026-11-19)**: "universal, familiar icons are what catches the eye" — `game/uiIcons.ts` `ui(name, px)`
  (play, gear, gamepad, shirt, wrench, home, exit door, link, speaker / muted, note, mouse, globe, monitor, cart, people,
  back, retry, plus, check…; fat fill + ink outline) on every menu button; on / off = switches (`sw`), not words; graphics
  presets = 1–4 red gems (`bars()`; bars looked like Wi-Fi). **Pause menu (s24)** = a rail of big icon tiles (▶ resume ·
  ⚙ settings · 🎮 controls page · 👕 wardrobe · 🔧 admin · 🔗 invite · 🏠 main menu / leave / end game → "are you sure" ✓ / ✕)
  + the page; `#menu` z 11 (over the lobby screen). Fonts (user s29): no bold body font (it smeared) — `font-synthesis: none`, key caps in system bold.
- **Game-like design (user 2026-11-18)**: "get rid of the basic look" — wood cards (brown gradient, ink border, gold inner
  line, drop shadow), chunky cream buttons that press down, icon tiles with one or two words (full sentence in the
  tooltip). Use it for every new screen.
- **Every held / used thing shows what it does (user 2026-11-18)**: a prompt for its action (LMB use, R pour, the place it
  goes `HANDS.destIcon`), and every mission line shows how to do its next step as icons (`Round.mHow`, chains:
  `Chain.stepIcons`).
- **Story vs Modes (user 2026-11-18)**: story = stages 1–5 (farm 1..5, unlocked by winning the one before
  `SETTINGS.story`, harder each stage: `STAGE` quota × / Bob wary from stage 4); the chain farms (cannabis, beer) are
  separate "Modes" in the farm picker. **Saves (user 2026-11-18)**: 5 story save slots at the host (solo too:
  `game/saves.ts`, in settings): 💾 chip above the farm card → saves card (load / new game / start over / delete; each
  slot shows its stages, stars, who played, date); a won stage goes into the save in use; results "Next stage ▶" (in a
  room: the whole room reloads onto it); the room shows the host's save label to the players (server `room.save`).
- **Early access (user 2026-11-25)**: the game opens only with a tester code (`net/access.ts` + `game/gate.ts`, before
  anything loads) — or the owner's Google account / an admin grant; the server refuses online play without one
  (`server.js` `ACCESS`, error `access` + close 4003; env `EARLY_ACCESS=0` = open). 12 personal codes `XXXX-XXXX-XXXX`
  (#1 = the owner's); only SHA-256 fingerprints are in the repo (salt `porkour-early-access:`), the plaintext codes went
  to the user in chat (never commit them). Testers get `https://ohavs.github.io/Porkour/?code=…` → remembered in that
  browser, wiped from the address bar. Take one back = delete its line in BOTH lists (`npm test` checks they match);
  more codes = generate + add both. Owner panel 👑 shows `#n` per player. **Block / restore a code from the game (s54,
  owner only)**: admin 👑 → "Tester codes" = 12 tiles (🔑 on / ⛔ blocked, 👤 = how many play with it now, names in the
  tooltip), click = block (whoever plays with it is kicked at once → lock card "This code was turned off") / click again =
  give it back (their browser still has the code: they're straight back in). Server ops `codes` / `code` (hub.js), kept in
  the store as `cfg:revoked` (Cloudflare: the Durable Object storage, survives restarts). Test: `npm test` (`test: 'owner'`
  = a fake owner account with TEST_ACCOUNTS). `EARLY_ACCESS = false` + the env var = public.
  Not real security (public repo / static site): a "velvet rope" for friends; a real lock = private repo + private host.
- Admin mode (user request): `` ` `` key / menu button / `?admin=1` — keep it updated with test switches for new features.
  **Tabs (s17, user: "simplify it")**: Me (powers: fly, ghost = Bob / dog / animals / wolves / traps ignore me (`ignored(p)` in
  ctx.ts), teleports) · Players (per pig: jail = sky cell `world/jail.ts`, freeze, launch, knock, bring, go to, ghost) · Bob ·
  World · Farm (this farm's / mode's buttons) · Items. New test switches go into the matching tab. Host / solo only.
  **First person (s19: default in the chain modes, user)**: U (s50; was V) / the 👁 HUD button / gamepad View switch freely
  (`Game.toggleView`, `ADMIN.fp`; `?fp=1` / `?fp=0` force it); `fpNow()` = off while ragdolled / carried / out. Camera
  in the pig's head (`CamRig.updateFP`), my pig hidden, `PigInput.face` (top bit of the reach byte) = the body turns
  with the camera. `game/fpHands.ts` = FPS-style pink arms + hooves (camera children, drawn on top): trot on four legs,
  T-rex standing, jab, wind-up, hoof to mouth; standing they REACH (two-bone IK + rubber-hose stretch) for the real
  thing: `Pig.handAt` (world) = a hoof each side of what it holds, the crank knob / lever / bolt, a touch. Aim in first
  person: holding something and looking past it (sky / far) = it stays ~0.8 m in front of the eyes (+ wheel).
- Quality bar: "not embarrassing next to popular Steam games" — use many free technologies / assets; no "AI slop" look.
- Look (user feedback): **cartoon, not realistic**; pigs **round, fat, long**; animals must not look like Roblox; the level =
  **one fenced farm compound**. Standing on 2 legs must be worth it and wobbly. **Animals + characters as goofy / ragdolly as
  possible** (user 2026-11-13): big heads, googly eyes, floppy ragdolls. Buildings / props may be colourful and from any pack.
- Claude CAN run the game here: `cd web && npx vite build && npx vite preview --port 4173`, then headless Chromium via Playwright
  (`--use-angle=swiftshader`, `?auto=1&q=low`; software GL ≈ 10 fps so the sim runs slower than real time — wait on
  `window.__G.time`, not wall time). Test hooks: `window.__game` (`scripted` input override, `cam`, `local`, `pigs`, `farmer`,
  `daynight`, `adminAction(...)`, `mode` 'lobby' | 'play', `stage`), `window.__G`, `window.__ADMIN`, `window.__HANDS`, `window.__raycast`, `window.__wardrobe`, `__online`, `__lobby`, `__lobbyUI`.
  URL: `?gate=1` (show the early-access gate on localhost too), `?server=a,b` (server list = fallback order), `?auto=1` (skips the lobby: straight into a round), `?hour=21.5`, `?bob=0`, `?admin=1`, `?draw=0` (no drawing: many browsers), `?pre=0` (no shader precompile).
  Online tests: `cd server && npm test` (protocol + early access); `EARLY_ACCESS=0 DEBUG=1 PORT=8080 node server.js` + two Playwright contexts
  (host: `#tOnline` → `[data-a=create]` (force) → wait `__lobby.inRoom`; player opens `?room=CODE`; host clicks `#lPlay` = start). Software GL is
  very slow with 2 pages (first frame compiles shaders for a minute+): use small viewports and generous timeouts.

## Tech (`web/`)
- TypeScript + Vite 6, **three 0.170**, **Rapier 0.14** (`@dimforge/rapier3d-compat`, gravity −20, fixed 60 Hz + render
  interpolation via `Synced`), **postprocessing 6.36** (ink outline → bloom / hue / NEUTRAL tone map / vignette → SMAA). N8AO installed, unused.
- Characters are procedural (pig, Bob, all animals) in one cel-shaded style; packs only for buildings / props / hats.
- **Real physics (M4.5)**: `core/ragdoll.ts` = active ragdoll: torso = the character's own locomotion body; head + limbs =
  rigid bodies on spherical joints, **switched off while in control** (animation drives the visual, zero cost) and woken
  in the current pose when limp (`Tone`: ragdoll / carried / dragged): they collide, flop, flail with muscle tone + soft
  limits; visuals slerp each part to its physical rotation (`rel`). Pig (`pigBody.ts`: head + 4 legs), Bob (head, 2 arms,
  2 legs; knock-down = torso unlocks and falls, belly = trampoline), critters (`animalLimbs` measured from the rig).
  `core/grip.ts` = invisible hand body + spherical joint at the grabbed point + force-limited motor (lift / drag limits →
  light things dangle, heavy ones drag, snagged ones slip): pig snout / hooves (wind-up + swing throw), Bob's hands and wolf
  jaws hold pigs by the `SCRUFF`. Snapshots carry part rotations (3 numbers / part) + hand position. Per entity: any count of numbers (u16 count + a 32-bit change mask per 32; s26 — the old 64-number limit was passed by the furnished buildings' state and scrambled every snapshot) and ≤ 32 strings. **A synced entity's `body` field must be its Rapier body** (s20's mines had a mesh called `body`: the host's snapshots and the player's setup threw — online was broken s20–s25).
- Cartoon rendering: every loaded model is `toonify`-ed (MeshToonMaterial + 3-band `RAMP`), `InkOutline` = depth-Laplacian edges;
  grass blades don't write depth (renderOrder 5) so they get no lines. Gradient sky dome (+ sun glow) + puffy toon clouds, stars,
  moon, hemisphere + key light (sun by day, moon at night; shadow map follows the player, texel-snapped). Lamps = point lights
  (never toggle `visible` on lights: it recompiles every material — set intensity). Quality switch is live (`Gfx.setQuality`).
- **Online (M4, `web/src/net/` + `server/`)**: host-authoritative like Human: Fall Flat / Gang Beasts — the host's browser runs
  the whole sim; players send `PigInput` (~30 Hz, latched presses) and get binary snapshots 30 Hz (`sync.ts`: per-entity
  delta vs last sent, field bitmasks, keyframe on join / gap / path switch), rendered ~70–300 ms in the past with
  interpolation (adaptive to jitter). Every synced class has `netState(n, s)` / `netApply(n, s)` (+ `netPose`); entity order
  = `entities()` (pigs, Bob, cage, critters, props); wolves by `netId`. Host records sounds / fx / shakes / `G.events` made
  inside fixed steps (`G.rec`, `installRecorders`) and players replay them; `G.shakeFor(pig, amt)` for per-player shakes;
  `G.mute` drops local side effects while applying. **Client-side prediction** (`ADMIN.predict`): the player's own pig
  is simulated on their machine (`Pig.predictStep`: move / jump / sprint / fart launch / stance / wallow; `Game.predict`
  steps the client world where every other body is kinematic, placed from snapshots) and its pose rides along with the
  inputs; the host's copy follows it (`Pig.follow`, capped catch-up). Anything that pushes the pig on the host (knock,
  ram, respawn, ragdoll, carried, divergence > 3 m) → `hostTakes()` window (netState flag 64): the player stops predicting,
  shows the host's pig, then resumes from the latest snapshot. What I hold is drawn relative to my predicted pig (`carryAlong`);
  **s47**: a light thing I hold goes where I aim at once (`Pig.predictHold` = my hooves' goal + the host's grip point
  `netHand` / `netYaw` → `Game.carryAlong` shifts it there ≤ 1.2 m and turns it with my pig, eased; a static collider on
  the way stops it (`raycast` on my world), the host's grip held back from my aim of a round trip ago = snagged → no
  shift; let go = the offset eases out). `ADMIN.predictHold` (off = compare). Heavy / pushed / swinging / eating / R not.
  **s48 (no wait for the player)**: grab / drop / throw / pocket of a LIGHT thing happen on my side at once
  (`Pig.predGrab` / `predDrop` kept until the host's snapshot agrees or `predWait` = rtt + delay + 0.3 s passes;
  `predictGrab` = `HANDS.target` on my world, `predictThrow` = my own wind-up (`chargeStart` from my press → the throw
  arc shows at once) + swing + `throwVel`, `predictPocket`); `Game.carryAlong` draws a predicted grab from where it lies
  to my hooves (then carries on from there when the host takes it: no pop); `Game.flyAlong` = what I dropped / threw
  flies on my screen (gravity, stops on static colliders); once the host lets go its copy lags mine by a fixed time →
  correction = host copy − where MY flight was that long ago, eased in. Cranks / levers / dispensers / heavy / chain
  items / snacks / weapons still wait for the host. **Own effects at once**: `Pig.mine(fn)` = `G.by` = this pig →
  the host tags those sounds / fx / shakes with the pig's index (recorders in sync.ts), my predicted pig plays them
  while muted, the replay skips my tagged ones (jump, fart cloud, vomit, oink, stand, sprint, swing / throw whoosh,
  pocket rustle). `mineHit` (`G.bySoft`, index + 100) = a punch's thump + Bob's oof / sparks / shake: my side plays
  them when ITS probe sees the hit land (`predictPunchHit`: Bob / a thing / a wolf in reach, + `Farmer.flinch` = he
  rocks back on my screen), the replay skips them only then (`predHitAt` ≤ 1.5 s); a stagger's sounds are never tagged
  (`Farmer.hit` → `hitRest`). Relay (no direct link): 15 Hz snapshots (`RELAY_EVERY`), skip past 24 kB queued; the
  player's interpolation delay follows the real snapshot gap. Test: scratchpad `pred.cjs` (2 browsers, `LAG=ms`,
  `RELAY=1`). **s49 (the player waits for nothing)**: machine parts (`Pig.predHd` + `Handle.pv`: take / turn / pull on
  my side at once, `predictHandle` drives `pv` with `HANDS.quiet` = the machine's own callbacks stay the host's;
  `applyPredHandle` after each snapshot; reconciled to the host's `v` if far off after `predWait` + 0.6 s), dispensers
  (`Dispenser.peek` = the exact pooled thing the host will hand out → in my hooves at once; `Chain.peekPool`), heavy
  things (grabbed + on my leash at once), snacks / chain items (`Chain.predictUse` → `selfFx` = the use's sound + puff as
  `mine`; mouth / eat / cig times kept with `keepT` until the host agrees), weapon whacks (swing + clang `mineHit`),
  the sprint ram (`predictRam`: contact on my world → bounce + thump `mineHit`; the host doesn't `hostTakes` a live
  remote pig for it), pass (G: the toss flies on my screen), gate latches + `G.uses` RMB spots (`at` = where the hoof
  goes, `fx` = their sound as `mine`: doorbell, mailbox, latches); seats were already (s32: own sit / get-up wins 1 s, the
  thud now `mine`). Test: scratchpad `pred2.cjs` (`ONLY=handle,disp,
  heavy,items,ram,pass,gate`, `FARM`, `LAG`, `RELAY`).
  Transport (`online.ts`): WebRTC host↔player (P2P: channel 'game' reliable = inputs + keyframes, channel 'snap'
  unreliable = the 30 Hz deltas; STUN + **TURN when the server has Cloudflare keys** (s32: `TURN_KEY_ID` +
  `TURN_KEY_API_TOKEN` Render env vars → 24 h credentials in the welcome, `server/README.md`)) with fallback through the
  server relay. **Acked deltas (s32)**: every snapshot = a delta against the newest one that player acked (u32 in each
  input), host keeps 64 (`HIST`), events of every snapshot since the ack ride along (the client fires each seq once) —
  a lost snapshot is just skipped, no head-of-line freeze; `ADMIN.netLoss` = fake loss for tests. **Cloudflare first (s33, user
  2026-12-07)**: `server/hub.js` = the server logic, fronts `worker.js` (Cloudflare Worker + ONE Durable Object `Hub` "main",
  location hint weur, never sleeps; `wss://porkour-server.ohav88.workers.dev`, deploy `.github/workflows/server-cf.yml` =
  both tests then wrangler, needs repo secrets `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` = the food-truck values,
  optional `TURN_KEY_ID` / `TURN_KEY_API_TOKEN`) and `server.js` (Node: Render + tests). `TARGET=worker npm test` = the
  test in wrangler dev. Free: 100k requests / day, incoming WS messages 1/20 → relay ≈ 3 req/s per relayed player;
  P2P / TURN ≈ free. `BUILT_IN_SERVERS` = [Cloudflare, Render EU, Render US]. **Two Render servers (s31, now fallbacks)**: `porkour-server-eu` (Render Frankfurt, ≈ 60 ms from Israel) first, `porkour-server` (Oregon)
  as the fallback (`config.ts` `BUILT_IN_SERVERS`; render.yaml has both). A page moves to the next only when the first
  refuses before opening (no such service / down — a sleeping free service holds the connection, so no false
  fallback); the tab keeps its pick (sessionStorage) and room / invite links carry `&srv=1`. Server `server/server.js` (Node, `ws` + `jose`): Google ID-token
  verification or guest, rooms (4-letter code, public list, quick play, kick, chat, outfit/name), relay; `render.yaml`
  (Render free). Lobby UI `lobby.ts`; Google Identity Services in `auth.ts`; addresses in `config.ts` (`BUILT_IN_SERVER`,
  `BUILT_IN_GOOGLE_CLIENT_ID` (set; origin https://ohavs.github.io), see `server/README.md`). Online never pauses; the host keeps
  simulating in a hidden tab (worker ticks). Leaving = reload to `?lobby=1`. Invite link `?room=CODE`. **Regroup (s26, user: "keep us
  together")**: the host's "end game" / results 🏠 = `online.regroup()` (server `room` op `regroup`: state lobby, the room waits
  `SWITCH_GRACE` for the host) → every page reloads with `?room=CODE` back into the room's lobby; a player's own "leave" still leaves.
  **Reconnect (s28, user: "4 of us tonight, no connection problems")**: a socket that closes without `leave` keeps its seat
  `GRACE_MS` 40 s (server `away` → `peer_away`, 📡 in the party); `online.ts` `lost()` redials (backoff ≤ 3 s, 50 s) and sends
  `rejoin {code, pid, slot, host…}` → the same tab takes its seat back (`joined.back`, others `peer_back`; same id = same pig),
  direct (P2P) links that still work stay open (the game never stops on them, the host's own blip included). Server
  restarted (room gone) → the host's `rejoin` re-creates the room with the same code / state / farm, players retry until
  it's there (`Game.holdSeats` keeps their pigs 30 s). Host F5 / tab closed = `bye()` sends a regroup first (room back to
  its lobby, waits 45 s) — never closes the room on everyone; the room code + farm live in the address bar (`markUrl`) so
  F5 comes straight back. Host: stale inputs (> 0.5 s, a dropped / alt-tabbed player) = the pig stands still; snapshots
  skipped for a peer whose channel backlog > 96 kB (`online.backlog`) → keyframe once drained (server drops relay past
  256 kB). Player: no snapshot for 2.5 s = "waiting for the host" toast. P2P to the host retried after a mid-game drop.
  **No clones**: a tab's seat is keyed by its tab id (sessionStorage); a duplicated browser tab (same id copied) is told
  "taken" over a `BroadcastChannel` and picks a fresh id; a seat taken over sends `replaced` to the old connection (no
  reconnect war). The 4-browser test checks after every case: N distinct players / seats / pigs on every page, the lobby
  party shows N, the server counts N.
  Tests: `server/test.js` (grace, rejoin, restart, 2 regroups in a row), scratchpad `mp4.cjs` = 4 browsers (`?draw=0` =
  skip drawing, test only). Measured (farm 1, 4 players): delta ≈ 0.85–1.3 kB / snapshot / player (≈ 30 kB/s each,
  host upload ≈ 0.9 Mbps for 3), keyframe ≈ 16 kB, P2P RTT 6–15 ms locally, interpolation delay 70–90 ms.
- **Desktop app (s36, `desktop/`)**: Electron thin shell (`main.js`, `preload.js` → `window.porkourDesktop`, read by
  `web/src/net/desktop.ts`) that loads https://ohavs.github.io/Porkour/ (`PORKOUR_URL` = another build). Own window full
  screen (F11 / the game's button; Esc stays the game's), no background throttling, high-performance GPU (Chromium
  switch + Windows' per-exe GPU preference in HKCU), "Unlimited FPS" switch in settings → More (next start: no frame
  limit, v-sync off), "Quit" tile in the pause menu, offline page + retry, only game pages in the window (links → system
  browser). **Google sign-in**: the in-game button (`.gdesk`) → main opens a one-off listener on 127.0.0.1 (random
  port + state) and `desktop-login.html` (web/public) in the system browser → GIS there → redirect to
  `127.0.0.1:port/cb?t=<ID token>` → the game. The server then gives a **pass** (`hub.js` `makePass` / `readPass`: HMAC,
  30 days, renewed on every hello; key `PASS_KEY` = kept in the Durable Object's storage, random per start on Node) and
  the exe connects with it (no quiet Google refresh inside an app). Build + release: `.github/workflows/desktop.yml`
  (windows-latest, electron-builder NSIS assisted installer (s37: pick the folder; per-user / all users page), GitHub Release `v<version>` when
  `desktop/package.json`'s version has none) → `https://github.com/ohavs/Porkour/releases/latest/download/Porkour-Setup.exe`
  (the web settings show a "PC app" download row on Windows). Installed apps update themselves (s37, user: "updates only
  from inside the game, never the wizard again"): electron-updater checks at start + hourly, downloads while you play
  (`desk:update` → `game/deskUpdate.ts` chip at the top: ⬇ "updating while you play" % → ✓ ready + Restart =
  `quitAndInstall(silent, run after)`); not pressed = silent install on quit. Old shells (1.0.0) lack `onUpdate`. **s54 (user: ShadowPlay / Radeon didn't see a game)**: `cfg.capture` (default on, settings → More "Recorders see a game", next start) = `in-process-gpu` + `disable-direct-composition` (draws into a plain swap chain in Porkour.exe = what Steam's Electron games do for the overlay; untested on real Windows). Shell change = bump `desktop/package.json` version. Unsigned → SmartScreen "More info → Run anyway". Local
  test: `cd desktop && npm i && node node_modules/electron/install.js`, then Playwright `_electron` under `xvfb-run`
  (scratchpad `desk/etest*.cjs`; `PORKOUR_DEBUG=1` prints the login URL).
- **Performance (2026-11-13, s51)** — scale by *kinds*, not copies; keep it this way when adding content (s51: shadow casters + far small things are culled per frame in `Gfx.cullShadows` — instanced meshes only when static (`userData.st`, set by `instanceStatic` / `Forest.finish`: moving ones have stale bounds); new characters: keep sphere segments modest, ≤ ~20 × 14):
  static models MUST be placed through farm helpers (`building` / `decor` / `fence`, or push to `out.statics`) →
  `instanceStatic` turns every repeated part into chunked (36 m) InstancedMeshes; procedural models MUST call
  `rigidSkin(root, keepMeshes, keepMats)` once built (`render/batch.ts`): all meshes → one SkinnedMesh per material
  whose bones are the existing pivots (animation code unchanged); plain toon colours share a vertex-colour material;
  meshes moved/swapped by code → `keep`, materials recoloured live (pig skin, Bob face, cloud) → `keepMats`; hidden
  subtrees (Bob's tools) and named meshes stay separate. Result: 3,368 → ~620 meshes, ~3,100 → ~650 draw calls / frame,
  same look (checked side by side). Graphics options `render/quality.ts` (`SETTINGS.preset` auto/low/medium/high/ultra/custom +
  `SETTINGS.gfx`): auto = from the GPU name; resolution + dynamic resolution (drops to 55 % below ~50 fps, steps back up),
  shadows 0–4, grass level (built once at 16/m², shows a fraction), lamp-light pool (2/4/6/all nearest lamps, the last
  one fades), small-detail distance (instanced chunks of things < 0.5 m), outline / bloom / FXAA|SMAA, HD-screen pixel
  ratio, FPS cap. Post = 1 effect pass (outline + bloom + colour + tone + vignette) + AA pass. Slow at min resolution
  for 8 s → tip toast.
- Assets: `web/tools/fetch_assets.sh` (models, idempotent) + `web/tools/fetch_sounds.sh` (audio) fetch from GitHub mirrors
  (asset websites are blocked from the sandbox, GitHub is not) into `web/public/assets/` (committed). Models: Kenney
  `ETdoFresh/kenney.nl`, KayKit `KayKit-Game-Assets/*` (Restaurant, Adventurers, Skeletons, Halloween), Quaternius
  `tilakpatell/tilakverse-assets` + `trebeljahr/quaternius-showcase` (GLBs: animals, RPG items, Survival, Ultimate Crops, house
  interior, weapons, buildings… — check it first for new content; `chibifire-stages/quaternius-stage` has every pack as .usda), repo art (Quaternius Farm Buildings FBX → GLB via `fbx2gltf`, Medieval kit) via `gltf-transform`.
  KayKit hats / capes are cut out of the character GLBs by `tools/extract_nodes.mjs`. Sounds: VoxeLibre (CC0 / MIT; rustle = mcl_sounds grass, CC BY 3.0), 0 A.D.
  (CC BY-SA 3.0), horse / donkey / sheep (VoxeLibre, CC BY 3.0 / CC0), Battle for Wesnoth (GPL-2+, replace before a commercial release), Veloren crickets/birds (CC BY 4.0), Minetest Game tnt fuse / bang (CC0), user's own
  farts + music (`Assets/Audio`), CDDA CC-Sounds + AntumMT sounds (phone, clock, glass; CC0 / CC BY), **Bob's voice = Hedgewars "HillBilly"
  voice pack (GNU FDL 1.2)**: `bob_hey` / `bob_grr` / `bob_insult` / `bob_win` / `bob_bye` / `bob_oops` / `bob_hello` / `bob_cough` + grunts / laugh;
  `Farmer.voice()` plays one spoken line at a time (`LINES`, `lineUntil`; angry lines fall back to a grunt). Credits: `public/assets/sfx/CREDITS.md`. User drop-ins: `web/sfx_user/` → `fetch_sounds.sh`.

## Structure (`web/src`)
| Path | What |
|---|---|
| `main.ts` | Boot: settings + language, preload models / sounds (progress bar), physics, build game, `game.enterLobby()` + `LobbyUI`, PLAY → `game.startPlay()`, Esc → menu. |
| `game/lobbyStage.ts`, `game/lobbyUI.ts` | **Lobby (s13, "Fortnite style, but the pig moves")**: `LobbyStage` = a farmyard diorama at z 760 (far from every farm; sky + clouds ride with the camera), fixed camera, invisible walls on the screen edges (rebuilt on resize; online every machine uses 16:9 walls), throwables (beach ball, apples, eggs, pie, crate, 2 cans, cigarettes: lobby copies with value 0, respawn). `Game.mode` 'lobby' (clock frozen at 16:24, `G.lobby`: idle pigs face the camera, holding / clicking = face the pointer, W = away from the camera, mouse not locked: `Input.free` + `mouseX/Y`) / 'play'. `LobbyUI`: top bar (Play / Wardrobe / Shop = wardrobe's gadget tab / Online, wallet, sound, full screen, settings), party (left), controls as icons, farm card + PLAY. Online: joining a waiting room = `goOnline` right away, the party plays on the stage, party panel = room (code, seats, chat, leave = reload); host's PLAY = start for all. |
| `game/saves.ts` | Story saves: `SLOTS` 5, `saves()` / `slot()` / `storyWon()` (unlocks), `newGame` / `loadGame` / `deleteSave`, `recordStage(stage, won, stars, names)` (Round, host / solo), `saveLabel()` ("💾 2 · ★★☆☆☆"). Old `SETTINGS.story` moves into save 1. UI in `lobbyUI.ts` (`#lSave` chip, `#saves` card, Esc closes). |
| `game/fullscreen.ts` | Full screen toggle (+ Keyboard Lock on Esc so Esc opens the menu). Buttons: HUD top-right, lobby top bar, settings. |
| `world/outhouse.ts` | **Bob's outhouse (s14)** — one per farm (decor kit `outhouse()` → `FarmBuild.loos`, `G.loos`, synced entity after the gates). Bob's toilet breaks (`LOO`): first ~70–120 s into the round, then every 150–210 s, taken between two chores (`nextChore`, not at night / market) → state `loo` (walks over) → `inLoo` (hidden like sleep, sees nothing ~18 s; a noise ≤14 m / a knock on the hut = he comes out within 5 s and looks there). Pigs: grab the **bolt**'s handle (outside, door side; a `slider` handle, s18) and slide it across (LMB = headbutt = a knock) → he bangs (hut jolts, noise) then bursts the door off after 20 s and searches angrily (prank `looLock`). **Rocking** (`rock` 0..1: ram 0.62, headbutt / punch 0.3 × strength, thrown things by momentum) → at 1 it **tips** (kinematic body turns about a bottom edge, snapped to the hut's 4 sides): with Bob inside = prank `looTip` — door up / sideways: he's flung out (knock-down), onto its door: stuck banging 10 s, then heaves it back up. Bob fixes a tipped hut / missing door when he sees it (`G.jobs`, `bob.fixLoo`). Admin → "Outhouse & safe". |
| `world/phone.ts`, `world/heavyLoot.ts` | **Bob's phone (s15)** = breathing window #2, one synced entity per farm (decor kit `phone(x, z, yaw, jx, jz)` + `payphone(x, z, yaw)` → `FarmBuild.phones`, `G.phones`). Old crank wall phone on a post by the porch: real calls (`PHONE.first` 110–160 s, then every 170–230 s, when `Farmer.phoneFree()`) ring (2 bursts / 3 s, ≤30 s) → Bob state `phone` (hurries over) → `onPhone` (16–24 s facing the box, view `phone` = narrow 12 m, glances over his shoulder every 6–10 s, hears only noises ≤9 m, `onPhoneHand` puts the receiver at his ear; coiled cord). Its wire runs to a **jack** on a stake: grab the plug (a `slider` handle, s18) and yank it out → mid-call = line dead (static) → he rattles the hook 2.4 s, then searches from the jack (prank `hangUp`); he plugs it back when he sees it (`G.jobs`). **Payphone** by the road gate: take a coin from the cup (dispenser), drop it in the slot (socket) → after 1.6 s Bob's phone rings (prank call) → he answers "Hello?" for 7 s; the caller takes the handset off its hook (a handle: it rides at the snout, its cord yanks it back past 3.6 m) and presses F = oink down the line (`phoneoink`) → furious (prank `prankCall`); 2 prank calls within 150 s = `wise`: the next prank ring sends him to the payphone. Payphone cooldown 40 s. **Heavy loot (s15)**: Bob's old TV (`tv`, 85 kg, 220 → 30 once the screen cracks: `PropDef.screen` 5.2 m/s or a punch, `Prop.crack()` / `broken`, synced) + the grandfather clock (`clock`, 110 kg, tall: topples when dragged hard (clang + noise); `HeavyLoot`: hands show `G.hour`, pendulum, ticking loop, BONG on every full hour (3 on 6 / 12) = noise 22 m wherever it is). Missions `hangUp` (bonus), `prankCall`, `tvSteal`, `clockSteal` (bonus) added per farm in `Round.start`. Admin → "Phone, TV & clock". |
| `world/waterworks.ts`, `world/swamp.ts` | **The shape of the land (s22, user: "the maps are the same with other colours")**: `Terrain.river(pts, w, depth)` carves a channel (water `LEVEL` 0.25 under the banks; one point = a round pool), `Terrain.terrace(z, rise, ramps)` = a full-width step (1 m wall band, ramps cut into the upper level; needs `fine` = 1 m grid), `Terrain.outside` = the relief past the fence (farm 5 mountains, farm 4 flat marsh), `waterTint`. `height()` / `waterAt()` / `nearWater()` read a precomputed 0.5 m water grid (`wgrid`: same cost as dry ground). Ground mesh = variable grid (fine inside the farm, 2 m near, 4 m on the hills: ~half the triangles). `Waterworks` (farmKit `kit.water`): flowing ribbons (streaks scroll downstream), falls (foam + `waterfall` loop) where a stream drops over a terrace, dry-stone walls along steps + ramp side walls (one box collider per ~5 m), `walkway(pts)` (arched plank bridge / boardwalk on posts; deck colliders in `WALKABLE` = nav ignores them), `steppingStones`, wading splashes, `river` loop. Nav: steep ground (> 0.95) blocked, `wet` cells cost ×6 and break line of sight (Bob prefers bridges, wades if he must); pigs wade at ×0.68. `swamp.ts` (farm 4 bog): lily pads, will-o'-wisps (night), mist, frogs, an owl. |
| `world/hammock.ts` | **Bob's siesta (s16)** = breathing window #3, farms 1–3 (decor kit `hammock(x, z, yaw)` → `FarmBuild.hammock`, `G.hammock`, synced entity after the phones). By day (s53: on its own clock: first 70–100 s into the round, then every 220–260 s, `NAP.first` / `every`; between two chores) Bob walks over (`toHammock`) and naps ~40 s (`hammock`: body off, lies in the bed via `bobPose` + anim `hammock`, straw hat over his face, Zzz): blind, a noise ≤4.5 m wakes him after a groggy 2.5 s, noises made by shoving the hammock itself don't (`pushT`). Swing physics (`swing`/`omega`, k 9, damp 0.35): a ram on a post +3.6 rad/s, hits (`G.hittables`) +2.4 × strength (headbutt 0.6, punch 1) → past 1.05 rad he's flung out (`Farmer.hammockFlipped` = knock-down, then `afterStun` = angry search; prank `hammockFlip`): one ram, 2 punches or ~4–5 headbutts timed with the swing; swinging > 0.7 rad for 3 s rouses him. A muddy pig RMB at his head (`G.uses`, icon mud) = `Farmer.mudFace` → `mudMarks` 1–3 (mud spectacles, pig snout, whiskers on `FarmerVisual.setMud`; synced in Bob's numbers; 20 % he stirs and gets up 3 s later; prank `mudFace`). Admin → "Siesta (hammock)". |
| `world/porch.ts` | **Bob's coffee break (s20)** = breathing window #4, the `paper` chore (farms 1, 2, 3, 5; 30 s, view `paper` = blind to the front, hears ≤10 m): side table by his rocker (decor kit `rocker()`), his real mug (`coffeeMug` prop, docked socket) — every 5.5–8.5 s he lowers the paper and really lifts it (it rides in his right hand, anim `sip`, view busy). Hot sauce bottle (`hotSauce`, pour stuff `hot`) on a crate by the grill: tip it over the mug (receiver) → at the next sip: spit-take, fire breath (state `hot`), runs to the nearest water (pond / `FarmBuild.troughs`, `cool`) and dunks his head (`dunk`), then hunts (prank `coffeeSpike`). A muddy pig RMB at the mug = mud in it (spit, `bob.yuck`). Mug gone at sip time = he searches the porch; the mug is loot (15, counts for `mugPond`). Admin → Bob "coffee break now", Farm → "Coffee break". |
| `world/mines.ts` | **Land mines (s20)**: 6–8 random spots each round (host, synced positions; not near the sty / cage / porch / spawns; `ADMIN.mines`), one instanced mesh + blinking LEDs, a beep when my pig is ≤2.8 m. Step on = CLICK, 0.32 s later BOOM (noise 36 m): the one on it launched + `baconSoon` (lands as a sizzling bacon strip with googly eyes for 5.5 s, `Pig.baconUntil`) + 60 HP; splash 25; Bob on it = launched, knock-down (`Farmer.mined`, prank `mineBob`); animals / props fly. Admin → World "Land mines". |
| `world/gulag.ts` | **Pig HP + the gulag (s20)**: `HP` in pig.ts (100, regen 5/s after 9 s unhurt; rock salt 34 × falloff, mines 60 / 25, cherry bomb 20, bull 25; HUD heart bar + red edge flash). 0 HP = `die` → the gulag: a barred cabin on open ground (`Gulag.findSpot`: deterministic, free nav, flat, 14–40 m from the stash; not in chain modes) — inside: turn the big wheel 4 times (crank handle) and / or 3 potatoes from the crate into the sack (dispenser + bin); 1st death = one job, later = both; done → the sty. Gulag pigs are `ignored` by Bob / animals. Admin → Me "Hurt me / Kill me", World "Teleport: gulag". |
| `world/lounge.ts` | **The smoking lounge (s20, cannabis mode)**: an open-front room near the shed (`Gulag.findSpot` near the shed): 4-seat velvet couch, an armchair + 2 beanbags turned to an old TV (RMB = next channel, synced), coffee table (cigs + cans), bookshelf, floor lamp, lava lamp, string lights; roof hides while I'm inside. RMB at a free seat = sit (`Pig.seat`, synced; held there by a velocity spring — never teleport a body every step, it blew the solver up) facing the seat's way, my camera swings in front of me (forced third person); WASD / jump = up; G = pass what I hold to the nearest pig (`passHeld`). Challenge `couchSesh` (high on the couch 8 s). |
| `world/interiors.ts`, `world/seats.ts` | **Furnished interiors (s21, user: "the insides of buildings feel empty")**: every building a pig can walk into (nav-grid flood fill from the sty: reachable free floor inside its footprint ≥ 10 m², `FarmBuild.buildings` recorded by `farmKit.building`) is furnished deterministically (seeded by its spot): houses (Inn / House_*: + a plank floor) = living room / kitchen / bedroom / bathroom pieces, barns / stable / mill = old couch, table + stools, shelves, beer fridge, bunk. Quaternius Ultimate House Interior (CC0, `assets/interior`, 42 models, colours warmed ×0.28). Wall pieces back onto walls (doorways kept clear), free ones on open floor, a table group, a rug; existing props' floor is skipped. Every piece is a prop (`f_*`, loot; big = heavy → drag with two / spinach). **Seats** (`SEATS` registry: the lounge's fixed seats + `onProp` seats that follow their furniture; knocked over / carried = no seat): couches 2 / 4, chairs, stools, beds, bathtub, toilet (getting up flushes = noise 12 m). Lamps: a hit toggles (bulb), knocked over = off. Fridge: RMB = a can (dispenser, 3 per round). Washing machine: RMB = 6 s rattling spin (noise). Synced: lamps bitmask, spins. **s23**: farm-pack barns (BigBarn / Barn / SmallBarn, farms 1–5) are hollow models — `farmKit.openDoors` swings their door nodes open before the collider is made → walk-in + furnished. Old TV (`makeTV`, RMB = on → 4 channels → off, `drawChannel` shared with the lounge, chatter loop, noise 12 m), radio (procedural, a hit = on / off, carry it while it plays: the theme song as a positional loop, noise 22 m) → **Bob hears it / sees it: a `G.jobs` job, walks over and switches it off** (event `radioOff` = the lure), oven (RMB = bake 16 s: glow + fire, ding, an `ovenPie` pops out on top: fragile, a hit on Bob = `splatBob` 'ovenPie'; 2 per oven), bathtub (sit in it: fills in 4 s, full = bubble bath, washes the mud off, `bath` event; drains 20 s after). Missions `radioLure`, `pieBob`, `bubbleBath`. Synced: radio bits, TV channels, oven timers, bath fills. **s24 record player** (`gramo`, procedural: cabinet, spinning record, brass horn; houses + barns): RMB = needle on / off (the theme song a little slow + crackle); Bob notices it ≤24 m (job, no `G.noise`: a noise would cut his dance) → walks over and **can't help dancing 8 s** (blind, `Farmer.danceFor`, job `near` 6 m = from the doorway; event `bobDisco`, mission `discoBob`), then a 2nd visit switches it off (can't reach it in 25 s → ignores it 40 s; barns' door gaps are too tight for Bob). Knocked over = stops. Admin → Farm "Record player", "Bob: dance to the record". **s25**: **sinks** (kitchen sink in barns + houses, bathroom sink in houses; `SINK`): RMB = tap on / off (water stream, fills a can / bucket under it via `HANDS.emit`); running > 8 s = it overflows → a flood puddle grows in front (to 2.6 m in 26 s, dries 50 s after) — Bob hears it (≤ 16 m, `G.jobs`, activity `bob.tapOff`), walks in and **slips** (`Farmer.slip('water')`, then 20 s careful), pigs sprinting / standing slip too; mission `floodSlip`. **Fireplace** (`HEARTH`, barns now; houses are closed models): RMB = light it 150 s (flames, sparks, chimney smoke, fire loop); things ≤ 15 kg in the firebox burn up after 1.1 s (event `burned`), a pig in it hops out sooty; lit fireplaces + ovens baking are `G.flames`. Synced: sink bits + flood / spot, hearth timers. Admin → Farm "Flood: the nearest sink", "Bob: turn the tap off", "Light the fireplace". Rooms now need a roof + walls on 3 sides (`indoors()`: rays, after `world.updateSceneQueries()`). |
| `world/farmhouse.ts` | **Bob's walk-in farmhouse (s26, user: the farmhouses were closed models)** on farms 1–5 (+ 6 / 7 = farm 1), built from code: `kit.farmhouse({x, z, yaw, style}, daynight)` after `terrain.pad(...)` (a flat rectangle, before the ground is built). 11 × 9 m: stone foundation, lap siding (winter: logs), corner boards, shuttered windows with flower boxes + curtains — **open** (pigs jump in / out; sills block Bob's nav), a stoop with a shed roof + the double doors open, shingled gable roof + stone chimney (fireplace smoke comes out of it: `Hearth.chimney`), styles `classic` / `orchard` / `dairy` / `spooky` / `winter` (snow + icicles). Rooms: living (fireplace, couch, TV, record player, shelf), open kitchen (counter row, table + 4 chairs, radio), Bob's bedroom (king bed, nightstands: desk lamp + **piggy bank** loot 90, dresser), bathroom (tub, toilet, sink, washer); wallpaper + wainscot per room (canvas textures, `Mesher` = quads merged per material, ~20 draw calls). `layout` = fixed spots → `Interiors.furnishHouse` (wall pieces / rows / table + chairs / things on top of a tagged piece). Roof + ceiling + pendants = `roofG`: hidden while my pig is inside (third person), their colliders go into `G.camSkip` (camera ray ignores them). Lamps (pool lights) + window glow at night while Bob's up, dark once he sleeps. **Bob sleeps in his bed** (`Farmer.inBed` = state `sleep` + `bedRest`, synced): the bed chore walks to `bedSide`, he lies in it (`bedPose`, quilt, snores), noises ≤ 16 m wake him groggy 1.1 s later (sneaking is quiet), the bed shoved ≥ 0.55 m / tipped / taken = he tumbles out (`bedTumble`, down + hunt), a muddy pig RMB at his head = mud face (`G.uses`). Missions `piggyBank`, `bedTumble` (+ `mudFace` with no hammock). Admin → Bob "into his bed now", teleport "Bob's bedroom". Furniture has no loot arrows any more (houses full of arrows). |
| `world/cottage.ts` | **Walk-in village cottages (s46)**: the closed village models (farm 2 cider house + stable, farm 3 cheese house + creamery) are built from code (`kit.cottage({x, z, yaw, kind}, tp)` after `terrain.pad`): half-timbered plaster walls, stone plinth, open doorway + one leaf, open shuttered windows, a picture sign over the door (apple / cheese / churn / horseshoe, no text), thatch or shingle roof (`roofG` hides while my pig is inside + `G.camSkip`). One room, furnished by `Interiors.furnishHouse` from `LAYOUT[kind]` (`loose` = a floor prop: barrels, churns, hay, cheese wheels). `FarmBuild.cottages`, `buildings[].cottage`. The windmill (Mill) stays a model. |
| `world/lunch.ts` | **Bob's lunch (s27)** = breathing window #6 (farms 1–5, the house built from code; farm 4 = dinner 1.6 h after its evening start): once a round after `MEAL.hour` 11.4–11.9 (between chores, before the nap; called away before it's served = he retries, twice) Bob walks to his stove (`Farmhouse.oven`), fries 10 s (state `meal`, `PH` phases synced by the `Lunch` entity after the porch; pan + sausages = Bob tool `pan`, burner flames + sizzle loop + `G.flames` = fart fireballs), carries the pan to the table, dishes up onto **his plate** (`bobLunch` prop, loot 20, `left` = bites 6, food meshes `food:k` hide bite by bite) and sits on **his chair** (the one nearest the front door: his back to it; body off, `Lunch.bobPose`; no contact with his chair / table / plate during lunch: `mealPass`). Eats (`eat` pose, fork tool, view `meal` = narrow 7 m, hears ≤ 10 m), after 3 bites up to the fridge (3.2 s head in it), back, sits again. Pranks: chair not at its spot when he sits (> 0.4 m / tipped / held) or shoved > 0.55 m while seated = `chairFall` (down on his back, `chairPull`); plate gone at a bite / at dish-up = `lunchGone` (search); hot sauce (the bottle stands on his table) or a muddy RMB on the food = spit-take at the next bite (`lunchSpit`, the plate flies, fire breath → water like the coffee); a pig sitting on his chair = he sits on it (`satOnPig`: it flies, he chases). Missions `chairPull`, `lunchSteal`, `lunchSpike` (bonus only). His own clatter (furniture he bumps, his clock striking at home) no longer sends him investigating (`Noise.byBob`). Admin → Bob "lunch now", Farm "Lunch" (pull his chair, hot / mud, teleport kitchen). |
| `world/fireball.ts` | **Fart + fire = FIREBALL (s25)**: `G.flames` (`Flame { at(out) → pos | null, r }`): the BBQ grill (always), lit fireplaces, ovens baking, jack-o'-lanterns, chain-mode lighters / lit joints / bong bowl / brew fire pit, + any smoking pig's cigarette (own too). A fresh fart cloud (`Cloud.by/born`, ≤ 2.2 s) within r × 0.5 + flame r of one → `boom`: HDR flash + flame ball + smoke + sparks (bloom glow), noise 30 m, a `bang` cloud (animals run), pigs ≤ 4.2 m knocked + soot (`burntUntil`, smoke wisps), props fly, Bob ≤ 4.2 m = `Farmer.fireballed` (down, drops a carried pig, black face `sootUntil` 45 s synced + smoking hair, then hunts), ≤ 7 m startled; a burst lights other fresh farts next to it (chain). Missions `fireball` (bonus), `fireballBob`. Admin → World "Fire": fireball on me / on Bob, teleport to the grill. |
| `game/padNav.ts`, `game/padGlyph.ts` | **Full controller support (s23)**. `padGlyph`: `PADDEV.on` = the last input was a gamepad (`Input` flips it: pad buttons / sticks → on, a key / mouse move → off; body class `padOn`), `ps` = a Sony pad (from its id) → `pg(id)` draws Xbox (A/B/X/Y, LB/RB, LT/RT) or PlayStation (✕○□△, L1/R1, L2/R2) glyphs, sticks, D-pad, View / Menu; `kc(key)` + `IC.lmb / rmb / mouse` turn into pad glyphs by themselves (`KEY_PAD`), so every prompt / mission how-to / help card / ability ring / lock-pick hint shows the pad. `PadNav` (main.ts, own rAF): the topmost open overlay (`root()`: gfx-lost, wardrobe, admin, menu, saves, online lobby, results) gets a gold focus ring — D-pad / left stick = nearest button that way (spatial), A = click, B = Esc, Start = menu / resume (play) or PLAY (lobby), LB / RB = tabs (`.atabs`, `#wTabs`), right stick = scroll, sliders / selects: left / right; text fields: A = a pad keyboard (`#padKeys`). The ring survives re-renders (`sigOf` = tag + id + data-* attrs). Lobby = "soft": the pig keeps the sticks, the D-pad shows the ring (A / B go to the menu while it shows), View = dance wheel there (`Input.lobby`), right stick = aim on the stage (`Game.padAim`). While a menu owns the pad, `Input.padBlock` releases the pig's pad buttons. Right stick look: curve + per second + sensitivity + invert. Rumble with my camera shakes (`fx.shake` → `vibrationActuator`, settings "Controller vibration"). Pause menu → 🎮 Controls. |
| `game/pockets.ts`, `world/sleds.ts`, `world/shower.ts` | **s32**: **Pockets** — X (pad: D-pad → when no pig to pass to) puts a small thing you hold (≤ 3 kg, ≤ 0.62 m; `pocketable`) in a pocket (3; `Pig.pockets`, hidden like banked = Bob can't see it, synced as prop indices), X with empty hooves takes the last out; loot in pockets banks itself in the stash; Bob grabbing you / the grill / the gulag / a mine spills them; HUD badge = real little pictures (`pocketThumb`: the main renderer into a 64 px target). **Sleds** (farm 5): RMB = sit (`Seat.ride`: belly down on all fours, the stick steers camera-relative, ahead = paddle, back = brake, Space / E / RMB = off), real sliding (Min friction rule while ridden), keel, upright nudge, Q = fart boost, crash = thrown off, chase camera; a fast sled into Bob = knock-down (mission `sledBob`). **Bob's shower**: a stall in the farmhouse bathroom (the washer moved by the sink, his towel on it), water heater + red valve wheel outside the back wall, a real `Reflector` mirror over the sink only while the camera is within 5 m inside (else a flat one). Bob showers when the round starts + an evening wash (`SHOWER.eveHour` 18.5–19.2): state `shower` → `inShower` (hidden, blind, hears ≤ 6 m), the wheel turned (any way, a crank) = ice-cold → bursts out (`coldShower`), towel gone = searches (`towelSteal`), fixes the wheel when he sees it (job). Pigs: RMB = water on / off, mud washes off under it. Admin → Farm "Shower". |
| `world/heist.ts` | **The car heist (s50, polished s51)**: Bob's jeep (`Car`: Rapier ray-cast vehicle controller, synced) + his pickup, the key prop (`carKey`) on his bedroom dresser, 8 rings (`HEIST`). **Car grid** (`cg` = `Nav.grow(1.15, 0.45)`: the walk grid grown by the car + steep slopes + late fixed colliders (`stampStatics`) + shut pen gates; `cw` = roomier for the course / arrow; `cc` = path cost ×3 near anything solid → paths keep to open lanes): parking spots (`Heist.spot`: flat, a long straight run, the driver's door reachable on foot), rings only where the jeep can drive from its spot (roomy grid first, else the tight one). Riders see a **GPS arrow** over the jeep (`gpsRender`: path to the next ring every 0.4 s). Wedged / going nowhere 4 s (or 14 s without getting 4 m closer to the ring) = set down on open ground facing the way (`jeepStuck` → `unwedge`). Phases 0 parked / 1 unlocked (F with the key) / 2 driving (seats `car` in `SEATS`, chase camera; driver WASD = the heading, arcade (`arcade`); Space brake; Q turbo) / 3 wrecked. **Online driver** = predicted (`Heist.predict`: the jeep runs on the player's machine, its pose (13 floats) rides the input, the host follows (`Car.follow`); host kicks (`kickN`) / jumps (`jumpN`) synced). Bob (`toCar` → `drive`, `bobDrive`): paths round buildings on the car grid, three-point turns, backs up when stuck, `unwedge` after 4 stucks; shoots (6, every 4–6 s, ×0.6 at a fast jeep), rams (≤ 10, every 2.2 s, then backs off); the jeep at speed into Bob = flat (`carHit`). Sounds: engine / engine2 / skid / crash (automobiles_pck, CC BY-SA 3.0). Mission `carHeist`. Admin → Farm "Car heist". |
| `world/yard.ts` | **Yard toys (s41, user list item 1: "interaction with many more things")**, one synced entity after the shower (spots from `decor.ts`: `FarmBuild.yard`). **Doorbell** on the farmhouse stoop (RMB = ring; Bob comes to the door (`G.jobs`, 3 s), nobody in sight ≤ 10 m = `dingDong`, a 2nd ring within 45 s = he searches; chain modes: none). **Mailbox** just inside the road gate (RMB at its door = a letter (loot 15, 2 per round) into the hooves; s59: taking one no longer raises the flag — **F = the flag** (also with a letter held; clunk + ding, a pop over the pig), a ram / hit / thrown thing raises it too; letter stolen + flag up (either order) = mission `mailLure` done at once; Bob JOGS over to check, empty = `mailGone` → searches there). **Laundry line**: 7 clothes on dock sockets swaying in the wind; the bed **sheet** thrown at Bob = over his head (ghost: `Farmer.sheeted`, 4.5 s blind stagger, hat hidden, drops at his feet) = `sheetBob` (s59: clothes on the ground = a crumpled heap (flat they vanished in the grass); while the mission is open a sheet left lying / banked / in water goes back on the line by itself: 3–30 s, `sheetHome`); Bob rehangs when he sees ≥ 2 missing; a piece in the pond = bonus `laundryPond`. **Scarecrow** (ram / hit / throw = topples, the crow flies; Bob stands it up when he sees it) = bonus `scarecrowDown`. **Water bucket** by the well (refills there / in water): tip it over Bob (R) or throw it full at him = `Farmer.doused` (wet 30 s, drips, stagger) = `bucketBob`; a stream on a muddy pig washes it. **Picnic benches**: 4 seats each. Admin → Farm "Yard". |
| `game/missionLab.ts`, `game/labCard.ts` | **Mission test bench (s56, moved s57, user)** = the "Missions & notes" card (admins only, `game.menu.lab`), opened from the button under the lobby's farm card (✅ picked / 🎲 random · ⏳ minutes), the Tab map's mission list (which also has a 📝 note box next to each mission: `noteBox`), the pause menu and the admin panel: farms (lobby; solo / room host), per farm which missions the round has (any number; none = the normal random pick; `Round.possible` / `applyPicks`: follows at once mid-round), round minutes 1–120, a note per mission stored on every letter (`porkour.missionLab` in that browser, re-read before each write: two tabs don't wipe each other), "download feedback" = one Markdown file (`porkour-feedback-DATE.md`: a section per mission: name, id, farm, text). When the user sends that file: go through it mission by mission. |
| `game/pings.ts` | **Pings (s55)**: wheel click marks a spot / a thing for the room (see Roadmap s55). |
| `game/emotes.ts` | **Emote wheel (s20)**: hold B (pad D-pad left), steer with mouse / stick (lobby: pointer), let go = dance (`PigInput.emote`, 3 bits in the press word; `Pig.startDance`, synced `danceId/danceAt`; any move / action stops it). 6 dances in pigVisual.ts `danceFrame` (Hula Hog, Robo Pork, Pork Fever, Bacon Spin = on its back, Cluck Strut, Wiggle) with beat sounds; tiles = offscreen snapshots of my own pig in each pose (`icons`, drawn at idle). Seated dances stay seated. |
| `world/snacks.ts` | **Snacks (s13)**: 3 cigarette packs (5 each) + 8 food cans scattered per farm (seeded, walkable, not water / stash). Grab + LMB click = eat / light up (`Pig.useSnack`; the grip brings the can to the mouth, `MOUTH`). Boosts (`Pig.boostUntil`, synced): beans = fart cd ×0.3 + launch ×1.3 + bigger cloud, spinach = punches / whacks / rams / throws / lift stronger + Popeye arms, energy = speed ×1.3 + sprint cd ×0.35, dog food = guard dog ignores you. Cigarette 14 s: a puff every 3.2 s (hoof to mouth, ember glows, smoke out of the snout), wobble ×0.5, bees ignore you, Bob finds a smoking pig suspicious (0.5), 35 % coughing fit (noise) at the end. HUD: LMB + eat / cig prompt, badges with seconds. |
| `net/` | `friends.ts` (friends card + popups, s35), `online.ts` (server link, rooms, WebRTC P2P + relay, `friends` state, `fr()`), `sync.ts` (NetHost / NetClient snapshots + inputs), `codec.ts`, `refs.ts` (who-holds-what ids), `lobby.ts` (UI), `auth.ts` (Google / guest), `config.ts`. |
| `i18n.ts`, `i18nX.ts` | `t(key, vars)`, `en` + `es` dictionaries (all UI text), `setLang`, `data-i18n` DOM attributes. New strings (s17+) go in `i18nX.ts` (`EN_X` / `ES_X`, spread into both). |
| `world/hands.ts` | **Active hands (s18, user: "like Burglin' Gnomes: the thing sticks to the hooves, you move it, it snaps where it goes — real actions, not mini-games, everywhere")**. `HANDS` singleton (`init` in game.ts, `stepHost` after the physics step, `render` every frame, `reset` on a new round). **Aim**: the client sends the crosshair as `PigInput.ax/ay/az` (offset from the pig, 3 × i8 of 2 cm) + `reach` (mouse wheel 0..1, u8) + `tilt` (R, held bit); `aimGoal` clamps it into the reach sphere (`REACH.four` snout / `REACH.two` hooves, + `REACH.ext` × wheel; `loose` for handles = may be pulled toward the pig). Light props (≤ liftMax) are gripped **at their middle** (`Pig.grab` → `MIDDLE`) and follow the aim, `Grip.orient` keeps them upright facing the pig's yaw, tilted by `tiltK` (R). `target(p)` = the crosshair's pick (holdables / handles / dispensers within `REACH.pick`; docked things count as 0.15 m further; on something out of reach → `far` = HUD wheel icon; nothing under the crosshair → the old `findGrabTarget`). **Sockets** (`socket({p, q, on: body-follow, r, accepts, dock, bin, onSnap, onOut, anyYaw, ghost})`: `magnet` pulls the hand goal + orientation in (returns the pull k; k > 0.3 = `ghostly`: the item passes through static colliders so it slides in), snaps at `REACH.snap` (bins: r × 0.6) → `dock` (kinematic there, follows `on`; taking it out = `undock`, `outOf` stops it being pulled straight back) or `onSnap` (the socket uses it up); `bin` sockets also catch dropped / thrown things. A ghost of the held thing shows the nearest socket that takes it. **Pouring**: `PropDef.pour {stuff, rate, spout, color, size, sound}` or `Prop.pourNow()` (pot / bowl contents); tipped (`flow` = up.y < 0.35) → `left` drains into the receiver under the spout (`receiver({at, r, accepts, fill})`), stream fx on every browser from the synced rotation + `left`; `pourMagnet` slides the spout over the nearest opening; `emit` = machine spouts (pump, spigot, tap). **Handles** (virtual holds: `Pig.handle`, synced as an id in the pig's numbers): `crank` (knob circles an axis; `turn(dθ)`), `lever` (hinge with limits), `slider` (a → b, `ratchet`); `frame()` = follows a body (the barrel's tap, the pot's spoon, a trap's jaw); the pig's visual hand = the knob. **Dispensers** (`dispenser({at, r, icon, ready, take})`: RMB = a fresh thing straight into the hooves: papers, filters, coins, butter). `Pig.touch(at)` = a short reach animation for RMB "uses" (hug Bob, latch, mud smear). Kitchen pieces are squashed to real sizes (KayKit's are 2-tile blocks). |
| `world/chain.ts` | **Chain modes (s17, physical since s18)** framework: `Chain` (G.chain) = `spot`s (HUD: what a work place still needs, as icons), pools of item props (`pool` / `spawn(kind, at, yaw, kick, left)` / `consume` / `serve` / `swap(prop, kind)` keeps socket / holder), `fillable(props, item, stuff, max)` (cans / buckets / mugs fill from streams), `Pump` (shared hand pump: lever + spout + the stone a can is parked on), clicks with an item = `selfUse` (eat, puff, lick, strike the lighter, sickle, dip a can in the pond), shared challenges (hug Bob = RMB next to him buzzed → `Farmer.hugged`, cloud gazing = play dead 6 s buzzed, munchies = LMB with `PropDef.food` while high), `Visions` (synced entity: 5 floating hallucinations only buzzed browsers draw, buzzed pigs catch), `Beams` + `buildBeam` (log over the pond: `Pig.beamStep` = sideways inverted pendulum, counter-steer A/D, also predicted online), `buildShed` (open-front pavilion; its roof hides while my pig is inside). Pig buzz (`buzzKind` 1 high / 2 drunk, `addBuzz(kind, amount, secs, delay)`, `buzzMove` lag + drift + drunk left/right swaps, worse balance; synced) → `render/buzz.ts` post pass + camera roll / FOV breathing. Missions in `Round.start` (chain branch), `made` events fill the quota line (`m.quotaMade`). `ADMIN.chill` = laid-back Bob (default on in chain modes); Bob finds a pig in his shed (0.6) or a buzzed one (0.35) suspicious. |
| `world/barrow.ts` | **Real wheelbarrow (s19)**: `Prop.compound` swaps its box for a hollow tray (floor, sides, back, sloped nose), 2 legs (grip) and a slick ball wheel; host `step`: tyre grip (sideways impulse at the hub, rolls forward), while a pig holds it: roll kept level (velocity-level, capped), tip limit ~66°. Held by the handles (`PropDef.push` → `Prop.pushAt`; `pushOf` in pig.ts): goal = handles at hoof / snout height in front, `steer` shifts them sideways (look direction while pushing / A·D) → it pivots on its wheel, the pig faces its heading (`Wheelbarrow.heading`), W/S along it, can't walk into it faster than it rolls (push leash, scales the whole move), R = handles high + forward on their arc (dump; four legs only ~35°: stand up), LMB = a shove, little wobble. |
| `world/weed.ts`, `world/brew.ts`, `world/chainProps.ts` | **Farm 6 cannabis / farm 7 wheat & beer** (built by `buildFarm1(scene, 'weed' / 'beer')`: garden = field, greenhouse = shed, pump, beam; ids farm6 / farm7, not in 'random'), all with the hooves (s18): Weed: 15 plants (tip the can / seed bag over them; Bob waters them on his garden round), sickle / hits harvest → buds (physical) into the real wheelbarrow (`cargo` = buds lying in its tray, counted) → dump on the intake grate (1.3 × 1.3 m, flush with the floor: anything landing on it rides the cleated belt as a kinematic prop, then drops into the hopper bin) → grinder (or buds straight into the hopper, crank on the front; > `WEED.jam` rad/s for 1.2 s = jammed) → bag docked under the chute fills (4) → rolling table: papers + filters dispensers, paper → mat socket, filter → its end socket, pour weed (fill 0.6–2; 0.85–1.3 = best), roll slider (ratchet) → joint in the hooves (`sealed` after a lick click; lit by a lighter flame ≤ 0.3 m from its tip; ashtray socket) · bong (water + weed receivers, flame at the bowl = lit 10 s, snout ≤ 0.5 m from the mouthpiece = chamber fills, pull away = the hit, > 1.1 = coughing fit) · stove: pot docked on the burner (butter bin on it, weed receiver, spoon crank 6 turns; 1.5 s without stirring = burning, 9 s = smoke alarm) → magic in the pot (`pourNow`) → bowl on the counter (magic + flour receivers, spoon 5 turns) → dough → tip it over a tray (`swap` → trayRaw) → oven door lever (falls open past halfway, springs shut), hollow oven collider, tray socket inside (door open), bakes with the door shut (golden at 22 s → cookies, 34 s burnt, alarm). Brew: 24 wheat patches (scythe / hits) → sheaves → threshing floor (a sheaf dropped on it = a straw pile there; landed jumps on the floor thresh the piles, 6 points each; drum beat = double) → grain sacks (pour into the mill's hopper) → mill crank → malt sack docked under the chute → kettle (water / malt receivers, log bin = fire, paddle crank 6 turns, hops bin ×2, boils 12 s) → spigot lever → wort stream into the barrel's bung (cork up) → ferments 30 s → the tap lever (on the barrel) → beer stream into mugs (`fillable`, 3 sips each; mugs stay, refill) · beer-garden table dance, serenade Bob. Models: KayKit Restaurant kitchen, Quaternius Scythe / Bag / Barrel / Bucket / Cauldron; plants + wheat procedural (baked vertex colours). Sounds: VoxeLibre drink / pour / fill / flint / fire / hiss / ding / drum. |
| `game/game.ts` | Game loop: fixed steps (clock, pigs, Bob, critters, wolves, physics, cage, pond cleans mud), render, camera, events → toasts, `adminAction`. |
| `game/ctx.ts` | `G` shared context (time, hour/day/night, fx, audio, pigs, farmer, wolves, noises, clouds…), `ADMIN` switches, `SECS_PER_HOUR` 25 (day = 10 min). |
| `game/hud.ts`, `game/icons.ts` | HUD (icon-first, s12): ability rings, clock dial, Bob chip (state icon, words in its tooltip) + ?/! marker, prompts = icon pairs, status badges, `emote()` pops over actors, wobble bar, controls card (first game only, then H). `IC` = shared 24×24 cartoon SVG icons. |
| `game/menu.ts`, `game/uiIcons.ts` | Top-right buttons, **pause menu (s24)**: icon rail + pages `settings` / `controls` (a tile per action: icon + key / pad glyph) / `exit` (confirm), settings rows (icon + word + control; switches; "More" = every graphics option with its own icon), admin panel. `uiIcons.ts` = the universal menu icon set (`ui`, `bars` = quality gems). |
| `game/wardrobe.ts`, `game/settings.ts` | Wardrobe **& shop** overlay (own preview renderer, item thumbnails; locked items show price / level, click = try on, bar below = buy; Gadgets tab); localStorage settings (incl. outfit, coins, xp, owned, gadgets, loadout). |
| `game/shop.ts`, `world/gadgets.ts` | **Shop (s8)**: prices + level gates per wardrobe item (`P`, the rest free; the outfit worn before the shop is kept = `initShop`), level from XP (`xpForLevel` = 150·n(n−1)), gadgets bought one at a time, ONE `loadout` per round, used up at round start. Online: the gadget rides in the outfit message (`outfitMsg` → `g`), host reads `pig.gadget`, `Round.given` (synced string) says who got what → each browser consumes its own. **Gadgets**: cherry bomb (lights when thrown / hit, 2.5 s fuse, bang = noise 34 m, Bob ≤3.6 m staggers + drops a pig, animals / dog scatter (`Cloud.kind` 'bang'), pigs / props blown, chain), stink bomb (bursts on a hard landing → 9 s cloud, Bob coughs every 3 s inside), bone (dog), lucky horseshoe (+25 % coins, local), skeleton key (easier lock-picks, local `Game.keyed`). Props = pool of 4 per kind (pooled `Prop`s, hidden until handed out next to the pig). |
| `core/ragdoll.ts`, `core/grip.ts`, `pig/pigBody.ts` | Active ragdoll parts (generic), grip hand + joint, pig part layout (`CENTER` per shape, `SCRUFF`). |
| `pig/pig.ts` | **Pig** (tune in `PIG`, grip targets in `GRIP`): moves, jump, sprint/ram, fart, wallow, grab/drag/throw, ragdoll. **Standing**: punch (LMB, empty hooves, counts on Bob's poise), lifts 50 kg, throws ×1.35, opens latches ×2, but `wobble` builds (turning, speed, carrying, landing) → falls over; easier to knock down. |
| `pig/pigModel.ts`, `pigVisual.ts`, `cosmetics.ts` | Procedural pig + anchors (head, eyes, snout, chin, neck, back); **arms (s13)**: front legs = shoulder → elbow → cloven-hoof hand (2 toes), `ARM` lengths, each segment in its own group (stretch without shear); standing = two-bone IK (`solveArm`, rubber-hose stretch ≤1.9×): T-rex idle, one hoof on each side of what it holds (the held thing's real position), punch extends the right arm, windmill, hand to mouth to eat / smoke; four legs = trot with knee fold. Cigarette mesh rides the right hoof (standing, hooves free) or the mouth corner. Animation (sway, punch, windmill arms); wardrobe items: 11 skins, 18 hats (7 from KayKit), 6 hair, 5 beards, 6 glasses, 6 neck, 6 back (4 KayKit capes). |
| `world/farms.ts`, `world/farmKit.ts` | **Farms = levels (s9)**: `FARM_IDS` farm1 / farm2, `farmId()` = `?farm=` → `SETTINGS.farm` ('random' = new pick each load). **Switching = in place since s40** (`Game.switchFarm(id, role)`: `teardownWorld()` = every scene object the farm added removed + GPU buffers / textures freed (materials kept = shaders reused), `resetPhysics()` (a new Rapier world, `owners` / `SEE_THROUGH` / `WALKABLE` cleared), `resetG()`, `HANDS` / `SEATS` re-instantiated in place, googly eyes / detail chunks / `ORIG` / `resetFarmGlobals()` (farm 5's snowy trees, Bob's winter hat, the husky), Round / FarmMap / waypoint DOM `dispose()`, `audio.stopLoops()`; then `buildWorld(false)` + the online role again + the stage, behind the loader; a build that throws = the old reload). Solo = `gotoFarm(id)` (lobby farm card, saves, Next stage, admin → Farm; `?farm=` kept in the address). Online: the room carries the host's farm (`create` / `quick` send `farm`); a room whose farm differs (host's pick / Next stage, a friend's room, a room link) = `Lobby.farmTo` (messages arriving meanwhile wait in `later`); snapshots + inputs carry a world byte (`worldTag()` = farm index) so the other farm's packets are dropped. Still a reload: regroup without `stay`, the host's F5, `reloadOnFarm` fallbacks. `farmKit(scene, t, out, bounds, seed)` = shared helpers (`building` / `decor` / `fence` / `pen` / `prop` / `critter` / `outerFence` / `hedgeRing` / `surroundings` / `scatter` / `finish`). `FarmBuild.places` = named spots the logic needs (pond, well, coop / sheep pen / pasture rects, stash, road gate, dog patrol, admin teleports `tp`); `missions` = pranks this farm can roll, `featured` = its own ones (one of the 2 required each round). Decor / cover pieces are reusable too (`decorKit`, `coverKit`, `sunflowers(c, rect)`). |
| `world/farm1.ts` | **Farm 1** layout + `CHORES` on a clock (day loop, evening flashlight patrol, night = bed). Zones: garden, lawn (mowing), house door, mower spot, pond. |
| `world/farm2.ts`, `world/orchard.ts`, `world/bees.ts` | **Farm 2 — orchard & beehives (s9)** (Quaternius Medieval Village buildings: Inn = farmhouse, Mill, Stable, Sawmill = cider house, Gazebo = honey stand; `FARM2_MODELS` preloaded only on farm 2). **Orchard** (synced entity): 63 apple trees as instanced tree + fruit meshes; headbutt / punch / whack (`G.hittables`), sprint-ram (`onRam` on the trunk collider's owner) or a hard throw (`onImpact` in the step callback) shakes a tree → wiggle + rustle + noise 12 m, 2–3 apples drop (pool of 30 `apple` props, 4 per tree, fruit mesh hidden when empty), one golden-apple tree. **Cider press**: apples dropped in its tub wait there (`loaded`); grab the turning bar (crank, slow) and walk it round: an apple per half turn; the 6th pressed → a jug of cider (loot). **Bees** (synced entity): 6 hives; a hit / ram / throw → a swarm (≤3) chases the nearest pig or Bob at 5.3 m/s (> walk, < sprint), stings every 1 s (hop + squeal, drops what you hold; Bob: `stung()` = stagger, drops a pig), loses muddy pigs / pigs in the pond, a fart / stink cloud scatters it, sleeps at night; buzz = Veloren `bees_1.ogg` (GPL-3). Pranks: shake 5 trees, 3 apples on Bob, fill the press (6), lead bees to Bob, steal the prize honey pot / the golden apple. |
| `world/farm3.ts`, `world/dairy.ts` | **Farm 3 — dairy & cheese + the bull (s10)** (`FARM3_MODELS`: Quaternius Medieval Village House_1/2, Blacksmith = creamery; Quaternius `Bull` GLB + brass nose ring). **Cheese hill** = `Terrain.hill(x, z, r, h, flat)` (flat top: 4 cheese wheels on edge + the prize cheese; a push sends a wheel rolling down). Props: `milkChurn`, `cheeseWheel` / `prizeCheese` (shape `'wheel'` = round cylinder along x, rolls), `redRag`. **Dairy** (synced entity; `CritterBrain` of the bull via `Critter.brain`): bull notices a pig in his paddock (15 m) / anyone holding the red rag (26 m) / a rag on the ground / Bob once loose → `notice` → `paw` (1.4 s, dust + steam) → `charge` (9.2 m/s, turns 0.95 rad/s: dodge sideways) runs over pigs (ragdoll), props, cows (tip), closed gates (smash → loose), Bob (`Farmer.bullHit` = flung + down, then 35 s calm) → `rest`; slows on a fence = `dazed`. A pig ram / hit = `provoked`. Churns knocked over (tilt) spill → milk puddles (8, 75 s); Bob walking in one `slip()`s (down), pigs sprinting / standing slip. Cows: ram / any hit = `Critter.tip` (6.5 s on her side). Rolling cheese into Bob = `cheesed` (stagger / down with the prize). Pranks: bullBob, bullOut, cowTip (3), cheeseBob, prizeCheese, spillMilk (3), milkSlip. Sounds: 0 A.D. cattle (bull, played low), Wesnoth tusker charge, Animalia cow hurt, VoxeLibre milk + splash (CC0). |
| `world/farm5.ts`, `world/winter.ts` | **Farm 5 — winter farm (s12)** (`FARM5_MODELS`: Kenney Holiday Kit in `assets/winter` — decorated tree, candy canes, sled, snow forts; Quaternius snowy trees / rocks (`PALETTE` `SNOWY` brightens their snow); husky (`HUSKY` swapped into `GLB_ANIMALS.dog`), reindeer = Quaternius Stag + Deer (`rename` maps their unnamed materials)). `Terrain.snow` (snow texture, shovelled paths = dirt, snowy fields), `snowyForest()` (snow caps on every blob tree / bush / hedge), `DayNight.winter` (pale sky, snow bounce light, `SnowFx` flakes, 0 A.D. wind + gusts instead of birds), Bob's bobble hat + scarf (`BOB_STYLE.winter`). **Winter** (synced entity): rinks on `Terrain.flatten` spots (`G.iceAt`: pig accel ×0.1, Bob ×0.14 and `slip('ice')` when > 3.1 m/s), the ice-fishing hole (props sink = prank, pigs pop out, `Farmer.dunked()`), **hoofprints** (instanced ovals, fade 55 s; every browser makes its own) → `G.clues`: Bob sees a fresh trail (< 30 s) → walks to its end (`bob.tracks`, not into the sty), snowball piles restock smashed snowballs, rolling snowballs grow on fresh snow (r 0.42 → 1.25, `setRadius`/`setMass`, ≥ 0.75 bowls Bob over), Bob's prize snowman (static until hit / rammed / thrown at → 3 rolling ball props; Bob rebuilds it as a `G.jobs` job). Wallow on snow = white `muddy` coat (camo ×0.5 on snow). Pranks: snowballBob (4), bigSnowball, snowmanDown, bobIce (slip or dunk), iceHole (3), bigPresent. |
| `world/farm4.ts`, `world/pumpkins.ts` | **Farm 4 — pumpkin night (s11)** (`FARM4_MODELS`: KayKit Halloween Bits in `assets/halloween` — autumn pines, dead trees, graves, crypt, iron fence; Quaternius House_1 = farmhouse). Played at NIGHT: `FarmBuild.clock` (start 19:30, `G.secsPerHour` 62 → the round ends just before dawn), `darkNight` 0.5 (`DayNight.darkNight`), `wolfHours` [0, 4], `noMods` ['market']. **Jack-o'-lanterns** (`Pumpkins`, synced entity: lit string + catapult): 23 carved pumpkins = switchable lights (`DayNight.addLight` → `Lamp.k`), glowing faces (the atlas' dark face triangles, one InstancedMesh) + additive ground pools; `G.litAt(x, z)` = in a lit pool (r 4.4, + porch / lane lamps `fixedLit`) → at night Bob sees that pig with `VIEW.lit` (wide, 24 m) instead of only his flashlight beam. Snuff = headbutt / punch / whack (`G.hittables`), ram (`onRam`), thrown thing (`onImpact`), fart / bang cloud nearby. Bob relights one he sees dark ≥ 4 s (**generic farm jobs**: `G.jobs` sources → `BobJob` → state `job`, fix pose; `Farmer.looksAt`, `jobNow`). **Catapult + mortar** (s52; user: "I meant only the NAME" → both): the wooden **catapult** (`Catapult`, centre, aimed at the porch; Hebrew name = "מרגמה", user's pick) — anything ≤ 60 kg in the basket flies when the frame is hit / F next to it; and the **mortar** (`Mortar`, Hebrew "תותח", south-west by the yard, aimed at Bob's prize pumpkin = his evening stop): a fat iron barrel on a wooden bed, a pig jumps in over the low front lip, F / a hit = fuse 1.1 s (a `G.flames` source) → BOOM (recoil, flash, smoke, noise 30 m, pigs come out sooty), a higher lob (`PUMPKIN.arcT` + d / 30 s). Each has its own red X (`zoneHit` 4.5); `Pumpkins.launchers()` = both; BOTH count for `catapultBob` / `pigLaunch` (texts name no device; the arrow = the launcher whose X Bob is in, else the X nearest Bob / the launcher nearest me). Ram the side = turn ±0.32 rad; Bob in an X at the shot = `homeIn` (every step the sideways speed eases toward meeting him where he'll be: hits a walking Bob); else aim assist ±0.62 rad / 10–46 m; → `Farmer.catapulted()` (stagger). Admin: catapult:* / mortar:*. Props: `patchPumpkin(Y)` (fragile 8 m/s), `giantPumpkin` (140 kg ball r 1.0, `PropDef.r` / `damp`, roll it home; Bob doesn't tidy props > 60 kg), `candyJar`. Corn maze (`maze()` DFS + loops, soft cover walls, trophy in the middle), old family plot. Pranks: lanternsOut (6), catapultBob, pigLaunch, giantPumpkin, pumpkinSmash (5). Bob dozes on the porch (view `nap` also at night, flashlight off). |
| `world/cover.ts`, `world/hideouts.ts` | **Hiding (2026-11-13)**: `G.cover` = soft cover (bushes / corn / wheat: no collider, pigs walk in; Bob's sight ray through it is blocked, a pig inside is found only ≤1.7 m, or ≤5 m if moving; standing pigs poke their head over wheat / small bushes — `sightPoint`). Fast moves inside rustle (sound + leaves + `G.noise`). `hideouts.ts` places big bush clusters (`Forest` 'bigBush'), the east wheat field, a 2nd corn patch, climbable straw-bale stacks, log piles / crate stacks / sacks / fallen logs / farm stands (Quaternius CC0, `assets/cover`). Rail fences are `SEE_THROUGH` for Bob. |
| `world/decor.ts` | Lantern posts (lamps), duck pond (washes mud), laundry line, scarecrow + crow, beehives + bees, picnic table, outhouse, mailbox, rocking chair, pumpkin patch, trough. |
| `world/daynight.ts` | Clock → sky / sun / moon / stars / fog / light palette, lamps, day birds ↔ night crickets, rooster at dawn, dusk/dawn events. |
| `world/animalGlb.ts`, `render/googly.ts` | Pack animals (Quaternius Ultimate Animated Animals: cow, dog = Shiba, wolf, 2 horses, donkey, alpaca): one vertex-coloured SkinnedMesh each, mixer clips, neck + upper legs = ragdoll parts, goofy (`GLB_ANIMALS`: head scale, eye size, recolours). Googly eyes for every animal = 2 InstancedMeshes (pupils slide with gravity / inertia). |
| `game/markers.ts`, `game/lockpick.ts` | (s29: the lock = HOLD RMB / LMB / Space at the latch, a bar fills ~0.75 s per pin; no puzzle) **Markers** (2026-11-13 s4): bobbing arrows over loot (gold, value ≥ 25, bigger ≥ 60) and over what an open prank is about (pink), seen through walls, one `Points` draw call; waypoints (where the thing you hold goes) live in `round.ts` (`targetFor` / `wherePos`). **Lock-pick**: the cage latch is a pin-tumbler timing puzzle on the player's screen (RMB at the latch; LMB / Space when the pin hits the gold band; a slip = loud clank + `G.noise`); result → input press `pickP` / `pickFailP`, host opens (`Cage.canPick` / `pickOpts`: inside = 6 pins, standing = wider band). |
| `world/landmarks.ts`, `world/funProps.ts` | Big places (s4): hedge maze NE (colliders, trophy on a plinth), sunflower field N (soft cover 2.4 m), junkyard SW (Kenney car kit sedan / van / delivery / truck + tyre stacks), greenhouse W (glass = `SEE_THROUGH`, 8 flower pots). Procedural prank props: egg, gnome, Bob's undies, pie, flower pot. Breakables: `PropDef.fragile` (m/s) → `Prop.smash()` (hidden like banked, `smashed` event). |
| `game/round.ts` | **M5 round**: stash pit in the sty (loot dropped there is banked: `Prop.value`, hidden, synced), quota (400 + 200 / extra player; solo = you only), 2 required + 2 bonus pranks from a pool, escape phase (all pigs to the stash), timer (`ADMIN.roundMins`, 10), 3 grills = busted, results (stars, coins → `SETTINGS.coins/xp`), `Game.restartRound()` resets the farm. Synced as an entity (`entities()` after the cage). |
| `world/animalModels.ts`, `animals.ts` | Procedural round animals (hen, chick, cow, dog, cat, bunny, wolf, sheep, duck) + `AnimalVisual` (walk/hop/peck/wag/flap). `Critter` (wander, flee pigs & wolves, hens roost at night, dog barks at wolves → wakes Bob), `DecorAnimal`. **Alarm birds** (`BIRD`, s6): rooster (coop) crows at a pig holding / standing / sprinting ≤9 m (any ≤3.5 m) → `G.noise` 34 m at the pig, every 10 s; 3 turkeys (garden, ×1.4 scale, fan tail pops up with `excite`) gobble at a pig ≤6 m and charge 4.3 m/s for 6 s, peck = shove + you drop what you hold; fart scares them, asleep at night; Animalia turkey sounds (MIT). **Guard dog** (`dogBrain`, `DOG`): alert 2+ = off the leash (patrols the farm), sniffs pigs (11 m open / 4 m in a bush, rail fences don't block), stands next to the pig barking, `Farmer.tipOff` every 3 s, gives up after 12 s; a fart scares it off; a **bone** prop a pig moved / carries → fetch + chew 14 s (take it → it follows you). |
| `game/modifiers.ts` | **Round modifiers** (2026-11-13 s6): one per round (`rollMod`, weights; admin forces one / `ADMIN.mod`), `G.mod`, synced in the round's strings: **rain** (grey sky, `render/rain.ts` streaks, 0 A.D. rain loop + thunder + lightning flash in `daynight.applyWeather`, Bob sight ×0.75 / hearing ×0.7, wallow anywhere = mud), **fog** (fog 3–62 m, sight ×0.6, ink lines fade with the fog: `InkOutline.setFade`), **grumpy** (alert floor 1, heat ×1.4, slap 55 %, no dancing, loot ×1.25, storm cloud over Bob), **market** (Bob walks to the south gate 9:00, state `away` like sleep until 13:00, the dog guards meanwhile, `tipOff` while away → he searches there when back; quota +150). |
| `world/traps.ts` | **Bear traps** (pool of 4, one synced entity after the round): a `Carrier` (code 20+i) — snaps a pig by a hind leg (grip joint), mash Space (10, muddy 6) or a teammate grabs the top jaw (`jaw` lever handle, s18) and pulls it up (≥ 1.1 rad); things thrown on it set it off; sprung traps vanish after 20 s; `G.traps`. |
| `world/gates.ts` | **Pen gates** (s7: sty, chickens, pasture, garden, sheep; defs from `pen(..., gateId)` in farm1): real hinged leaf (dynamic body + revolute joint; limits / motor per mode; Bob's capsule doesn't collide with it). `shut` = latched (RMB / LMB at the latch) · `locked` = Bob's padlock (lock-pick puzzle, 2 weapon whacks, or ram) · `free` = swings (pen animals amble out: `Critter.pen` → `Gate.wander`; once out they graze outside till the round ends) · `broken` = rammed off its hinges (leaf tumbles, `gateBroken`). Bob opens gates he walks through and shuts them behind him (padlocked at alert 1+); `gate` state: sees one left open / smashed → closes / hammers it (6 s, busy view); alert 1+ padlocks a latched one every 18 s. Sty is never padlocked. One synced entity per gate (body + state). |
| `world/wolf.ts` | Night wolves (`WolfPack`, 21:00–04:30): slip under the fence, chase pigs, bite + drag them off the farm (mash to escape, ram / punch / fart scares them, Bob shoos them), leave at dawn. |
| `world/cage.ts` | Bob's cage + BBQ (`ADMIN.bbqTime`, default 90 s); latch (standing ×2), ram bursts the door. |
| `world/terrain.ts`, `nature.ts`, `props.ts` | Ground (splat map, `mudAt`), instanced trees/bushes/hedges, `Prop` + `PROPS`. |
| `farmer/farmer.ts` | **Bob** brain (tune in `BOB`): clock routine, suspicion (only un-piggy acts he SEES raise it; drains slowly out of sight), noises, chase → lost you → **hunt** (`search` state: checks where he lost you + nearby hiding spots, looks around, recognises you ≤9 m, gives up when suspicion < 0.3), **tidy** (puts stolen loot he sees lying around back home), **alert level** (`ALERT`: heat 0–100 from alarms / hits / pranks / escapes, drains when quiet; 1 wary = hears / sees / hunts more, 2 = pitchfork reach + guard dog + bear traps at hot spots (`setTrap`) + patrols all night, 3 = rock-salt shotgun `aim`→`shoot` cone knock-back + runs faster; round floor 2 in the last 2 min; HUD meter under his chip, red face, music rate), chase, grab (windup/lunge) **or slap** (30 %, insult toast, taunt), carry (grip: 24 mashes, drains, shakes every 2.2 s), cage, dance (random / after caging), lawn mowing, flashlight at night, sleeps in the house (noises wake him), shoos wolves, poise → stagger / knock-down. |
| `farmer/farmerModel.ts`, `farmerVisual.ts`, `mower.ts`, `nav.ts` | Procedural Bob + tools (bucket, can, axe, mug, hammer, paper, flashlight, shirt) + poses (ride, slap, taunt, 4 dance moves, read, laundry…); ride-on mower (cuts `Grass` via a mow texture, regrows); nav grid + A*. |
| `render/` | `gfx.ts` (renderer / sky / stars / moon / lights / post, `apply(opts)`, dynamic resolution), `quality.ts` (presets, GPU detect), `batch.ts` (`instanceStatic`, `rigidSkin`, `cullDetail`), `toon.ts`, `grass.ts` (wind, pushers, mowing, `setLevel`), `fx.ts`, `textures.ts`. |
| `core/` | `physics.ts`, `input.ts`, `audio.ts` (buses sfx / ambience / music, loops), `sounds.ts` (sound manifest + OPTIONAL list), `assets.ts`, `synced.ts`, `util.ts`. |

## Controls
WASD move · mouse look · Space jump · **RMB grab / drop** (user 2026-11-13) · **LMB click = hit** (punch standing, headbutt on four legs,
weapon whack, bash with what you hold) · **LMB hold = wind up + throw** what you hold · Shift sprint · Q fart · C wallow (hold = play dead) ·
E stand · **F use** (radio, TV, phone, bell, press…) · **wheel click = ping / mark** (s55) · T oink (**×3 = call Bob**, s59) · **U first / third person** · **B tap = a random dance** · H controls · M sound · P next graphics preset · Esc menu / **closes any open overlay** · `` ` `` admin.
**s29: LMB click with something held = throw it (hold = further); hold LMB on a crank = it turns; padlocks = hold RMB / LMB / Space.** **LMB click with a snack = eat it / light a cigarette** (a click up to 0.45 s; highlighted prompt). **B hold = dance wheel**, **G = pass what you hold**, **X = pocket it / take it out** (s32), **Q while very drunk = throw up** (blasts you backward). **LMB close to a cup / plate / pot = pour what you hold into it** (s56), **R hold = tip** (wheelbarrow), **mouse wheel = reach further / back** (s18). The crosshair aims your hooves (what you hold goes there; RMB takes what it's on: things, machine parts — cranks, levers, the bolt, the plug —, dispensers). RMB at a latch = open it (no grab there). Lobby: WASD on the screen, the pointer aims (grab / hit / throw toward it).
Gamepad: A jump, B fart, X wallow, Y stand, LT grab, RT hit / throw, LB sprint, L3 oink, R3 use (F), RB tip (pour), D-pad up / down reach, D-pad ← dances (hold), D-pad → pass (nobody close = pockets), View = first / third person, Start = menu. Menus: D-pad / left stick + A / B, LB / RB tabs (`padNav.ts`); lobby: D-pad = menu ring, Start = PLAY, View = dances. Input `Button`s
`grab` (RMB) + `attack` (LMB) + `tilt` (R); `PigInput` has `attack*` + `pickP` / `pickFailP` (12 press bits on the wire) + the aim / reach bytes.

## Legacy
The Unity project (`Assets/`, `ProjectSettings/`, …) is kept untouched as reference. Its art/audio is reused by the fetch scripts. Don't edit it.

## Roadmap (web)
1. ✅ **M1**: web skeleton, cartoon Farm 1, procedural pig, props, critters, HUD, Pages workflow.
2. ✅ **M2 Farmer Bob**: routine, suspicion, chase, grab, carry, cage + BBQ, rescue, poise, fart cough.
3. ✅ **M3 Living farm (2026-11-12)**: real sounds, EN/ES, HUD cleanup + settings + admin, standing rework, Bob slap / dance /
   mower / night routine, day/night + lamps, wolves, round animals, wardrobe, farm dressing.
4. ✅ **M4 Online (2026-11-12)** 4 players: server (Google / guest, rooms, relay), lobby, P2P + relay, host snapshots.
   Google Client ID is set (config.ts + server.js). OAuth consent: publish with name + email + home page + privacy link,
   never a logo (a logo triggers Google verification). Server live on Render: `wss://porkour-server.onrender.com` (auto-deploys from main; the sandbox proxy blocks
   onrender.com, so it can't be reached from here).
5. ✅ **M4.5 Real physics (2026-11-13)**: ✅ pigs (parts, joint grab, swing throw, pig grabs pig by the scruff), ✅ Bob
   (ragdoll knock-down, carries pigs dangling from his hands, real shakes), ✅ animals (limp head + legs when tumbling / held),
   ✅ wolves drag pigs by a jaw joint, ✅ client-side prediction of your own pig online, ✅ (s47–s49) grabs / holds
   predicted on the player's side, wolves' own ragdoll, Bob's stagger as physics.
6. 🟡 **M5 (2026-11-13)**: ✅ loot + stash + missions + round loop + results (coins saved). Left: weapons, Bob tidies loot back,
   more pranks; then alert levels, dog helper, traps, modifiers, more farms, shop (coins are already saved).
   2026-11-13 (session 3): ✅ hiding spots + Bob hunt/search, ✅ Bob tidies loot back, ✅ weapons (pan / shovel / sword / axe:
   click = whack, poise 50–60, break after 3–4 hits on Bob), ✅ pranks: sheep out, hay bale in pond, lose Bob,
   whack Bob, hen in pond. Session 4: ✅ markers / waypoints, lock-pick puzzle, landmarks, 8 more pranks, breakables.
   Session 5: ✅ alert levels 0–3, guard dog + bone, bear traps, pitchfork, rock-salt shotgun.
   Session 6: ✅ round modifiers (rain / fog / grumpy Bob / market day), ✅ alarm birds (rooster + turkeys).
   Session 7: ✅ pen gates (latch / padlock / ram), Bob shuts + padlocks + repairs them, animals walk out of open pens,
   pranks "let 2 big animals out of the pasture" + "ram down a gate", 2 prize pumpkins in the garden.
   Session 8: ✅ shop (wardrobe prices + level gates, player level from XP, gadgets: cherry bomb, stink bomb, bone,
   lucky horseshoe, skeleton key).
   Session 9: ✅ farms as levels (farm kit + registry + picker, online room farm), ✅ **farm 2: orchard & beehives**
   (shakeable trees, apples, cider press, angry bee swarms, golden apple, honey, 6 new pranks).
   Session 10: ✅ **farm 3: dairy & cheese + the bull** (charging bull + red rag, cow tipping, spilled milk slips,
   rolling cheese wheels off cheese hill, prize cheese, 7 new pranks).
   Session 11: ✅ **farm 4: pumpkin night** (whole round at night, jack-o'-lanterns = light Bob sees you in, snuff them,
   Bob relights; catapult for pumpkins / hens / pigs; giant prize pumpkin to roll home; corn maze; 5 new pranks).
   Session 12: ✅ **farm 5: winter** (ice + fishing hole, footprints Bob follows, snowballs, growing snowballs,
   prize snowman, snow coat, reindeer, husky), ✅ **HUD text pass** (icons instead of sentences, see "Less text").
   Session 13: ✅ **Fortnite-style lobby** (movable pig on a stage, party, online room on the stage), ✅ **pig arms**
   (elbows, hoof hands, IK), ✅ **snacks** (food cans with boosts, cigarettes), ✅ coloured mission arrows (one per
   mission, next step only), ✅ Bob dances next to pigs, ✅ full screen, ✅ simpler settings.
   Session 14: ✅ **Bob's outhouse** (toilet breaks = breathing window on every farm; bolt him in, tip it over with him
   inside; 2 pranks), ✅ **heavy loot: Bob's safe** (two pigs drag it together, or one pig on spinach; bonus prank).
   Session 15: ✅ **Bob's phone** (calls = breathing window; unplug the jack mid-call; prank-call him from the payphone
   and oink), ✅ **more heavy loot**: old TV (screen cracks if dropped / hit) + grandfather clock (bongs every hour).
   Session 16: ✅ **Bob speaks** (hillbilly voice lines: chase, anger, insults, "Yessir" on a catch, "Bye bye" at the cage,
   "Hello?" on the phone, his cough), ✅ **Bob's siesta** (hammock nap: flip him out, paint his face with mud).
   Session 17: ✅ **admin rework** (tabs, fly, ghost, jail / freeze / launch players), ✅ **chain modes**: farm 6 cannabis
   farm + farm 7 wheat & beer (production chains with station mini-games, high / drunk effects, balance log, visions,
   challenges), Bob "chill" by default there (user still deciding whether Bob chases in these modes).
   Session 18: ✅ active hands (physical chains, reach, pouring, sockets), story saves, owner mode.
   Session 19: ✅ first person by default in the chain modes (V switches), ✅ real wheelbarrow + intake grate & belt.
   Session 20: ✅ Bob's coffee break (spike his coffee), ✅ land mines → bacon, ✅ pig HP + the gulag, ✅ emote wheel + 6
   dances, ✅ smoking lounge (couch / armchair / beanbags facing the camera, pass, TV), ✅ vomiting (beer), ✅ living eyes,
   ✅ physics NaN fix + watchdog (likely the "freeze"), lock-pick / Bob's aim / snack prompt tweaks.
   Session 21: ✅ furnished interiors (walk-in houses / barns get furniture you can sit on, drag, steal; lamps, fridge,
   washer, toilet), seats shared registry, dynamic-resolution hitch fix.
   Session 22: ✅ **maps that differ in shape** (farm 2 = terraced hillside, 3 levels, stone walls, ramps, a stream with
   2 waterfalls; farm 3 = a river splitting off the bull's corner, cart bridge + stepping stones, valley hills; farm 4 =
   a bog with murky pools, boardwalk, wisps, frogs; farm 5 = a big frozen lake + a snowy mountain + mountains around),
   ✅ **11 new missions** + 3 bonus per round, ✅ **performance** (lighter ground mesh, water lookup grid, measured Auto
   graphics), bull's giant nose ring fixed, beds easier to sit on.
   Session 23: ✅ **full controller support** (pad glyphs everywhere, menu navigation, lobby, pad keyboard, rumble),
   ✅ **barns opened** (farm-pack barns on farms 1–5 are walk-in + furnished), ✅ **interiors with things to do**: TV,
   radio (Bob lure), oven pies, bubble bath; 3 new missions (radioLure, pieBob, bubbleBath).
   Session 24: ✅ **pause menu** with "main menu" (+ confirm), ✅ **universal icons** on every menu (settings, controls
   page, lobby tabs, online panel, results), ✅ **record player** (Bob dances to it = a breathing window, mission discoBob).
   Session 25: ✅ **sinks + floods** (Bob slips), ✅ **fireplace**, ✅ **fart + fire = fireball** (grill / fireplace / oven /
   lanterns / cigarettes; Bob's sooty face), ✅ Bob **steps up low ledges** (barn floors 0.22 m: he couldn't get into barns),
   ✅ **nav fix**: buildings on hills (> 3 m) had no walls in the nav grid (houses on farms 2 / 3 / 5); rooms need a real
   roof + walls, ✅ admin tiles all the same rectangles (user).
   Session 26: ✅ **walk-in farmhouses** on farms 1–5 (built from code, a look per farm, 4 furnished rooms, open
   windows, cutaway roof), ✅ **Bob sleeps in his bed** (sneak in, mud his face, tip him out, steal his piggy bank),
   ✅ furniture without loot arrows.
   Session 27: ✅ **Bob's lunch in his kitchen** (pull his chair, steal / spike his plate, the stove = a fireball
   flame), ✅ kitchen / barn tables: the 2.65 m oval table had a round 2.65 m collider that shoved its chairs away
   (box now, chairs along its long sides), ✅ Bob ignores his own clatter (bumped furniture, his clock at home).
   Session 28 (user: "polish, performance, 4 of us online tonight — cover every case"): ✅ **reconnect** (seats held
   40 s, auto-rejoin, the host's blip, server restart → room comes back, host F5 = regroup), ✅ **lag guards** (stale
   inputs, send backpressure), ✅ found + fixed: **two regroups / farm switches within 45 s closed the room** (an
   earlier switch's timer), ✅ found + fixed: **a slow reload into the room (end game / farm switch / host F5) could
   throw a player to the lobby without the room** (the page's own socket close counted as "disconnected" → back to the
   lobby 2.5 s later, overtaking the reload; old bug), ✅ **duplicated tab** can't steal / fight over a seat,
   ✅ **shaders precompiled at load** (no first-sight hitches), ✅ 4-browser test of 18 cases + a no-duplicates check after each.
   Session 29 (user tested online, at 93 % of his week: "fix the freeze first, make the controls simple"): ✅ freeze
   guards (NaN-proof controls, NaN watch also on ragdoll parts / rotations, a frame error 15× in a row = let go of
   everything + an on-screen ⚠ line; the freeze itself did NOT reproduce here), ✅ **prompt pills = icon + one short
   word** (`pill()` in hud.ts, `WORD` map, `pw.*` strings; "Hold: throw"), prompts moved to the bottom (above the
   rings), key caps + ring labels in system bold, `font-synthesis: none` (the body font has no bold → fake bold smeared:
   the font pick = not bold), ✅ **LMB click = throw** what you hold (weapon: click = whack), ✅ **hold LMB on a crank =
   it turns by itself** (`Handle.auto`; no circling the mouse), ✅ arms / neck stretch by themselves to reach
   (`HANDS.ext` = 1 with empty hooves; the wheel is optional, out of the help card), ✅ **padlocks = hold RMB / LMB /
   Space** (the pin puzzle is gone), ✅ another cigarette from the pack while smoking, ✅ G pass shown only when it
   works, ✅ weed: watered plants show a clock + seconds (not the can again), ✅ **round end = everyone back in the sty
   for 5 s** (🏁 countdown, walk out = keep going for bonus), ✅ Bob can't re-grab a pig for 4 s after it gets free,
   ✅ a player in the shop / menu when the host starts is pulled into the round.
   Session 30 (user: "Bob latches onto a pig that does nothing; he must calm down with time"): ✅ **blame** — a hit is
   pinned only on a pig right next to him (≤ 2.8 m) or one he saw ≤ 2.5 s ago up to something (`Farmer.culprit`);
   nobody = he looks round where it came from (mines / fireballs blame nobody; before: the nearest pig within 6–12 m,
   even for his own step on a mine), ✅ **chase limit** — `BOB.chaseMax` 26 s (+6 / alert level) of chasing one pig
   (tally fades 0.5 s/s) → pants, gives up (`bobGaveUp` = counts for loseBob), that pig gets a **breather**
   (`calmUntil`, 20 s: its suspicion capped under the "?" line; hitting him / his trap / a catch breaks it); every
   give-up (search over, fist, slap taunt) = a short breather + low suspicion (was 0.45 = straight back to "?"),
   ✅ **"recognises you" only for a pig he chased and lost** (`huntKnown`) — not one he only glimpsed being odd or
   the dog barked at (those: what it does when he gets there counts), hunts shorter (decay 0.05, max 35 s),
   sprinting weaker (0.15), a tumbling / flung pig isn't suspicious, ✅ **Bob's plate = loot to the stash**
   (mission `lunchSteal` ticks when it's banked, waypoint + icons show the stash).
   s30 fix (user screenshot): **holding a pig / an animal in the cannabis / beer modes crashed the HUD every frame**
   (⚠ "reading 'item'": `Chain.itemIcon` read the held thing as an item; lobby + play) → only items are asked now.
   **Later (user s29, "keep for later")**: guided steps everywhere (the game shows the next step of a mission as you
   go — "I watered it, now what?"; things you pick up must say what they do), the grinder turnable any way, food
   boosts = a visible temporary "rush mode" on screen (fast run, strong fart…), **loot pockets** (pick up and keep
   cigarettes and other things), snow sleds you ride (a fart = boost), and generally interaction with many more things
   ("one of the main problems").
   Session 31 (user away from a PC for days: "switch the server as agreed + the early-access code"): ✅ **Frankfurt
   server** (second Render service in render.yaml, the game tries it first, Oregon = fallback), ✅ **early access**
   (12 tester codes, gate screen, server check, owner panel shows tester #).
   Session 32 (user: "do everything that's left, then test everything — no crashes, connections fine, smooth"): ✅
   **TURN** ready (needs the user's Cloudflare keys on Render), ✅ **unreliable snapshot channel + acked deltas** (no
   freeze on a lost packet), ✅ **pockets**, ✅ **rideable sleds** (farm 5), ✅ **rush mode** on screen (coloured
   edges, the boosted ability glows, a countdown ring, speed lines + wider view on energy), ✅ cranks turn **any way**
   (circle either way or just wiggle), ✅ **next-step guide** above the prompts (`Round.renderGuide`: the mission whose
   next step just changed / counted up, or the one the thing in your hooves is for) + held things show where they go
   (`goal` pill), ✅ **Bob's shower + mirror** (morning + evening, cold-water + towel pranks).
   Session 33 (user: "move to Cloudflare like the food truck"): ✅ **server on Cloudflare** (Worker + Durable Object,
   same logic as the Node one = `hub.js`; Render = fallback). Live since 2026-12-08.
   Session 34 (user: "perfect Hebrew, everything, RTL everywhere"): ✅ **Hebrew** — all 1,137 strings (`i18nHe.ts`),
   RTL layout (mirrored panels, logical CSS), Hebrew title font, the cage's sign. Checked headless: gate, lobby,
   settings, controls page, wardrobe / shop, online panel, saves, in-round HUD + missions, admin.
   Session 35 (user's long list, 2026-12-14, IN PROGRESS): ✅ hold-Shift sprint with stamina, ✅ Bob's grab = arrow keys
   QTE (s37: fixed mid-screen, 4 arrows) (WASD / arrows / stick flick, `PigInput.dirP`), wolves / traps = hold LMB, ✅ pig pickup cooldown 6 s,
   ✅ cage: caged pig gets an arrows lock, outsiders free him with 6 LMB clicks (`CAGE_CLICKS`), ✅ gulag card (why you
   died + the jobs), ✅ missions always doable (`Round.keeps` = the stash never banks a mission item, `restock` puts
   lost / smashed ones back, the loo / nap / lunch come again while their mission is open, loo every 90–120 s + timer
   sprite over the outhouse), ✅ payphone = walk up + RMB, ✅ catapult = lure Bob into the red zone, RMB fires, homing,
   ✅ danceBob easier, ✅ HUD declutter (pills = icons only except X pocket; loot arrows only ≤ 11 m; "take X → Y" line in
   the mission list; progress bar under each mission; the arrow on the first line), ✅ pause menu: click outside =
   resume, full screen = a button, ✅ always online (Google sign-in first, auto room, no back button while connecting;
   friend code in the party), shop = "coming soon", ✅ longer stun from weapons (×1.8) and fireballs (×2.6), metal pipe
   sound hook (`metalpipe`, user's file), ✅ 3 more grills per farm (`world/grills.ts`) + a cherry bomb by each (back
   60 s after it went off). ✅ (a) sounds: positional sounds / loops go silent past 95 m (the farm was heard
   in the lobby, the mower / bees as a far "helicopter" drone), props clink only on a real knock (|Δv| > 0.7: rolling /
   jittering things clinked 8×/s), a knocked-over container spills only over something that takes it (Bob bumps his
   kitchen table → the hot sauce emptied itself), the farmhouse table's decor no longer spawns on the bottle;
   ✅ (b) **farm map** (`game/farmMap.ts`): Tab (pad: hold View) = the farm rendered once from above (ortho, daylight,
   nothing moving) + ink edges, pins: me (arrow), pigs (pig face in their colour ring), Bob, stash, cage, missions (map
   pins in the mission colours; NO loot — user: too busy), mission list + switches `SETTINGS.hudList` / `minimap`;
   minimap (heading-up circle, 42 m) under the timer; the missions column is on the RIGHT now, no box (user).
   ✅ (f) **friends** (user 2026-12-14: "easy games with friends"): `server/friends.js` (Google accounts only: a username
   you can change = the in-game name, a unique 6-digit `#id`; search by name / #id, requests, the list with live presence
   = online / in the lobby / playing / how full / in your room, invite to my room, ask to join theirs → the other side
   gets a popup ✓ / ✕ → `fgo` = reload into that room; spam guard: one request / 2 s, the same one to the same pig / 30 s,
   answers valid 60 s, the button shows ✓ sent + a countdown / ✕ declined / ✔ accepted). Accounts persist in the
   Cloudflare Durable Object storage (`a:<uid>` keys; Render = memory or `DATA_FILE`). UI `net/friends.ts` (top-bar
   "Friends" button with a red badge for requests, the party's free seats open it, popups `#fpops` work in a round too).
   Tests: `npm test` friends block (both targets); `TEST_ACCOUNTS=1` server + `?testacct=NAME` = a fake Google account
   (local tests only), scratchpad `fr/fr.cjs` = 2 browsers (request → accept → invite → reload into the room).
   ✅ (d) **Hebrew pass**: instructions in spoken future-tense imperative (תזרוק / תלחץ / תגנוב, not the formal זרוק / לחץ
   mixed with them), buttons + menu tiles as nouns (יציאה, הצטרפות, סגירה, טעינה), prompt pills as infinitives (לזרוק,
   לתפוס; "בהחזקה: לזרוק"), a few literal phrasings fixed. Keep new Hebrew strings in that style.
   **Left**: (c) **lobby without reloads** — done s38 (room switches) + s39 (end game / leaving mid-round) + s40 (farm
   switch / Next stage / a friend on another farm); only the host's F5 / closed tab still reloads (by nature).
   Session 36 (user: "start with what you think"): ✅ **desktop app** (`desktop/`, see the Desktop paragraph in Tech),
   ✅ **sign-in passes** (server-signed, 30 days, sliding: Google stays signed in without a fresh token — needed by the
   exe, helps the web too), ✅ the server asking for a code (exe's first start, a code taken back) = the same lock card
   as the gate (user: "the screen that was, much prettier" — never the online panel's error text).
   Session 37 (user list, 2026-12-14): ✅ minimap redrawn every frame (was 15/s = "low FPS"; mission pins 4/s),
   ✅ missions + minimap stay on the RIGHT in Hebrew too (`justify-content: right`), ✅ FPS switch on the main settings
   page (chip under the clock), ✅ **Bob's outhouse only while `looTip` / `looLock` is open** (`Farmer.looPick`; admin
   `looNow` ignores it) and an empty hut only wobbles (rock capped 0.8: it tips only with Bob inside), ✅ **Bob's grab
   = 4 arrows** (3 muddy; wrong −1, shake −1 / 3.4 s, `qteTime` 1.8) **fixed mid-screen** with a dot per arrow (`#qte`),
   ✅ **throw arc** (`game/throwArc.ts`): hold LMB with a light thing = dotted ballistic path + landing ring, distance =
   camera tilt (`Pig.aimC`: look further = further; fixed elevation `PIG.throwArc` 0.6; lobby keeps the timed charge),
   the bottom charge bar is gone, ✅ RTL placeholders, ✅ admin trimmed (cage release = first tile of "Me"),
   ✅ "back to the room — all together" / "switching farm" toasts gone (the loader shows instead), ✅ **loader**
   (`game/loader.ts`: bouncing snout; `busy(job)` for graphics changes — shaders precompile behind it
   (`Game.applyGfxBusy`); every page change via `beforeunload`), ✅ click outside closes the wardrobe / online panel
   (`askLeave` card when trying on an unbought item), ✅ cage rescue from outside: LMB or RMB, each click rattles the
   door + big sparks, prompt = one LMB + a bar (two LMB icons read as "both buttons"), ✅ map (Tab): pockets under the
   missions (3 slots, pictures + names), ✅ map: mission pins static, none on top of Bob, **my marker** (`game/waypoint.ts`:
   click the Tab map = a cyan flag there, click it again = gone; in the world a light beam + ground ring + a screen
   flag with the distance, stuck to the screen edge when off screen; gone within 4 m; local to me, not shared),
   ✅ **close game** tile in the pause menu (+ "are you sure"; browser → `bye.html`), ✅ desktop 1.1.0: in-game updates
   + assisted installer (see the Desktop paragraph).
   Session 38 (user: "continue" → lobby without reloads): ✅ **switching rooms without a reload** on the same farm,
   in the lobby. Into a friend's room (code in the party, friends' invite / join request, `Lobby.joinIn`): `online.join`
   while still in my room (the server leaves it for me) → 'joined' → `Game.switchOnline()` (host's background ticks off,
   `net` → null, every hold released, every pig present + dynamic like a fresh page, others hidden until the first
   snapshot, `goOnline('client')`); a room already playing = into its round from the host's first snapshot. Back to my
   own room (party leave, kicked, the friend's room closed; always-online only): `online.create` → 'joined' as host →
   `Game.switchToHost()` (`restoreBodies()` = every entity body back to the type it had before the first NetClient made
   it kinematic (`ORIG` in sync.ts), `restartRound(false)` = the whole farm reset, `Round.idle()`, `goOnline('host')`).
   Still a reload: another farm, anything mid-round (I'm in a round), 'replaced', the server link lost, regroup / farm
   switch. Bad / full code = ⚠ toast, I stay. Checked: 3 headless browsers — host → player (walks 10 m, seen on the
   host), player → player, that host starts, player in the round; leave / kicked / room closed → host of a new room
   (kinematic bodies back to 1 = as built), then a round there (moves like a fresh page, same 2.3 m), a lobby page into
   a running round in place; no reload, no errors.
   Session 39 ("continue"): ✅ **back to the room without a reload**: the host's end game / results 🏠 =
   `online.regroup(true)` (server `stay`: no host wait, no `switchUntil`) → every page `Lobby.backToStage()` →
   `opts.toStage` (main.ts: `start()` in reverse: title + lobby bar back, theme music) → `Game.toLobby()` (closes the
   overlays; host: `restartRound(false)` = farm reset + no round; then `enterLobby`); a player leaving mid-round (pause
   menu leave / results 🏠, `Lobby.leaveGame`) or kicked / the room closed mid-round = back on the stage + a room of my
   own (host in place, s38's `switchToHost`); a friend's room mid-round (`joinIn`) = stage first, then in place. Still a
   reload: another farm (farm switch, Next stage), the host's F5 / tab closed (`bye()` = the old regroup), not always
   online (localhost tests without `?online=1`), 'replaced' / the link lost. Checked: `npm test` (+ `stay` case, Node +
   worker), 2 headless browsers: round → host ends it → both in the room's lobby (no reload, missions 0) → round 2
   (player moves 2.36 m on the host) → the player leaves mid-round → host of its own room → its own round (2.31 m); no errors.
   Session 40 ("merge + continue with the farm switch without a reload"): ✅ **another farm without a reload** (see the
   farms row): solo (farm card, saves, Next stage, admin), a room (host's farm card / Next stage mid-round → everyone back
   on the stage of the new farm), a friend's room on another farm (join / invite / late join into a running round).
   Also fixed: back on the stage from a round the pause menu popped up by itself (pointer-lock release; also s39's
   regroup), the last round's rain / fog stayed on the stage, "cage open" toast on the stage. Checked: solo all 7 farms
   in a row + a round on each (0 errors, bodies / geometries back to the start, JS heap flat over 8 switches), 2
   browsers: host picks farm 2 (≈ 2.4 s, both switch), round, mid-round Next stage → farm 3 (both on its stage), round;
   a player joins a friend's farm-4 room from farm 1, leaves (own room), late-joins the friend's running farm-5 round;
   the player's pig moves on the host every time; 1 page load each (no reload).
   Session 41 (user: "what's left" → "start in order"; item 1 = interaction with more things): ✅ **yard toys** (see the
   yard row): doorbell ding-dong ditch, mailbox lure + letters, laundry line + ghost sheet on Bob, water bucket on Bob,
   scarecrow, picnic seats; missions `dingDong`, `mailLure`, `sheetBob`, `bucketBob` (+ bonus `scarecrowDown`,
   `laundryPond`); the mailbox moved inside the road gate (it stood in the boundary hedge, out of reach). Checked headless:
   every piece on farms 1–6 (bell / mail / sheet / bucket pour + throw / scarecrow / seat / rehang), 2 browsers online
   (yard state + the ghost sheet on the player, the player's pig moves on the host), no errors.
   Session 42 (user: "check every mission can REALLY work, and that missions don't block each other"): **mission
   audit**. Method: full-day soaks with no players (scratchpad `sched.cjs farm mod out [all]` = Bob's state every 0.5 s +
   events, `all` = every mission open; `ana.py` = timeline / doorbell coverage / missions done) on farms 1–5 + market /
   grumpy, and `t_roll.js` (400 rolls per farm: every rolled mission has its props / critters / places on that farm — OK).
   Found + fixed: (1) **missions that finished by themselves**: Bob walking into a flower pot / the sheet / the bucket /
   a cheese wheel counted as "thrown at him" (eggBob, smashPots, cheeseBob, staggerBob, sheetBob, bucketBob) → the thing
   must fly at him on its own (> 2.4 m/s) and not be one he bumped in the last 1.2 s (`Prop.bobT`); Bob stepping on a
   mine on his rounds (mineBob + knockBob) → mines only go off under him while he chases / searches / investigates
   (`BOB_CAREFUL` in mines.ts); his own wolf shoo counted for wolfScare (`scare(true)` → why 'bob'); a churn he knocked over himself spilled
   milk that counted + tripped him (spillMilk / milkSlip / knockBob: his own puddle `bob` = no count, he steps round it); lunchGone fired
   when he shoved the kitchen table walking past (his table + chairs never touch him now, the table is blocked in his
   nav). (2) **Bob's breaks never came**: the coffee break (`paper` chore) never happened (every interrupted chore
   restarted from the first one) → `BREAKS.coffee` 9.4 / 15.6 h slots (a slot counts once he sits), interrupted chores
   resume (`resumeIdx`), `takeBreak()` order = first lunch / first nap / coffee slot / loo / repeats (repeats ate the
   day); farm 4 (the night round) had no dinner / loo / repeat shower after 22:30 (`nightFarm` = no bed chore → its
   breaks run all night); night phone calls kept him out of bed (no real calls 22–6 on farms with a bed). (3) **Missions
   that could become impossible**: coldShower / towelSteal (2 showers only: round start + 19 h) → he showers again
   (`showerAgain` 150 s) while one is open (grumpy too); coffeeSpike → coffee again 120 s later while open, a fresh mug
   if his went missing (not while mugPond is open); chairPull / lunchSpike → a fresh plate if his is gone (not while
   lunchSteal is open); hangUp / prankCall → a jack pulled > 40 s gets plugged back even unseen; looTip / looLock → a
   broken hut fixed after 40 s; mailLure → the flag knocked up by accident no longer empties the mailbox while it's
   open; discoBob → grumpy Bob dances to a record too; Bob got stuck at the farm-2 shower (a chair in his path), after
   lunch (escape waypoint out of a blocked cell) and in the washing on the line (farm 3: no nap; he brushes through
   clothes while they hang, `ignorePair` in yard.ts — a thrown sheet still hits); nap / loo walks give up after 45 s; lunch arrives after 35 s.
   (4) **Doorbell**: answered from his chores, his coffee break and from bed (wakes, comes down) —
   not while he's on the phone / carrying a pig / away at the market. Checked: no-player soaks on farms 1–5 with every
   mission open = 0 missions done by themselves; coffee / lunch / nap / showers / loo / bed all appear in a normal day
   (farm 1: coffee 9:26, lunch 12–15, nap 16:30, shower 7:00 + 19:30, bed 22:30); market day; doorbell during the coffee
   break (+20 s) and with Bob in bed (+9 s); farm 2 shower reached in 8 s.
   Session 43 ("continue" → guided steps everywhere): ✅ **every mission has its next step as icons** (`Round.mHowRest`:
   ~60 missions that had none — Bob pranks, pens (the gate's state: RMB latch / sprint into a padlocked one / walk them
   out), smash / take-somewhere (grab → where, two pigs for heavy loot, LMB throw at Bob), Bob's breaks (a clock until
   he's in the loo / on the phone / in the hammock), chain challenges (high / drunk first)); the **next-step bubble**
   now also shows when the crosshair is on a mission's thing (`missionOf`) or my pig is ≤ 5 m from a mission arrow
   (`lastMarks`), not only after a step changed. Checked headless: every mission id gives icons on farms 1 / 6 (only
   the other mode's chain missions empty), bubble on next to arrows on farms 1 / 3 / 6, no errors.
   Session 44 ("continue" → the shop): ✅ **the shop is open** (lobby 🛒 = the wardrobe overlay in `shop` mode:
   s46 replaced the daily picks: tabs All · each slot · Gadgets = EVERY item, cheapest first, owned ones ticked + faded,
   counter ✓ owned / total · Gadgets · All (every item I don't
   own, by level then price); the wardrobe = my clothes per slot as before), ✅ **progress on the Google account**
   (`net/progSync.ts` + server `friends.js` `setProg` / `progHello`, op `prog`): coins, XP, bought items, gadgets,
   loadout follow the account (browser + PC app + another PC); every saved change is sent 0.8 s later (`setSaveHook`
   in settings.ts), the newer copy wins, owned items + XP never go back, another open device gets it live; a browser
   meeting the account the first time adds its own progress to it (`progUid`). Guests: this browser only.
   Session 45 (user: wardrobe = only what I own + a way to the shop; some free, the rest bought; everything open for me
   and my admins; "continue"): ✅ **wardrobe** (only owned items per slot + a dashed "more in the shop +N" tile → the
   shop's All tab; bottom button 🛒 Shop / 👕 Wardrobe switches; no buy bar there), 5 more starter items free (beanie,
   curls, handlebar, shades, scarf: free = not in `P`), `isOwned` = true for `canAdmin()` (owner + granted admins;
   `?noadmin=1` on localhost = test as a normal player), the buy button shows today's deal price. ✅ **farm 1 shape**:
   a brook (`BROOK_IN` / `BROOK_OUT` in farm1.ts) in through the east hedge, past the wheat into the duck pond and out
   through the south-east corner (plank footbridge + stepping stones; the east bush cluster moved across it = a corner
   Bob only wades into), the big windmill on a knoll, a lone oak on a knoll in the west meadow, rolling hills outside;
   hedges / outside trees skip water (all farms). Checked: nothing spawns in water (farms 1 / 6), Bob's full day on
   farm 1 (no stuck spot, no wading), wardrobe / shop as a player and as admin (Hebrew).
   Session 46 (user: "the shop: everything, not by the day, different prices so you keep buying as you progress"):
   ✅ no daily picks / deals: one price ladder `P` in shop.ts (100 → 8,000, levels up to 12: a win ≈ 500 coins, the crown
   ≈ 100 rounds), +5 colour skins (sky, cherry, lime, snow, midnight), skin thumbnails framed on the body.
   ✅ **village cottages** (see the cottage row): cider house, stable, cheese house, creamery = walk-in + furnished; the
   cheese table / the creamery's vat moved off their doorsteps.
   Session 47 ("continue" → online leftovers): ✅ **held things predicted online** (see the Online paragraph): with 120 ms
   lag each way a held mug followed the player's aim 0.5 s late, now 0.1 s (0.2 → 0.1 s without lag); into a wall it
   stops at the wall; a throw / drop eases back (no pop). Test: scratchpad `hold.cjs` (2 browsers, `LAG=ms`).
   Session 48 ("continue" → the approved online list): ✅ **the player feels no wait** (see the Online paragraph, s48):
   grab / drop / throw / pocket predicted, own sounds + fart cloud + hit thump / Bob's flinch at once, relay at 15 Hz.
   Measured (2 browsers, 120 ms lag each way): grab in the hooves 16–40 ms (host 220 ms), drop 13–30 ms, pocket in /
   out 13–30 ms, jump / oink / fart sound 10–50 ms (once, no echo), punch thump 130–150 ms (= the punch's own 0.12 s),
   thrown thing ends where the host's lands; relay run the same.
   Session 49 (user's 2026-12-15 order, "continue"): ✅ **(A) online: the player waits for nothing** (see the Online
   paragraph, s49). Measured (2 browsers, 120 ms each way): mailbox letter in the hooves 8–27 ms (host 144–171), outhouse
   bolt held 0 ms + slides at once, grinder crank held 30 ms (host 173) + hold-LMB turns at once, butter 0 ms (host 228),
   safe held 0 ms, eat / light up / whack / lighter sound 64–78 ms once, ram thump on contact once, pass out of the
   hooves 0 ms (in the host pig's 120 ms later), gate latch / doorbell 10–34 ms once; s48's grab / throw / pocket / sounds
   unchanged (+ relay). Fixed on the way: s48's predicted punch animation was overwritten by the next snapshot, the
   doorbell rang twice on the player, a pocketed item could be respawned by a chain pool. ✅ **(B) world bugs**: Bob's
   walk grid knows soft cover (`Nav.addCover`: bushes / corn / wheat cost ×4 and break line of sight, the corn maze's walls
   (`CoverVol.wall`) block — he walks its lanes); the guard dog paths round buildings on that grid (`Critter.navGoal`,
   `G.nav`); the third-person camera stops in front of the boundary hedge (`G.camRect` from `hedgeRing`); my pig deep in
   a big bush / the corn = a pink see-through silhouette over the leaves (`PigVisual.xray`); hammocks on farms 4 (a nap
   after dinner, ~00:30: `NAP.night`) + 5; wolves have their own ragdoll (head + 4 legs flop while they tumble, synced);
   Bob's stagger = his head + arms go limp for real (parts tone `carried`, `FarmerVisual` `flop`); Bob's marker over
   his belly while he lies; farm 5's hill-top snowballs crept off their pile and smashed every ~4 s all round (`parked`).
   Checked: soaks of Bob's day on farms 1 / 4 / 5 (no stuck spot, nap on 4 + 5), nav build 340–420 ms, path ≈ 2 ms.
   Session 50 (user's lists while testing, 2026-12-15): ✅ (D) small bugs: the bull (not while charging) + bee swarms
   path round obstacles (`NavFollow` in nav.ts, shared with the dog), catapult arm + counterweight colliders, a collider
   under the weed belt, fences follow terrace steps (panels split + stretched, a collider per ~3 m piece), the shower
   glass + the house's heavy furniture are blocks on Bob's nav grid (`Interiors.stampHeavy`; a piece whose block would cut off part of the room = left out, `Nav.reachIn` flood), round loose things (pumpkins / melons / a tipped chalice) stop creeping down slopes (`Prop.creep` in game.ts + `damp` 1.2: they rolled ~15 m a round and Bob tidied all night instead of sleeping), 2-browser run of every
   cannabis / beer admin station, unused i18n keys gone. ✅ **cage** (the pick UI was invisible: `#pick` id clash) +
   loader on the FPS switch, ✅ escapes = LMB clicks (wolf / trap 6, muddy 4; getting up −0.3 s per click), ✅ "needs 2"
   = pig face ×2, ✅ throw power gauge, ✅ guide bubble hides when the thing's gone, ✅ boost items glow, ✅ 2 rock-salt
   hits = bacon, ✅ **Bob news banner** (top: "Bob is in the loo / on the phone…" + the mission arrow colour, a few s),
   ✅ Bob steps on his own mines, ✅ loo: min stay 15 s + only while its mission is open, the hut timer (no more 0:01),
   ✅ **F = use** (radio, record player, TV, phone, payphone, bell, press… — RMB stays grab; pad R3, oink → T / L3),
   ✅ **pick glow** (the thing under the crosshair flashes softly), ✅ **car heist** (`world/heist.ts`: the key on Bob's
   dresser → F at the jeep (unlock) → everyone aboard → F = drive (WASD = where it heads, arcade; Space = brake; Q =
   turbo) through 8 rings floating over the farm; Bob takes his pickup and chases: shoots (7 dmg, every 3.5–5.5 s,
   ≤ 26 m), rams; 0 HP = wrecked, riders thrown out, back home 35 s later; Bob in front of the jeep at speed = flat;
   mission `carHeist`), ✅ hammock timer, at most ONE timed mission per round (`TIMED`), hourglass "wait" icon,
   ✅ **metalpipe** (user's meme sound: 60 % on a weapon whack, never twice within 14 s, else a plain metal clang:
   `clang()` in ctx.ts), ✅ **friends**: icon buttons only, 10 s cooldown, **locked rooms** (🔒 in the party / room
   panel: not in the public list / quick play, joining needs an invite, an accepted ask, or the invite link with `&k=`;
   server `room.locked` / `key` / `passes`), ✅ wolves + bees (apiary + live swarms) on the minimap + Tab map,
   ✅ **phone**: a call every 90–120 s (first 55–75 s), talks 10–12 s, a ☎ timer over the phone while "disturb his call"
   is open; the mission (`hangUp`) = ram / punch / fart on / throw at him mid-call (unplugging still works),
   ✅ coffee: spiked = he sips within 1.5 s and doesn't leave before it, a spiked cup off-break = his next coffee in
   20 s; after the spike the arrow moves to Bob + "wait" icons (lunch the same), ✅ **cider press**: apples count as
   they go in (`pressLoaded`), the tub is a bin (hold / drop / throw an apple over it) + F next to it with an apple,
   ✅ **Audio tab** in the pause menu (all sliders + mute), taller panel, gear icon in the lobby + HUD, ✅ first person
   = **U**, **B tap = a random dance** (hold = the wheel).
   Session 51 (user: "polish the car heist + Bob's pickup, then performance — dramatically"): ✅ **heist** (see its
   row: car grid, a drivable course on every farm, GPS arrow, self-recovery, Bob's pickup paths, real engine sounds,
   the online driver predicted). ✅ **performance**: the shadow pass drew MORE than the picture (1,000+ draw calls, every
   crumb within 56 m, behind the camera too) → `Gfx.cullShadows`: things < 0.24 m cast none, the rest only within
   `CAST_NEAR[level]` + 6 × their radius of the action (characters + 12 m), checked 1/6 of the list per frame; small
   things (< 0.6 m) far from the camera aren't drawn (`layers.mask` 0 past `smallDist` = the detail setting × (0.5 + r);
   `visible` stays the game's own switch; the pocket picture turns them back on); procedural animals lighter (spheres
   28 × 20 → 20 × 14, flat feathers low-poly: a turkey 45k → ~9k triangles); far animals animate every 2nd–5th frame
   (`AnimLod`, the skipped time handed over); solo runs at most 4 fixed steps a frame (no snowballing slow frames);
   contact filter without a string per contact; critters on terrain skip the ground ray; `HANDS.target` drops far
   things before `canGrab`; `focusShadows` without allocations; unused helpers removed. Measured (farm 1): draw calls
   low 1,612 → 620, high 1,661 → 1,005; triangles low 2.33 M → 1.55 M, high 2.70 M → 2.01 M; animal visuals 1.26 s →
   0.54 s per 40 s. Tools (scratchpad): `prof.cjs` (CPU profile, unminified build `dist-prof` on :4174), `kids.cjs` /
   `incl.cjs` / `callers.cjs`, `calls.cjs` / `maincalls.cjs` / `shadows.cjs` / `tris.cjs` (per-frame draw calls /
   triangles by object), `metrics.cjs` (script / layout / style per frame).
   Session 52 (user: "change the catapult to a mortar" — meant the NAME; then "keep both"): ✅ **catapult (named מרגמה)
   + a new mortar (named תותח)** on farm 4 (see the farm 4 row), both for the same missions. Checked headless: each
   launches a pig onto its own X (pigLaunch), pumpkins hit a walking Bob 4 / 4 (the old homing missed a walking Bob).
   Also (user, angry: "for the thousandth time, no Space"): the escape / get-up prompt showed `IC.mash` = a SPACE BAR
   picture next to the mouse → it's a click burst now + "×N clicks left" (the code already counted LMB); the fireball
   missions' arrow points at the nearest BBQ grill (`Flame.grill`), not a lantern / the stove. **Never draw a key as an
   icon for a mouse action.**
   Session 53 (user tested): ✅ **things thrown at Bob splat again** (pie, eggs, apples, snowballs… — since s42 every
   prop touching Bob in the physics step was marked "his own bump" and fragile ones burst before his check: a thing flying
   > 2.4 m/s at him is now left to `Farmer.postStep`), ✅ **oven countdown** (🥧 0:16 sign over a baking oven,
   `TimerSign`), ✅ **phone**: a call that's due while Bob is busy waits (sign ☎️ ⏳ = `TimerSign` kind 2) and rings the
   moment he's free (was: +15 s countdowns over and over); on a real call he's absorbed (`Farmer.onCall`: suspicion
   capped under "?", a noise = only a glance, a fart within ~1.6 m spoils it), talks 16–19 s.
   s53 (2): **nap** every ~4 min for 40 s (timer 💤 / ⏳), only a noise ≤ 4.5 m wakes him (2.5 s later), hard swinging
   5 s; **eggs**: 8 per farm (3 more, no rng), `fragile` 7.5 (a drop / bump doesn't break them), the hens lay: under 5
   about, a smashed one comes back (`KEEP_MIN` in round.ts).
   Session 54 (user: ShadowPlay / Radeon don't take Porkour for a game): ✅ PC app 1.2.0 draws like a game (see the
   Desktop paragraph); tips given: NVIDIA Desktop capture, Radeon → Gaming → Add a game, Xbox Game Bar Win+Alt+R.
   ✗ the user updated: still not seen as a game (no built-in recorder wanted). ✅ **pause menu → 👥 invite page** (my
   friends, online first, invite / ask buttons from `FriendsUI.inviteHtml` / `wireInvite`; the 🔗 link copy is gone, the
   party's link button too). ✅ **wardrobe + shop as lobby pages** (user: "tabs like Fortnite, big, tidy, pretty"):
   opened from the lobby top bar = `#wardrobe.page` under the bar (its tab lit: `Wardrobe.onTab` → `LobbyUI.setTab`;
   Play tab / settings / friends close it), from the pause menu = the old card; wardrobe: slot tiles with what I wear,
   bigger cards; shop: sections per category in "All", price tiers as colours (`tier()`: free / ≤300 / ≤1k / ≤3k / more);
   **my looks** = 5 saved outfits under the preview (`SETTINGS.looks`, click = wear, 💾 = save here, 🗑; local only).
   ✅ **farm 4 launchers** (user: "loaded the mortar once, then every pumpkin burst"): `G.cushions` = the mortar's bore /
   the catapult's basket — fragile things don't burst there (`Prop.cushioned`); F fires the catapult from anywhere round
   its frame; two pumpkins always wait beside each launcher (`ammoAt`, round restock brings a burst one back there);
   the catapultBob arrow sits on the launcher (the X lay on the prize pumpkin = "an arrow on a pumpkin").
   ✅ **cosmetics** (user: "makeup, eyebrows, eyelashes, thick lips"): 4 new outfit slots `brows` / `lashes` / `lips` /
   `makeup` (`BEAUTY` in cosmetics.ts, optional in `Outfit` = old saves fine; `ITEM_SLOTS` = every slot with items) = ONE
   "Cosmetics" tab in the wardrobe + shop (a section per slot); 7 brows + 4 lashes + 5 lips + 8 makeup, drawn on the skin
   (`skinAt` / `onSkin` / `skinTube` follow the head sphere), lashes / eyeshadow ride each eyeball (`Item.eye(s)`: they
   blink + look with it); free: arched brows, flirty lashes, pink gloss, rosy cheeks, freckles; the rest 100 → 1,500.
   ✅ **block tester codes from the game** (owner only, see "Early access").
   Session 55 (user played online, a list): ✅ **pings** (`game/pings.ts`, user: "like Fortnite"): mouse-wheel click
   (MMB, `Button` 'ping') marks what the crosshair is on — a spot, or Bob / loot / a thing / an animal / a pig (the mark
   rides on it, `entities()` index) — in my colour, icon + distance, stuck to the screen edge off screen, one per pig,
   9 s (things 12 s), a spot I walk up to goes; online: player → host `T.MARK` (sync.ts) → `Game.pingQ` → a `ping` event in
   the next fixed step = every browser (my own shows at once, `myPing`). Controls page + help card row. ✅ online **cage**:
   the player's own world kept the door collider shut (`Cage.netApply` now toggles it) = a freed player couldn't walk out.
   ✅ **"stuck while holding" online**: the host yanked the player back (`hostTakes`) when a burst of late poses put
   them > 3 m apart → now only when the way there is blocked (raycast) or > 8 m; else catch up at ≤ 22 m/s.
   ✅ things **under the jeep / furniture**: a skirt collider under the car (props / pigs / animals can't roll under) +
   `Game.unstick` (1/s: a still loose prop with a car / fixed collider ≤ 0.6 m over it twice in a row = moved to the
   nearest open spot ≤ 4 m). ✅ **spiked coffee / lunch = he comes at once**: `Farmer.coffeeSpiked` / `lunchSpiked` →
   `coffeeCall` / `lunchCall` → next routine tick goes to the porch (`coffeeRun`) / `quickMeal` (no cooking: fridge →
   chair, the plate fills as he sits, spike kept); seated = the next bite now. Hot sauce = **his butt burns**: hands on
   his backside + flames running to the water, then sits in it steaming (`FarmerVisual` hot / dunk with `fire === 1`).
   ✅ **Bob stays down longer** after repeated knock-downs: 3rd within 150 s ×1.6, 4th ×2.2, then ×2.8 (`downTimes`;
   measured 3.5 → 3.5 → 5.5 → 7.5 → 9.6 s). ✅ **bucket on Bob** easier (receiver r 1.35 from his waist, a throw counts
   from 2.2 m/s); **bees** switch to Bob within 6.5 m, fly 6.4 m/s at him, sting every 0.7 s. ✅ **bone in a pocket** =
   the guard dog's friend (follows, never barks at that pig); the round-start gadget toast says how to use it
   (`g.*.use`, icon). ✅ pieBob: a baked pie lying about gets the arrow; a held oven pie points at Bob (MDEF `pieBob`).
   ✅ first person no longer flips while typing (keys typed in a text field are ignored: Hebrew ו = U), the lit
   cigarette shows in the first-person hoof too. Cigarette for a player (prompt LMB + 🚬, badge, smoking seen by both)
   checked OK with 2 browsers — asked the user what exactly was missing.
   Session 56 (user tested): ✅ **click-pour** (user: "pouring is terribly hard"): holding something that pours close to
   where it goes = LMB pours it right in, before anything else that button does (`HANDS.pourAt` / `pourInto` / `pourArc`,
   `Pig.pourClick`, receivers with `dose` / `any` / `icon`: Bob's mug + plate, bucket on Bob, every cannabis / beer
   opening; a second click within 1.2 s is swallowed so the bottle isn't thrown; predicted online). R still tips (the
   wheelbarrow needs it) but no text asks for it. ✅ **oven pie**: it burst in the hooves mid-swing against the oven
   (`Prop.impact` never smashes a held thing now), survives a miss, and a click with Bob ≤ 11 m in front flies at him
   (`throwVel` + `pieHome`); anything fragile thrown at him from right next to him counts (`Prop.thrownT`). ✅ **bees**:
   muddy / smoking pigs and night no longer keep the swarm in the hive (it follows a muddy pig without stinging), the
   mission arrow goes hive → Bob. ✅ **mission test bench** (see its row); mission done flags are synced as text (any
   number of missions; was 31 bits); > 9 missions = a compact list. Checked: pour 32 / 32 within 1.4 m (four legs +
   standing), every chain opening, 2 browsers (player's click → stream 40–57 ms, host spiked; 65 missions in sync), pie 23 / 24
   (the miss: Bob beside the pig), bees on 5 hives clean / muddy, `npm test`.
   Session 57 (user: the second admin couldn't find where to pick missions; "it belongs in the map picker + in the
   mission list in the game, with the notes there next to each mission"): ✅ the **missions card** out of the admin panel
   (see its row), minutes changed mid-round apply to the running round, the admin mode also comes from the server's word
   in the welcome (`setServerAdmin`), the lobby shows the button right after signing in. Only the host picks; a player
   admin can still write notes. Checked: lobby / Tab map / pause menu / admin, notes kept, 2 browsers in a room.
   Session 58 (user: "a mission for more than one pig can't be checked alone → in a test round one pig is enough, for
   everything like it"): ✅ **`G.onePig`** = a test round (`testRound()` in missionLab.ts: an admin picked this farm's missions
   or changed the minutes; switch 🐷 in the missions card, on by default; the round sets it on the host + syncs it, 🧪🐷×1
   next to the clock). In it: anything > 26 kg (`Pig.strong`: safe, TV, clock, giant pumpkin, couches…) is carried by one
   like a light thing (no helper, no push-back, no wobble; caught on a door post / fence = slips through, `squeeze`), the
   jeep starts with just its driver (W), "everyone high / a mug" counts for anyone. **Every new two-pig thing must ask
   `needsTwo()` (props.ts) / `G.onePig`.** Also fixed: sheep (45 kg) could never be grabbed (`lambStash`). Checked headless:
   safe / TV / clock / couch / bed / bathtub / pumpkin / present / prize cheese carried into the stash on farms 1, 3, 4, 5; normal rounds unchanged
   (the safe doesn't move alone); 2 browsers (the player carries the safe, the switch mid-round, jeep with 1 of 2).
   Session 59 (a tester's handwritten list, sent by the user as a photo): ✅ **arrows**: every mission has its own colour
   (18, was 7) and with > 7 missions also a NUMBER (list, world arrows, map pins, minimap); Tab map: click a mission's line =
   **follow only that one** (`Round.follow`; again = all); orchard missions point at a full tree while no apple lies about
   (they had no arrow); audit of every mission on all 7 farms: each arrow sits on its own thing (`wolfScare` by day and
   `highUp` have none by design). ✅ **sheet** heap + comes back (yard row). ✅ **hot sauce in the coffee / lunch = mission
   done at once** (he still comes to drink it). ✅ **mailbox** (yard row). ✅ **Bob comes when you want him**: three oinks (T ×3
   within 2.5 s) = `Farmer.callOver`: he jogs to that spot and looks round (`BobJob.hurry`, `comeTo`; the bell and the mailbox use
   it too); he cuts a break short unless an open mission needs him in it (`CALL_BREAKS`), busy = he comes once free
   (`callQ`, 45 s); the guide bubble shows T ×3 when the next step needs Bob and he's > 22 m away. Measured: 5–25 s from
   anywhere (was 60+ or never). Checked: farms 1 / 3 / 4 headless, 2 browsers (letter, flag, heap, call by the player).
   **NEXT**: (C) only with the user: Render cleanup, a real controller, the font, the PC app on real Windows, Tripo key,
   missing sounds, GPL sounds / signing before a commercial release. Otherwise: wait for the user's next list.
   **Desktop app (user 2026-12-14, decided; built s36)**: friends want an exe (ShadowPlay doesn't record the browser;
   smoother, no hitches). Plan = **Electron thin shell** that loads https://ohavs.github.io/Porkour/ (game updates stay
   automatic, everyone on the same version), shell auto-updates via GitHub Releases (electron-updater), flags: no FPS cap /
   vsync off option, force the high-performance GPU, no background throttling; Google login opens in the system browser;
   unsigned → SmartScreen "Run anyway". Tauri / Rust rewrite rejected. Order (user): first the user's list of fixes, then
   the exe. ShadowPlay tip given: NVIDIA app → Privacy control → Desktop capture.
   **Next**: later delete the Render services; once EU is proven, maybe delete the Oregon
   service (remove its block from render.yaml FIRST, or the Blueprint recreates it), the font pick (user), test the
   pad on a real controller (user).

## Status / next step
- 2026-11-12: M3 built & checked headless (see the PR). User to do: drop missing sounds (`web/sfx_user/README.md`), feedback on
  feel on a real PC (wobble, slap chance 30 %, grip 24 mashes, wolves, night length).
- 2026-11-12: M4 online built & tested locally (2 headless browsers: lobby, chat, P2P, start, late join, movement).
  2026-11-13: Google client id + Render server set; privacy page `web/public/privacy.html` (for the consent screen).
  ✅ User confirmed: 2 people joined the same lobby online. **Next: M4.5 real physics** (start with pigs: multi-body pig +
  joint grab + real throw), then client-side prediction. Ask the user how actual online play felt (lag) when convenient.
  User feedback: don't base designs on Nice-Crash (a few-prompts game) — take inspiration from real games.
- 2026-11-13: M4.5 physics built & checked headless (pigs / Bob / wolf / hen, online part sync). Admin → Physics buttons:
  knock me over, bring a crate / pig, Bob carries me, knock Bob down. Ask the user how grabbing / throwing / ragdolls feel.
  2026-11-13: client-side prediction built & checked headless (2 browsers, 150 ms fake lag: own pig answers in 2 frames,
  host copy within 0.1–0.4 m, knock → host takes over → resumes). **Next: M5** (loot / missions / round loop). Ask the user
  how online feels now (admin → "Move my pig right away" switches prediction off to compare).
- 2026-11-13: **performance pass** (batching above + graphics settings menu with presets / advanced options). User
  wants lots more buildings / props later → that's why the batching is automatic. **Art direction (user)**: environment
  from ready-made packs (any close style is fine); animals, Bob, mower and other code-built models look "not invested" —
  replace later, not all at once. Options given: CC0 rigged+animated packs (Quaternius / KayKit / Kenney via GitHub
  mirrors), an AI text/image-to-3D API (Meshy / Tripo: user makes an account, key via `request_credential`, never chat),
  or Blender (`bpy`) modelling in the sandbox with rendered previews. **Decided (user 2026-11-13)**: CC0 packs for the
  environment + animals (Claude does it alone, via GitHub mirrors); **Tripo API** (text/image → 3D, auto-rig, preset
  animations; new API users reportedly get starter credits) for Bob + pigs. User creates the key in the Tripo Console →
  next session call `request_credential` (host = Tripo's API host from its docs; Bearer). Keep physics: new models must
  be split / skinned onto the SAME pivots (pig: head + 4 legs, Bob: head, arms, legs) that `ragdoll.ts` / `grip.ts` drive.
  Users asked: batching does NOT touch physics (only how the GPU draws; verified knock / Bob knock-down after it).
- 2026-11-13 (session 2): **goofy pack animals** (Quaternius, big heads, googly eyes — also on hens / sheep / ducks…), real
  horse / donkey / sheep sounds, **M5 round loop** (tested solo + 2 browsers), garden = Quaternius Ultimate Crops (their corn was
  too thin → kept Kenney corn). Tripo: user will sign up later → then `request_credential` (Tripo API host, Bearer) and make
  Bob + pigs **goofy** (big heads / googly-friendly), split onto the same physics pivots. Ask the user: round length (10 min),
  quota (400 solo), are the pranks fun, should Bob put loot back.
- 2026-11-13 (session 3): user asked to fill the farm (not bigger) with places to hide + slow suspicion decay out of sight
  + only stealing / standing etc. raise suspicion → done (see `cover.ts` / `hideouts.ts` / Bob hunt). Kenney nature-kit colours
  fixed per model (`PALETTE` in `core/assets.ts`: teal corn → green, white wheat → gold, peach rocks → grey). Admin →
  Hiding: "Show when Bob sees me", "Bob: lose me + search", teleport into a bush / the wheat. Checked headless (sight tests,
  hunt, tidy, weapons, 2-browser online). Ask the user: is hiding fun, is the farm too full / still too open, hunt length (~16 s).
- 2026-11-13 (session 4, user feedback): Esc closes every overlay (menu, admin, wardrobe, lobby, lock-pick, controls card;
  "click to keep playing" hint when the mouse can't be re-locked); RMB / LMB controls; lock-pick puzzle; loot + prank arrows
  + "where to" waypoints; Bob stuck at night FIXED (a scared wolf fled to the fence 1 m away, came straight back, Bob
  shoo→fist→shoo forever: scared wolves now slip out and despawn, Bob ignores a wolf he shooed for 15 s; wolf bodies are
  freed on despawn); **standing rework** (`BAL` in pig.ts: inverted-pendulum lean, saturating self-righting, stumble steps
  toward the lean, falls past 0.62 rad; the visual leans around the feet exactly as the physics says — the old sway used
  `sin(t × changing freq)` = jumpy phase = the "laggy" look); landmarks + 8 new pranks (smash pots, smash melons, eggs on
  Bob, gnome in the pond, undies down the well, steal the pie, muddy porch, maze trophy) with counted progress; language
  pills with flags on the title; wardrobe item thumbnails (offscreen renderer, cached, freed on close).
  **Crash report (user: the game closed mid-play several times)**: JS heap / bodies stable over a full simulated day/night
  (~104 MB); added WebGL context-loss handling (note + reload) and a 5 s heartbeat in localStorage — after an unexpected
  end the admin panel shows the last numbers ("Last session ended unexpectedly"). Ask the user for that screenshot.
- 2026-11-13 (session 5, user away from the PC: "continue to the next stages"): **alert levels** (meter: Bob's face + 3 pips
  + name, toasts), **pitchfork** (lvl 2, longer grab), **rock-salt shotgun** (lvl 3; Quaternius Survival `Shotgun_1`; Wesnoth
  thunderstick / gunshot = `shot`), **guard dog** + **bones** (KayKit `bone_A`, 4 on the farm), **bear traps** (Wesnoth
  pincers = `snap`), HUD "trap right here" warning, admin → "Bob alert level" (0–3, trap in front of me, dog sniffs me, bring
  a bone). Checked headless solo (each feature) + 2 browsers online (level, trap catch / escape, gun visible on the player).
  Ask the user: is level 3 too harsh (gun every 5.5 s), heat speed (calm after ~1.5 min), dog too clingy, traps visible enough.
- 2026-11-13 (session 6, "continue"): round modifiers + alarm birds (see `modifiers.ts`, `BIRD` in animals.ts). Admin → "Round
  modifier (now)" (+ "Random next round"), "Alarm birds" (rooster spots me, turkeys charge me, teleport to the garden).
  Checked headless solo (each modifier, Bob leaves / returns + searches the dog's spot, pecks, crow → Bob investigates) and
  2 browsers online. Sounds: 0 A.D. rain / thunder (CC BY-SA 3.0), Animalia turkey (MIT). No goose recording found → turkeys.
- 2026-11-17 (session 7, "continue"): pen gates (see `gates.ts`). Admin → "Gates" (padlock / latch / open all, smash the
  nearest, Bob deals with the nearest, teleport to the chicken gate). Checked headless solo (latch, pick, weapon whacks, ram,
  Bob repair + padlock, Bob opens/shuts the chicken gate on his chore, cows / sheep / hens walk out) and 2 browsers online
  (player's RMB / lock-pick act on the host, padlock + smashed leaf visible on the player). Local online tests need
  `&server=ws://localhost:8080` (the built-in Render address wins otherwise).
- 2026-11-17 (session 8, "continue"): **shop + gadgets** (see `shop.ts` / `gadgets.ts`). Admin → "Shop" (+1000 coins,
  +1 level, reset shop, cherry / stink bomb / bone in front of me). Sounds: Minetest Game tnt fuse + bang (CC0). Models:
  Quaternius Platformer `Bomb`, RPG `Key2`, KayKit `smokebomb`. Checked headless: shop UI (try-on, buy, level lock,
  gadgets tab, wallet on the title), handout + count used up + next round, bang → Bob staggers / drops the pig, stink →
  cough, 2 browsers online (player's gadget handed out by the host, counted on the player, bang / cloud seen).
  Also fixed: hidden props (stash, gadgets) left an invisible collider on online players' machines.
  Also fixed: an online player in seat 2–4 saw a random outfit on their own pig (`goOnline` now dresses it).
- 2026-11-17 (session 9, "continue"): **farms as levels + farm 2 (orchard & beehives)** (see `farms.ts` / `farmKit.ts` /
  `farm2.ts` / `orchard.ts` / `bees.ts`). Farm 1 now builds through the same kit (same layout, same RNG order). Title: farm
  pills (Bob's family farm / Orchard & beehives / Random — **default is Random**). Admin → "Orchard & bees" (shake the
  nearest tree, angry bees after me, 6 apples in front of me), "Farm" (reload on the other farm), teleports come from
  `places.tp`. Server: `quick` creates the room on the asker's farm (deploys with the merge). Checked headless: farm 2
  layout shots, headbutt / ram / admin shake → apples, press → cider after 6, swarm chases + stings, muddy pig ignored →
  Bob stung (stagger), apple splat on Bob counts; farm 1 unchanged; 2 browsers online (player on farm 1 reloads into the
  host's farm-2 room; shaken tree + swarm seen on the player).
- 2026-11-17 (session 10, "continue"): **farm 3 — dairy & cheese + the bull** (see `farm3.ts` / `dairy.ts`). Title pill
  "Dairy & the bull". Admin → "Dairy & bull" (bull charges me, let the bull out, red rag / cheese wheel in front of me, tip
  the nearest cow, spill milk). Also fixed: farm 2's chore names showed raw keys in Bob's HUD chip.
- 2026-11-17 (session 11, "continue"): **farm 4 — pumpkin night** (see `farm4.ts` / `pumpkins.ts`). Title pill "Pumpkin
  night". Admin → "Pumpkin farm" (snuff nearest / all, all on, Bob relights the nearest, into the catapult basket, fire,
  aim at Bob, pumpkin / giant pumpkin in front of me), teleports patch / giant / catapult / maze / graves. Checked headless:
  headbutt + fart snuff, Bob walks over and relights, Bob sees a pig in a lit pool but not in the dark (same spot), pig
  launched 34–38 m, pumpkin shot staggers Bob (prank ticks), giant pumpkin rolls (push 7.5 m / 3 s, ram ~10 m) and banks
  250, night routine soak (patrol / prize / wolves after midnight), 2 browsers online (player reloads into farm 4, clock /
  lanterns / catapult in sync, player's headbutt snuffs on the host).
- 2026-11-17 (session 12, "continue" + user: "too much text on screen"): **farm 5 — winter** (see `farm5.ts` /
  `winter.ts`). Title pill "Winter farm". Admin → "Winter farm" (knock the snowman over, Bob rebuilds it, snowball /
  giant snowball in front of me, Bob slips on the ice, snow coat on me), teleports rink / hole / snowman / tree / sled /
  paddock / woodshed. Checked headless: ice slide (4.8 m/s → slides ~3 m), snow coat, Bob slips on ice, snowball splat
  counts, giant snowball knocks Bob down, snowman down → Bob walks over and rebuilds, crate sinks in the hole, pig dunked,
  hoofprints, Bob follows a fresh trail to its end, snowball grows 0.42 → 0.74 rolling ~11 m; 2 browsers online
  (snowman / snowball size / dunk synced, the player sees its own prints). **HUD text pass** (see "Less text"): checked
  shots of near-item / holding / status / Bob chip / event pops. Sounds: 0 A.D. wind + snow steps (CC BY-SA 3.0),
  VoxeLibre ice crack / ice steps (CC BY 3.0).
- 2026-11-17 (session 13, user list): Bob dances at a pig next to him (25 % once per pig per 20 s, 12 % in a chase,
  4.5 s, then the chase goes on; admin "Bob: dance when I come close"); full screen (button + settings, Keyboard Lock
  Esc); settings = language / graphics / sound / music / mouse / full screen + "More options"; mission colours
  (`MISSION_COLORS`, list arrows, world arrows, waypoints) and `Round.missionMarks()` (one arrow per mission: the
  nearest thing → where it goes once someone holds it; pen animals = their gate; Bob pranks over Bob); pig arms;
  snacks (admin → Snacks); the lobby. Also fixed: the camera could spin on the first mouse move after the pointer lock.
  Checked headless: lobby (walls, grab / throw, PLAY → round), 2 browsers online (room on the stage, moves synced,
  host START → both in the round), eating / spinach / smoking shots, Bob near-pig dance.
- 2026-11-18 (session 14, "continue"): **Bob's outhouse** (see `outhouse.ts`) + **heavy loot: Bob's safe** (procedural
  `makeSafe`, 150 kg, 300 coins, `PropDef.coop`): a second pig can grab heavy loot another pig holds (`Prop.helper`;
  release hands it to the other), lift / drag forces add up through the two grips, pigs holding it are on a leash
  (`Pig.leash` = the distance at the grab; past it +0.6 m they slow to a crawl — positions, not speeds, so it works
  for a predicted online player too), alone it won't budge → after 1 s of pulling the pig lets go + `two` icon
  ("bring a friend"); spinach (`Pig.dragMax` ×1.6) lets one pig drag it at ≤1.4 m/s (two pigs ≈2 m/s). Scrapes = low metal clank + noise 13 m. Bonus prank `safeSteal`.
  Missions `looLock` / `looTip` / `safeSteal` are added per farm automatically (`Round.start`: outhouse / safe exist).
  Checked headless: Bob walks over + goes in (hidden), bolt → bangs → bursts the door off → angry search (prank ticks),
  tipped backward → flung out (knock-down, prank ticks), onto its door → stuck, heaves it up, comes out; solo ram + 4
  headbutts tips it with him inside; safe alone / two pigs (≈2 m/s) / spinach (≤1.4 m/s); 2 browsers online (outhouse
  state + hidden Bob on the player, host pig + player pig drag the safe together ≈1.7 m/s, the player sees it held).
  Test hook fix: a scripted press now lasts one frame on an online player too.
- 2026-11-18 (session 15, "continue"): **Bob's phone** + **TV / grandfather clock** (see `phone.ts` / `heavyLoot.ts`).
  `G.uses` = RMB spots that aren't grabs (jack, payphone; HUD prompt icon from `icon(p)`). `BobJob.then` = what Bob does
  after a job (cut off: walk to the jack, plug it back in, then search there). Sounds (real recordings): `ring` (AntumMT
  doorbell_03, electric bell), `phonetalk` / `phonevoice` (CDDA CC-Sounds old man rambling / radio chatter, the latter
  telephone-filtered by `phone()` in fetch_sounds.sh), `phoneoink` (filtered oink), `static`, `coin`, `clunk`, `tick`
  (AntumMT clock), `bong` (VoxeLibre bell stroke), `glass`. Checked headless: real call → Bob hurries over, talks facing
  the box (receiver at his ear), jack pulled → static → hook rattle → he plugs it back (3 s) → searches; prank call:
  coin → ring → "Hello?" → oink → furious, 2nd one → `wise` → he walks to the payphone; TV dropped from 2 m → cracks
  (220 → 30, white cracks, dark screen); clock strike = noise 22 m; phones / TV / clock placed on all 5 farms;
  a spinach pig drags the clock ≈1.3 m/s (it topples) / the TV ≈1.2 m/s (no crack); 2 browsers online (player sees
  Bob on the phone, the player's RMB unplugs the jack on the host; the player's coin → prank ring → oink prompt → the
  player's F makes Bob furious; a cracked TV shows cracked on the player).
- 2026-11-18 (session 16, "continue"): **Bob's voice** (Hedgewars HillBilly pack, GNU FDL 1.2; the Wesnoth old-man grunts
  were replaced except the "huh" groan; no speech-to-text here, lines were picked by their Hedgewars event names) +
  **Bob's siesta** (`hammock.ts`). Checked headless: Bob walks over and naps (lying in the striped hammock), 2 mud
  smears from a muddy pig → marks on his face (seen on him once up), a sprint-ram into a post flips him out (down,
  prank ticks), 5 headbutts timed with the swing flip him too, voice throttle (1 line, then grunts).
  2 browsers online: the player sees Bob napping, the player's RMB mud smear lands (marks synced), the flip shows.
- 2026-11-18 (session 17, user list): admin tabs + powers + jail; chain modes (see `chain.ts` / `weed.ts` / `brew.ts`,
  GDD "Chain modes"). Bob in the modes = **chill Bob** (Claude's pick, user wanted to discuss it; admin → Bob: "Chill Bob"
  off = full Bob, "Farmer Bob" off = none). **Early-access entry code (user asked)**: options given (code screen only /
  server-checked codes on Render as an env var / real lock: itch.io restricted page or Cloudflare Access + private repo);
  Claude recommended server-checked personal codes now (+ a real lock before a public early access). Waiting for the user's
  choice — then build it. The repo is public (anyone can read the code).
  Checked headless: cannabis chain (harvest → grinder → table → joint → high, log fall), beer chain (scythe → stomp → grain
  → mill → kettle → barrel → tap → drunk, table dance), 2 browsers online (station state synced, player's act applied on the
  host, buzz synced), first person (arms per pose). PR #47 merged. Screenshot page for the pending checks (Hebrew):
  https://claude.ai/artifact/PbUifXakfmhnc7YtchB6xX (rebuild: scratchpad `gallery.cjs` per farm + `mkgal.py`; republish).
- 2026-11-18 (session 18, user: "not mini-games: physically take the filter, the paper, pour, roll — like Burglin' Gnomes,
  everywhere"; + mouse wheel reach): **active hands** (`world/hands.ts`, GDD "Active hands"): aim, light things gripped at
  their middle (upright, R tips = pours), magnet sockets + ghosts, pour streams + pour magnet, handles (crank / lever /
  slider), dispensers, reach extension (rubber arms standing / stretchy neck on four legs); the mini-game module is gone.
  Cannabis + beer chains rebuilt on it; phone plug / payphone coin + handset, outhouse bolt, bear-trap jaw, cider-press
  bar, catapult release lever + a real basket collider, touch animations (latch, mud smear, hug). Online: the crosshair /
  reach / tilt ride the input; no player clone on rejoin (tab id: the server swaps a tab's old connection out); the host
  switches the room's farm (the room waits for the host's reload); bigger room code; a frame error no longer freezes the
  game. Owner mode + gifts + admin grants; admin panel redesigned (game style); story stages + modes; pause menu "back to
  the lobby"; mission how-to icons; game-style panels / buttons.
  Checked headless: the whole joint chain (paper → mat → filter → pour → roll → lick → ashtray → lighter → puffs), bong
  (pour water, pinch, light, inhale, cough when held too long), grinder crank, pot → stir → magic butter → bowl → stir →
  dough → tray → oven door → bake → cookies, mill crank, pump + bucket on the stone, kettle water / malt / paddle, spigot,
  catapult basket, farm switch in a room (2 browsers), ghost connection replaced (server test), admin panel look.
  Not fully run end-to-end: the beer chain after the paddle (hops → boil → barrel → tap → mug: each piece runs).
  Online hands (2 browsers): the player grabs the grinder crank and turns it (host + player crank in sync, buds → bag),
  takes the bag out of its socket, pours onto the paper (fill 1.10, same on both), takes the roll edge; the room shows
  the host's save label. Rolling from a step back stalled at the reach limit → a hoof on a machine part may lean 0.3 m
  further (`aimGoal(..., lean)`), now rolls from 0.8 m. **Story saves** (user: "the host keeps the progress, Load / New game, ~5 saves"):
  checked headless (old progress → save 1, new game in slot 3, win → stage stored + names + stars, Next stage →
  farm 2, load save 1 → farm 3, delete, Esc).
- 2026-11-18 (session 19, user: "everything physical, not pop-up mini-games; first person by default in these modes
  with a switch"): the mini-games were already gone (s18, deployed that evening). Added: **first person default in the
  chain modes** + V / 👁 / gamepad View switch, hooves that reach the real thing; **real wheelbarrow** + **intake grate
  & belt** (see `world/barrow.ts`). Checked headless: FP default + V toggle + hoof on the crank; barrow push / steer /
  blocked = stops (no flip) / dump standing (4–6 of 6 onto the grate, strays bounce off → by hand) / four legs can't
  dump; first person dump; 2 browsers online (the player pushes + dumps, 6 buds into the grinder on both).
- 2026-11-19 (session 20, "continue" + user list): see Roadmap session 20 and the new rows in Structure. Checked
  headless: coffee break (real pour → spit → fire → trough → dunk → hunt; mug stolen → search), mines (walk on → bacon,
  HP 40; Bob launched), gulag (kill → inside; both jobs → back in the sty), dances (each starts / stops; wheel by key B),
  lounge (sit on couch / armchair / beanbag, smoke, pass, seated dance, TV zap), vomit, eyes. **Freeze cause found**: a pig
  with no crosshair (idle extra pigs, the pass) holding a thing gave a NaN aim → grip hand NaN → the whole physics world
  NaN (camera, every body) = frozen; aim falls back to the snout + `Game.nanWatch` resets any body that blows up; angle
  `while` wraps (animals / bull) replaced (an infinite angle = infinite loop). Not run online with 2 browsers this session.
- 2026-11-19 (session 21, "continue" + user: 2- or 4-seat couches, armchairs, beanbags, a TV, fill the buildings, full
  controller support → plan): lounge refurnished (4-seat couch, armchair, 2 beanbags facing a TV with 4 channels,
  bookshelf, floor lamp); furnished interiors (see Structure). Checked headless: farm 2 (Inn 7 pieces, barns 2–7), farm 3
  (house 5, barns 6–10), farm 1 (barns 8–9), farm 5 (house 4, barns 9–11); sit on a furniture couch, fridge → can, lamp
  headbutt on / off; a 0.6-game-hour profile after the dyn-res change: no resize spikes. Farm 1's farmhouse (Silo_House)
  and its SmallBarn / Barn are closed models (no way in) → no furniture there yet. PR #50 merged (session 20).
- 2026-11-19 (session 22, user: "more missions; the maps look the same — I want a wider change; continue"): see Roadmap
  s22 + the waterworks row. New missions (`round.ts`): `wallJump` (farm 2: up a terrace wall away from the ramps),
  `cheeseRiver` (farm 3), `peakClimb` (farm 5), `bobSoak` (Bob down in water), `danceBob` (dance ≤ 8 m in his view
  1.5 s), `highUp` (hooves 2.4 m over the ground 1 s), `bedNap` (6 s), `fridgeRaid` (3 cans), `yardSale` (3 pieces
  moved out of their building), `sofaSwim` (furniture in the water), `toiletFlush` (2); bonus per round 2 → 3.
  Checked headless: every new mission completes (fart-jump up the wall, dance at Bob, bed, fridge, yard sale, cheese
  in the river, Bob knocked down in the pond, peak, a roof); Bob's paths to every chore / place on farms 2–4 (bridge
  used); 6 mission lines fit; farms 1 / 6 / 7 unchanged, no errors; Auto graphics High → Medium on a slow machine.
  Perf: ground 36k → 22k verts (farm 2 with the 1 m grid: 49k), `height()` 0.2–0.45 µs on every farm, nav 300–400 ms.
  Sounds: 0 A.D. river / waterfall (CC BY-SA 3.0), Veloren frog / owl (GPL-3, replace before a commercial release).
  Not run online with 2 browsers this session (terrain is built from code: same on every machine).
- 2026-11-19 (session 23, "continue"): controller support + interiors part 2 (see Roadmap s23, the `padNav` row and the
  interiors row). Checked headless with a fake pad (`navigator.getGamepads` overridden: Xbox + DualSense ids): lobby ring
  (D-pad, A, stick hides it), Start = PLAY, help card / ability rings / prompts as pad glyphs, Start = menu, ring moves,
  B closes, menu → wardrobe (A), RB / LB tabs, items, saves card, online panel (error view: server field → pad keyboard),
  dance wheel on D-pad ←, walking on the stick. Barn doors swing open → farm 1 BigBarn 11 / SmallBarn 14 pieces.
  Not tested on a real controller (the user should), not run online with 2 browsers this session.
- 2026-11-19 (session 24, user: "no exit to the main menu, only back to the game"; "universal icons"; "graphics icons
  look like internet"; font test): pause menu rebuilt (see "Universal icons"), icons on lobby tabs / online / results,
  record player. Checked headless: menu pages (settings / more / controls / exit → reload to the lobby), mute button,
  menu over the lobby + in an online room (invite / leave tiles), record player RMB → Bob walks over → dances 8 s →
  gives up at the barn door after 25 s (BigBarn's gap too tight for him). Font sheets sent (bold / normal / Title).
  Also fixed: the settings menu drew UNDER the lobby screen (it lives in #title, z 10). Not run online with 2 browsers.
- 2026-11-19 (session 25, "continue"): sinks / floods, fireplace, fart fireballs (see the interiors + fireball rows).
  **Found + fixed**: (1) `Nav.rasterize` skipped building triangles above 3 m world height → the farmhouses on the hilly
  farms (2 / 3 / 5) had no walls for Bob's paths / the furnishing (their "furniture" stood behind walls nobody could
  reach); (2) Bob's capsule can't climb the barns' 0.22 m floor at the door → `Farmer.stepUp` (≤ 0.38 m ledges); this
  was also why Bob couldn't reach the record player in barns (s24). (3) Admin toggle tiles were 58 px squares (they
  shared the settings switch class `.sw`) → class `tg` (user: "make all of them rectangles"). Village houses (Inn,
  House_1/2, Mill, Stable, Sawmill) are single closed meshes → not furnished now. Checked headless: grill fart →
  fireball (pig sooty, ragdoll), fireball on Bob (down, soot 45 s), fireplace fart → fireball, radio burnt in the fire,
  sink → flood → Bob walks in from far (farms 1 / 2 / 3) and slips (`bobSlipped:water`), Bob's paths to every chore /
  teleport on farms 1–5, server test, admin tabs. Not run online with 2 browsers (new state is appended to existing
  entities' numbers: interiors, Bob).
- 2026-11-19 (session 26, "continue" + user live online test): **walk-in farmhouses** + **Bob sleeps in his bed** (see the
  farmhouse row). **Online was broken since s20** (found by a 2-browser test): (1) `Mines.body` was a mesh → `NetHost` threw
  building every snapshot and `NetClient`'s constructor threw (the player's game ran on its own = "fast and laggy", nobody
  saw the other move); renamed `mesh` + `rb()` guard in sync.ts; (2) the interiors' state passed 64 numbers (sinks send 4
  each) → snapshot format now takes any count. Checked: 2 browsers (host + player, farm 1): no errors, the player predicts,
  the host sees the player's pig move the same 2.31 m. User requests done live: **C always makes you muddy** (a puddle =
  60 s coat, dry ground 39 s) with **real mud splotches** (`PigVisual.buildMud`: instanced lumps on body / head / legs, wet
  dark → dry pale → flake off one by one; snow farm = snow clumps), room panel (no sideways scrollbar, the code's top not
  cut), pause-menu rail without a scrollbar + thin game-coloured scrollbars everywhere, **full screen button back
  top-right** (HUD + lobby), **third person keeps its own camera angle** (`CamRig.tpPitch`: looking down in first person
  made the third-person camera overhead), **regroup** after a game. Server test: regroup case. Not checked: a regroup with
  two real browsers (server test only), the bed shove → tumble (logic only: the headless shove landed after a wake).
- 2026-11-20 (session 27, "continue"): **Bob's lunch** (see the lunch row). Checked headless (farm 1, game speed ×3):
  the whole meal (stove 10 s → pan to the table → dish up → sit → 3 bites → fridge → sit again → 6 bites → back to
  work), chair pulled before he sits → down on his back + search (farms 1, 2), hot sauce → spit-take, mud (farm 3),
  plate taken while he's at the fridge → "Huh?" + search, farm 5 lunch on its own clock (it came late, ~16:45, after
  a toilet break + a phone call: the chores before it ran long), farm 4 dinner starts; 2 browsers online (the player
  sees Bob's meal phases in sync, no errors); close-up of Bob seated eating. Found + fixed on the way: the
  farmhouse table's chairs were shoved 0.6 m out at load (round collider on an oval table: barns too), Bob left lunch
  for noises he made himself (chairs he bumped, his clock's bong), a vector alias in the plate check.
- 2026-11-20 (session 28, user: "polish everything, mainly performance; 4 of us play online tonight — check every
  possible case"): reconnect + lag guards (see the Online paragraph), shader precompile at load (`precompile` in main.ts:
  ~25 programs that used to compile mid-game the first time each thing showed up; `?pre=0` compares). Found + fixed: a
  second regroup / farm switch within 45 s of the first closed the room on everyone (the first switch's timer); an
  alt-tabbed / dropped player's pig kept running with its last keys; host F5 closed the room. Checked: `server/test.js`
  (grace, rejoin, server restart, 2 switches in a row) + 4 headless browsers (scratchpad `mp4.cjs`, host + 2 P2P + 1
  relay-only): room of 4, a 5th refused, start, everyone moves and sees the others in place, a P2P player's / the relay
  player's / the host's link drops and comes back (same seat, game goes on), the server restarts (same room, same seats,
  4 s), a player F5 (same seat), leave + late join, kick + come back, end game → room lobby → new round, farm switch,
  host F5 (room kept, still host), a double F5, a duplicated tab, host leaves → players to their lobby; after each one:
  no duplicate player / seat / pig on any page, in the lobby party or on the server. Real-world limits: P2P needs both routers to
  allow it (STUN only, no TURN) — else ☁ relay through Render (Oregon: + ~150–250 ms from Israel); Render free ≈ 5 GB / month
  out (relay ≈ 110 MB / hour per relayed player).
- 2026-11-20 (session 30): Bob's suspicion / blame / chase limit + lunch plate (see Roadmap s30). Checked headless
  (scratchpad `bobtest.cjs`, `bobtest2.cjs`): mine with an idle pig 5 m behind = no blame (search), knock-down with an
  unseen pig 5 m behind = no blame, with a pig 1.6 m away = blamed + caught, endless chase in sight = gives up after
  ~40 s (level 1) and a pig standing 5 m in front during the breather stays ≤ 0.29, a pig he only suspected ducks out
  and sits still in front of him = no chase, a pig lost in a chase = recognised + caught, the plate → stash + mission.
  Not run online with 2 browsers (host-only logic).
- 2026-11-25 (session 31): Frankfurt server + early access (see Roadmap s31 and "Early access"). Checked: `npm test`
  (lists match, no code / wrong code refused + closed), a real code against a local server (lower case / spaces OK),
  headless: gate (wrong → shake + "Wrong code", right → game builds, remembered after reload, `?code=` link → straight
  in + wiped from the URL, Spanish, phone width), online: first server refused → second one, room URL gets `srv=1`;
  no code → "needs a tester code". Render: the Blueprint auto-synced — both services answer over HTTP with the new
  code (`/` → `at: porkour-server-eu` / `porkour-server`, `access: true`). This session's cloud environment "Porkour"
  allows those two hosts (HTTP only: the sandbox proxy can't carry WebSocket upgrades, so no real game connection from
  here). Pages deploy OK.
- 2026-12-07 (session 33): server moved to Cloudflare (see Online). Checked: `npm test` on Node + in wrangler dev (all
  cases: rooms, relay, grace / rejoin, server restart, early access, TURN), status page `at: cloudflare`, 2 headless
  browsers through the local Worker (room, start, the player on the relay `?p2p=0` moves the pig on the host). 2026-12-08:
  the user added the secrets → deployed (Actions run: tests, deploy, live smoke test: status `at: cloudflare`, a WebSocket
  hello answered `access` = early access on). TURN keys fixed the same day (a new TURN key; status `"turn":true`). Not yet played by real people on it.
- 2026-11-30 (session 32, user: "do everything that's left, then test everything"): see Roadmap s32 + the new rows
  in Structure. Found + fixed while testing: the sled's RMB also got the pig off it in the same step; the stick pushed
  away from the sled (seated camera faced the pig) → chase camera; sleds couldn't slide (the ground's friction won:
  Min rule while ridden); the fart blast flipped your own sled; online: the player's own sit was undone by the host's
  late "not seated" (own seat change wins 1 s), the rider trailed the sled on the player's screen (no prediction while
  riding). Checked: `npm test` (+ TURN credentials through a fake Cloudflare API), solo soak on all 7 farms (120 game s
  of random controls + admin actions each: 0 frame errors, 0 NaN, no console errors, round end → restart), UI in
  English + Spanish (lobby, wardrobe, controls page, pause menu, help card), 2 browsers (pockets, sled ride, shower,
  rush, 150 ms lag, **20 % packet loss: 40 snapshots lost, every event still arrived once, Bob in place**), the
  4-browser suite `mp4.cjs` (55 checks: rejoin, relay, server restart, host F5, kick, late join, regroup, farm
  switch, duplicate tab — all OK; ≈ 41 kB/s per player, delta ≈ 1.6 kB, keyframe ≈ 16 kB). **Found + fixed (old bug,
  s23+)**: "play again" / a new round threw half-way when any TV in a house was switched on (`Prop.setBroken` set a
  glow on the TV's channel material) → only Bob's old TV cracks now, and `restartRound` resets every part on its own
  (`safe()`: one failing piece can't leave the farm half-reset). Full 10-minute rounds (day → night) on farms 1 + 4
  with random controls: clean. Sim cost per step ≈ the live version (~1.7 ms).
- Ideas noted: real oink set is from VoxeLibre/0 A.D. — the user may want more pig variety; Bob voice lines ("Hey!") need a recording.

## Pending user checks (repeat in every final reply until the user answers; remove answered items)
Screenshots for most of these: https://claude.ai/artifact/PbUifXakfmhnc7YtchB6xX
- **Session 59 (new)**: many missions: each has its own colour + number, click a mission on the Tab map = only its arrow —
  clear? · **T ×3 (oink)** = Bob comes to you: quick enough / too easy? · mailbox: RMB = letter, F = flag (sound) → done ·
  the sheet on the ground is a heap now and goes back on the line if left · hot sauce in the coffee = done at once
- **Session 58**: pick a two-pig mission (Bob's safe / TV / clock, giant pumpkin) in "missions & notes" → carry it
  alone to the stash (a 🧪🐷×1 sign next to the clock = test round). Works? · a lamb can be grabbed now (every round)
- **Session 57**: **missions & notes** — the 📝 button under the map in the lobby (which missions, minutes, notes,
  download), and in the game Tab → 📝 next to each mission. Does the second admin account (signed in with Google) see it?
- **Session 56**: **pour with a click**: hold the hot sauce near Bob's cup / plate → a mouse + pour + cup sign →
  click = it's in. Same for the bucket on Bob and the cannabis / beer stations. Works every time now? · **pie**: bake,
  grab, click facing Bob (up to ~10 m) → it flies at him; no more bursting in your mouth? · **bees**: hit a hive → the
  swarm comes out also when you're muddy; run to Bob with it 
- **Session 55**: **mark (wheel click)**: aim at a spot / Bob / loot and click the mouse wheel — your friends
  see the mark in your colour. Good? · a friend online can walk out of the opened cage now · holding things online:
  still stuck / slow? · spike Bob's coffee / lunch (hot sauce / mud): he comes straight away; hot sauce = his butt burns
  and he runs to the water · knock Bob down 3–4 times → he stays down longer each time · bucket on Bob easier · bees
  get him faster · a bone in your pocket (X) = the guard dog is your friend; the round start says how to use your
  gadget · nothing stays stuck under the jeep · **cigarette**: what exactly didn't show for the others? (Claude
  checked: their prompt, badge and the cigarette in the mouth all show.)
- **Session 54**: **tester codes**: Esc / ` → admin → 👑 → "קודי גישה": click a code = blocked (⛔, the friend is
  kicked out), click again = back. Works? · **wardrobe → קוסמטיקה** (the last tab): eyebrows, eyelashes, lips, makeup — cute / funny
  enough? More ideas (nail polish, a nose ring, tattoos)? · **Esc → 👥 invite**: your friends + who's online, invite from there · **wardrobe / shop** = full
  pages under the top bar (like Fortnite), bigger; **my looks** (5 saved outfits under the pig) · **pumpkin farm**: load
  the mortar / catapult as often as you like (nothing bursts inside), 2 pumpkins always wait next to each, F fires the
  catapult too, the arrow sits on the launcher · PC app 1.2.0 still not seen as a game by ShadowPlay → Desktop capture.
- **Session 53**: the pie (and eggs / apples) thrown at Bob counts again · a 🥧 countdown over the oven ·
  phone: the ☎️ sign shows ⏳ when the call is due but Bob is busy, then it rings · on the phone (16–19 s) he only glances
  round — walk up and fart / ram / punch him. Easy enough now? Too easy? · **nap**: every ~4 min for 40 s, he doesn't
  wake from far-off noise — enough time to reach and flip him? · **eggs**: 8 by the coop, sturdier, new ones show up
  when they run low — enough now?
- **Session 52**: pumpkin farm: the old **catapult is back, called "מרגמה"**, + a new **"תותח"** (iron barrel by the
  yard: jump in / drop a pumpkin, F = fuse ~1 s → BOOM) with its own red X by the prize pumpkin; both count for the same
  missions and the arrow picks the right one. A shot with Bob in the X now really hits him even when he walks. Good?
  · caught by a wolf / a trap / knocked over: the prompt is mouse + click sparks + "×6" now (no more space-bar picture) —
  clear? · fireball missions: the arrow points at the nearest grill now.
- **Session 51**: **car heist again**: the rings are now only where the jeep can drive, a yellow arrow over
  the jeep points the way, a stuck jeep puts itself back on open ground after a few seconds, real engine / skid /
  crash sounds, Bob's red pickup drives round buildings and doesn't get stuck. Playing online as the driver (not the
  host): does it steer at once now? · **smoother?** (shadows / far details / animals made much lighter): FPS better on
  your PC? Anything missing in the distance or a shadow that pops?
- **Session 50**: **car heist** — grab the key from Bob's bedroom dresser, F at his jeep, everyone in, drive
  through the 8 floating rings while Bob chases you in his pickup and shoots — fun? too hard / easy? · **phone**: a call
  every ~1.5–2 min with a ☎ timer; ram / fart / throw at Bob while he talks = mission done — clear? · **cider press**:
  apples count as they go in (hold one over the tub, or F next to it) · **coffee**: after the hot sauce the arrow
  jumps to Bob and he sips right away · **locked room** (🔒 in the party) · friends buttons = icons only, 10 s wait ·
  **U** = first person, **B tap** = a random dance (hold = wheel) · **Audio** tab in Esc · the metal-pipe sound
  (not every hit) · wolves / bees on the map · F = use (radio, TV, phone…), the soft glow on what you aim at ·
  escaping a wolf / trap = ~6 clicks now · Bob's news line at the top · the cage lock works again?
- **Session 49**: **online, as a player**: a crank / lever / the outhouse bolt / the phone plug, a fridge can or
  a letter from the mailbox, dragging the safe, eating / smoking, a weapon whack, the sprint ram, G pass, a gate latch,
  the doorbell — all react the moment you press now? · **world**: hide deep in a big bush → you see your pig as a pink
  ghost through the leaves (clear? too strong?) · the camera no longer goes into the hedge by the fence · the guard dog
  runs round the buildings · Bob walks round bushes and along the corn-maze lanes · Bob naps in a hammock on the
  pumpkin farm (after midnight) and the winter farm · wolves flop like rag dolls when you hit them · Bob's arms + head
  flop when he staggers. Look right?
- **Session 48**: **online, as a player (not the host)**: grab (RMB), drop, throw (LMB), pocket (X) — does the
  thing react the moment you press now? Your jump / fart / oink sounds instant, never twice? Punching Bob: the thump
  + his "oof" right away? A friend on ☁ (through the server): smoother than before?
- **Session 47 (new)**: **online, as a player (not the host)**: hold a light thing (a mug, an apple) and move the mouse
  around — does it follow your aim right away now (it used to trail behind)? Anything jumping / shaking?
- **Session 45 (new)**: **wardrobe** = only what you have + "more in the shop" tile / 🛒 button; starter items free
  (party hat, cap, straw hat, beanie, 2–3 hair, 2 beards, 2 glasses, bow tie / scarf, backpack, 4 skins) — enough?
  Your account (and admins you grant) = everything open? · **farm 1**: a brook along the east side into the duck pond,
  a footbridge to a hidden corner, the windmill on a hill — nice? want more (a bigger hill, a creek through the middle)?
- **Session 46 (new)**: **village cottages** — farm 2's cider house + stable and farm 3's cheese house + creamery are
  walk-in now (barrels, hay, cheeses, churns, a bed…; the roof lifts off inside). Look right? Which other buildings next?
  · **the shop** = everything, cheapest first (100 → the crown 8,000 at level 12), per category
  tabs, ✓ on what you have, 5 new colours. Prices / pace right (a win ≈ 500 coins)?
- **Session 44**: **coins + items on your Google account**: sign in on the
  PC app and in the browser — the same coins / clothes in both?
- **Session 43 (new)**: **next-step bubble** (above the buttons at the bottom): walk up to a mission's coloured arrow
  or aim at its thing → the bubble shows what to do (e.g. RMB grab → water). Every mission has one now. Clear? Too much?
- **Session 42 (new)**: **missions checked end to end** — Bob now really has his coffee break on the porch (~9:30
  and ~15:30), lunch, nap and showers every round; a mission that needs one of them makes him do it again later until
  it's done. Missions no longer complete by themselves. Do the missions feel doable now? Anything that never happened
  for you (e.g. "he never came out for the doorbell")?
- **Session 41 (new)**: **yard toys** on every farm: ring Bob's doorbell (RMB at the rope by his front door) and hide
  before he opens · take the letters from the mailbox by the road gate (the flag goes up → he comes to check) · throw the
  bed sheet from the laundry line at Bob = a ghost bumping around · the water bucket by the well: pour it (R) or throw it
  at Bob · knock the scarecrow over · sit at the picnic table. Fun? Too easy / hard? Does Bob react the way you'd expect?
- **Session 40 (new)**: changing the farm (farm card in the lobby, a save, "Next stage ▶" after a win, joining a
  friend who plays another farm) no longer reloads the page — a short loading snout, then the new farm's stage, the
  room and friends still there. Quick? Anything wrong on the new farm (sounds from the old farm, missing things,
  wrong animals / snow, lag)?
- **Session 39 (new)**: end a game as the host (Esc → 🏠 end game, or 🏠 on the results) — everyone is back in the
  room's lobby right away, no loading screen? Then PLAY again — all fine? · a friend leaving in the middle of a round
  (Esc → leave) lands in their own room's lobby at once?
- **Session 38 (new)**: joining a friend (friend code in the party / Friends → Join / accepting an invite) and leaving
  back to your own room (or being kicked / the friend closing the room) now happen without the page reloading, when
  you're on the same farm and in the lobby — quick? Anything odd right after (your pig, your friend's, outfits, the farm
  in the next round)?
- **Session 37 (new)**: throw arc (hold LMB, look further / closer to aim) — right feel? · breaking free from Bob
  (4 arrows in the middle of the screen) — easy enough now? · cage rescue from outside (click the latch 6×: the door
  rattles) — works with a friend now? · Bob's outhouse only when its mission is on · the loader on graphics changes ·
  FPS switch in settings · pockets on the Tab map · **map marker** (Tab → click the map → a flag + light beam in the
  world, gone when you get there) · close game (Esc → ⏻) · **PC app 1.1.0**: the old app updates itself when you close
  it (or install 1.1.0 once by hand — this time the installer lets you pick the folder); from then on updates show at
  the top of the game ("updating while you play" → Restart), no installer.
- **Session 36 (new)**: **the PC app** — on a Windows PC: Esc → Settings → "PC app" → Download (or the link
  https://github.com/ohavs/Porkour/releases/latest/download/Porkour-Setup.exe) → Windows warns (unknown publisher) →
  "More info" → "Run anyway" → it installs and opens full screen. First start: the tester code card, then "Sign in with
  Google" opens your browser → pick the account → back in the game. Does it all work? Smoother than the browser?
  ShadowPlay records it? (Settings → More → "Unlimited FPS" = more frames, from the next start.)
- **Session 35 (new)**: **friends** — top bar "Friends" (👥): your name (change it there) + your #number (copy it to a
  friend), search a name / #number → Add; requests pop up at the top (✓ / ✕); the list shows who's online and where;
  Invite = come to my room, Join = ask to get into theirs (each button rests 30 s, shows ✓ sent / ✕ declined). Clear?
  Works with your friends (everyone signs in with Google)?
- **Session 34 (new)**: **Hebrew** — Esc → Settings → עברית (or it opens in Hebrew on a Hebrew browser): is every
  text Hebrew, natural, nothing cut / backwards? The screen is mirrored (missions + clock on the right, buttons on the
  left, the party on the right in the lobby) — right? Anything that still reads oddly → a screenshot.
- **Session 33 (new)**: the server is on Cloudflare now, with TURN on (2026-12-08) — does online connect instantly (no
  wake-up wait)? Does everyone get ⚡ (direct / TURN) instead of ☁ now?
- **Session 32 (new)**: **pockets** — X puts a small thing you hold away (cigarettes, a can, an apple, Bob's towel…),
  X again takes it out; loot in your pockets counts as soon as you walk into the stash — handy? · **sleds** on the
  winter farm: RMB = sit, steer, Q = fart boost, run Bob over — fun? · **rush mode**: eat a can → the screen edge
  glows and the ring of what it boosts shines — clear? · **next step** bubble above the prompts after you finish a
  step — helpful or too much? · cranks (grinder, stirring): now just wiggle the mouse any way — easier? · **Bob's
  shower** at the start of a round (and ~19:00): turn the red wheel behind the house = ice-cold, or hide his towel ·
  the **bathroom mirror** (see your outfit) · **TURN** (optional, makes connecting easier for everyone): 4 steps in
  server/README.md "TURN" (a free Cloudflare account, 2 keys into Render).
- **Session 31 (new)**: **early access** — hand out the tester links (in the chat); does a friend get in with theirs?
  Open link #1 once on your own PC too. · **Frankfurt server**: in the online panel a room should feel faster; if
  online stops working, tell Claude (it falls back to the old server by itself).
- **Session 30 (new)**: **Bob** — does he still grab / chase a pig that did nothing? Does he give up a long chase
  now (~30–40 s, then leaves that pig alone ~20 s) — too soon / too late? · **Bob's lunch plate**: take it to the
  stash (coins) = mission done — clear now?
- **Session 29 (new)**: the **freeze** — did it happen again? If yes, is there a ⚠ line on screen (screenshot it)?
  · prompts now = icon + a short word at the bottom (Drop / Throw / Hold: throw / Pour / Harvest…) — clear now?
  · LMB click throws, hold LMB turns a crank, the cage lock = hold RMB (or Space) — easier? · end of round: everyone
  in the sty 5 s (🏁 5…) — right? · Bob lets you go 4 s after you break free — enough? · the key letters (RMB, G…)
  readable now? · several cigarettes from one pack now?
- **Session 28 (new)**: **tonight's 4-player game** — did everyone get in? Anyone with ☁ instead of ⚡ next to their
  name in the room (= through the server, laggier)? Did anyone drop and come back by itself (📡)? Lag / stutters?
- **Session 27 (new)**: **Bob's lunch** (~11:30, once a round; farm 4 = dinner): he cooks at the stove with his back
  to the room, then eats at the kitchen table. Pull his chair away as he sits (RMB, drag it) · steal his plate when he
  goes to the fridge · hot sauce from his table (R = pour) or mud on his food → spit-take. Fun? Long enough (~50 s)?
  Too easy / hard? Sit on his chair yourself before he does…
- **Session 26 (new)**: **online with a friend again** — do you both see each other move now? Speed normal, no lag?
  · Bob's **walk-in farmhouse** on every farm (living room + fireplace, kitchen, his bedroom, bathroom; the roof lifts off
  inside; jump in through the windows) — looks good? · **Bob sleeps in his bed** at night: sneak in, mud on his face, steal
  the piggy bank, shove the bed to roll him out — fun? · **Mud**: C anywhere = muddy, the splotches dry and fall off — right?
  · End game in a room → everyone back to the room together? · Third-person camera for your friend OK now?
- **Session 25 (new)**: **fart + fire = fireball**: fart next to the BBQ grill, a lit fireplace, an oven baking, a
  jack-o'-lantern or a smoking pig (your own cigarette too) → boom, you fly and come out black. Bob next to it = down +
  black face. Fun? Too strong / too easy by the grill? · **Sinks**: RMB = tap; leave it running → the floor floods →
  Bob comes to shut it and slips. Fun? · **Fireplace** in the barns (RMB = light it; throw things in = they burn) ·
  Admin tiles are all the same rectangles now — OK? · I found the farmhouses on all farms are closed models (the
  furniture "inside" them was behind walls nobody could reach): want real walk-in farmhouses? (I'd build them from
  modular pieces: kitchen, fireplace, Bob's bedroom — he could sleep in his bed where pigs can sneak in.)
- **Session 24 (new)**: The new pause menu (Esc): icon tiles on the left, 🏠 main menu asks first — clear? · Icons everywhere (settings rows,
  switches, red gems for graphics, controls page, lobby tabs, online buttons) — better? anything still unclear?
  · Record player in houses / barns (RMB): Bob comes and dances 8 s (he can't see) — fun? long enough?
- **Session 23 (new)**: **controller** (Xbox / PlayStation pad): play, menus (D-pad + A / B, LB / RB tabs), lobby
  (D-pad = menu ring, Start = PLAY, View = dances, right stick aims), wardrobe, saves, lock-pick, the pad keyboard for
  the room code; button pictures instead of keys; vibration (settings → More) — does it all work on your pad?
  · Barns are open now (walk in on every farm): TV (RMB = channels), radio (headbutt = music; carry it — Bob comes to
  switch it off = a lure), oven (RMB = bake a pie, throw it at Bob), bathtub (sit in = bubble bath, washes mud) — fun?
  The open barn doors look OK?
- **Session 22 (new)**: the reshaped maps — farm 2 terraces (ramps + fart-jumps up the walls), farm 3 river + bridge,
  farm 4 bog at night, farm 5 frozen lake + mountain: different enough? Which farm next (farm 1 is still the classic)?
  · New missions (dance at Bob, nap in a bed, raid the fridge, drag furniture out / into the water, up a wall, the
  peak…) fun? 3 bonus per round OK? · "Auto" graphics: does it pick well on your PC (Esc → Settings → ⚡ Test my PC)?
  Smooth now? · the bull's nose ring is normal size now?
- **Session 21 (new)**: furniture inside the barns / houses (walk in on farms 2, 3, 5; barns everywhere): sit on couches /
  chairs / beds / the toilet, drag the big pieces out (two pigs), steal them, headbutt a lamp, RMB at the fridge — fun?
  Which buildings / things next? The lounge now: 4-seat couch, armchair, beanbags, TV (RMB = channel) — right?
- **Session 20 (new)**: Bob's coffee break (hot sauce by the grill → his mug; mud works too) fun? · mines → bacon: how
  many (6–8), too hidden / too visible (blinking light + beep)? · HP: 3 close rock-salt shots = the gulag — fair? gulag
  jobs (wheel / potatoes) too short / long? · dance wheel (B): are the dances funny, which to add? · lounge: sitting
  facing the camera like you wanted? pass (G) clear? · vomiting when very drunk · eyes looking around · lock-pick harder
  now? · Bob's aim a bit softer? · cigarette packs now clear (LMB = light up)? · did the game freeze again?
- **First person in the cannabis / beer modes (s19)**: good as the default? V (or the 👁 button) to switch — natural?
  Do the hooves reaching for what you hold / the crank feel right?
- **Wheelbarrow (s19)**: hold it by the handles (RMB), push (W), turn by looking / A·D, stand up (E) + R to dump it on
  the grate by the grinder → the belt carries the buds up. Fun? Too fiddly / too easy? Strays that bounce off OK?
- **Active hands (s18)**: does holding things at the crosshair feel good? R = tip / pour, mouse wheel = reach further —
  natural? Snapping into place (the ghost shows where) clear? Cranks / stirring (circle the mouse), levers (oven door,
  pump, taps), sliders (outhouse bolt, phone plug, rolling the paper) — fun or fiddly?
- **Cannabis / beer chains with the hooves** (no mini-games now): is each step clear with the arrow + the mission line's
  icons + the "where it goes" prompt? Too long / too fiddly?
- **Online**: the rejoin "clone" is gone? The host changing the farm inside the room (everyone reloads, back in the room)?
  The bigger room code readable?
- **Owner**: coins / level on your account (sign in with Google)? Giving coins / admin to a friend (admin 👑 tab)?
- **Saves** (💾 above the farm card): 5 slots, load / new game / delete; the host's save is shown to the room; "Next
  stage ▶" after a win. Is it clear? Should players' progress count too (now only the host's save)?
- **Story mode**: stages 1–5 unlocking in order, harder each stage (quota, Bob wary from stage 4) — right pace?
- New admin panel + game-style menus: better? What else still looks "basic"?
- **Cannabis farm + wheat & beer (new modes)**: fun? Each step a real game (water / harvest / wheelbarrow / grinder crank /
  rolling / lighter / bong hold / stove stir / oven timing; wheat scythe / stomp to the drum / mill / kettle / barrel /
  tap)? Too long for 10 min? Is "chill Bob" right, or full Bob / no Bob (admin → Bob tab)? The log walk: too hard / easy?
  Screen effects too strong?
- New admin panel (tabs): simpler? Fly / ghost / jail work for you (online: as host)?
- **First person** (admin → Me → "First person"): how does it feel? Worth making a real option?
- Bob's new voice (hillbilly lines: "Come on then!", "Yessir!", "Bye bye!", insults): does it fit Bob? Too chatty?
- Bob's siesta (hammock, once a round after lunch): fun? Flipping him out (one ram, or ~4 headbutts timed with the swing)
  too easy / hard? Mud face-paint (wallow, then RMB at his head while he sleeps) fun / visible enough?
- Bob's phone: does a call give a good breathing window (~every 3–4 min, 16–24 s, he glances back now and then)?
  Unplugging the jack mid-call fun? Prank call from the payphone + oink (F) fun? Is "after 2 prank calls he comes to the
  payphone" fair?
- New heavy loot: the TV (screen cracks if dropped / hit → worth 30) and the grandfather clock (BONG every game hour =
  Bob hears it): fun or annoying? Too heavy / too light?
- Bob's outhouse: fun? Breaks often enough (~every 3 min, ~18 s inside)? Bolting him in / tipping it over (a ram + a
  few headbutts, or 2 rams) too easy / hard? Does the knock-and-run (he comes out within 5 s) feel fair?
- Bob's safe (heavy loot, 300 coins): dragging it with a friend fun? Alone with spinach (slow crawl) OK?
- New lobby: fun to move / throw there? Camera distance OK (pig size)? Is the party / PLAY layout clear?
- Pig arms: do eating / smoking / punching / holding read now? Are the stretchy arms OK (rubber-hose) or too odd?
- Snacks: boosts strong enough / too strong (30 s)? How many cans / packs on the farm (8 + 3)?
- Bob's random dance next to a pig: too often / too rare (25 %)?
- Mission arrows in colours: clear which arrow is which mission?
- Settings: simple enough now? Full screen works on your PC (Esc opens the menu, hold Esc to leave)?
- New icon HUD (less text): is it clear without the words? Anything still too wordy (the mission list?) or now unclear?
- Farm 5 (winter): ice too slippery / not enough? Does Bob following footprints feel fair (walk on shovelled paths to
  leave none)? Growing snowballs fun? Snowman rebuild time OK?
- Missing sounds: `web/sfx_user/README.md` (drop files, Claude converts). Tripo API key when ready (→ `request_credential`).
- After a crash: screenshot of admin → "Last session ended unexpectedly".
- Feel on a real PC: wobble when standing, slap chance 30 %, grip 24 mashes, wolves, night length, online lag
  (admin → "Move my pig right away" off = compare).
- Round: length 10 min, quota 400 solo, are the pranks fun, Bob putting loot back.
- Hiding: fun? farm too full / too open? hunt length (~16 s).
- Alert: level 3 too harsh (gun every 5.5 s)? heat speed (calm after ~1.5 min), dog too clingy, traps visible enough.
- Modifiers: is rain / fog too dark or too light, grumpy Bob too hard, market day (Bob away 9–13 ≈ 100 s) too long / short,
  how often (30 % normal days)?
- Alarm birds: rooster too strict (crows every 10 s), turkeys too annoying (3 of them, drop loot on a peck)?
- Shop: are prices / level gates fair (crown 2000 + level 10, a win ≈ 500 coins)? Gadgets fun? Cherry bomb too strong
  (Bob drops a pig he carries)?
- Gates: is padlocking too much (Bob locks one every 18 s when wary)? repair time 6 s, 2 weapon hits per padlock, do
  animals walk out too fast / slow?
- Farm 3 (dairy & bull): is the bull fair (9.2 m/s charge, you dodge sideways or sprint)? Cow tipping / milk slips fun?
  Does rolling cheese off the hill work for you?
- Farm 4 (pumpkin night): too dark / too bright? Is snuffing lanterns + staying in the dark fun? Catapult: fun to aim
  (ram it to turn), too easy to hit Bob? Giant pumpkin too easy / too hard to roll home (≈70 m)? Round 19:30 → 05:00 OK?
- Farm 2 (orchard & beehives): fun? Bees too fast / too slow (5.3 m/s, you outrun them only by sprinting)? Random farm
  as the default OK, or should the title remember one farm?

## Known issues / TODO
- s58: headless, a farm's first second of play sometimes takes 10–20 s with one 4–7 s main-thread block (physics steps),
  the same in the build before s58; later steps ≈ 4 ms. Cause unknown (maybe only the slow software machine): look into it
  if the user reports a freeze at the start of a round. Compare two builds: scratchpad `ab.cjs`.
- s50/s51 heist: Bob's pickup can still get pushed into a corner (it backs up / is set down after a while); the course
  test (scratchpad `heist.cjs`, an autopilot) finishes every farm in 46–70 s, with Bob it ends with little HP.
- s36 desktop: release v1.0.0 has no `latest.yml` (its publish step failed half-way; the workflow now makes the release with
  `gh release create`) — v1.0.0 installs find no update file until v1.0.1 is released (harmless: the game is the website).
  The installer is unsigned (SmartScreen). Not yet run on a real Windows PC.
- s28/s32 online: snapshots ride an unreliable channel only on direct (P2P) links — through the relay (WebSocket) they
  are still reliable + ordered (a lost TCP packet holds the next ones ~1 RTT); TURN works only once the Cloudflare keys
  are on Render; a seat is held 40 s (longer drop = rejoin as a new seat); if the host is away > 40 s the room closes
  for the players (the host's page re-creates it, they must rejoin with the link).
- s32: the mirror is a second (small, 256 px) render of the scene while you stand near it; the sled hides under a pig
  (it's 1.4 m, the pig 1.6);
  pocketed things are hidden like banked ones (a pocketed weapon / snack keeps its state).
- s27: Bob's lunch: a heavy piece dragged elsewhere in the house can still be bumped (only the build spots are nav
  blocks); he arrives "close enough" when wedged (≤ 1.2 m after 6 s) and slides onto the seat; the pan is a tool
  in his hand (no pan on the stove when he's not cooking); farm 4's dinner keeps the word "lunch"; lunch waits for the
  chore before it to end (a toilet break / phone call first can push it into the afternoon).
- s25: flood puddles are flat discs (may poke through furniture); a fireball's soot on Bob
  only tints his face / hands; Bob's step-up is a small lift (a 0.38 m max ledge), not an animation.
- s22: Bob wades through rivers when no bridge is near (by design, slower for pigs only); the bog's wisps are per-browser decoration (not synced);
  stepping stones / boardwalk planks are walkable for Bob's nav but he mostly uses bridges.
- s20: the gulag and the lounge find their spot automatically (open flat ground): on some farm the spot may look odd —
  tell Claude where. Dances are procedural (no music: real recordings only). Lounge seats hold the pig with a velocity
  spring (it can be shoved a little). A pig's HP / bacon / dance / seat are synced, but no 2-browser test this session.
- Hands: four-legged pigs can't reach counter tops / the kettle without the wheel (by design: stand up or stretch); a
  carried thing can catch on furniture (lift it); the pot / bowl / mug fills are simple discs. The beer chain's last steps weren't
  run end to end in one test. Wheelbarrow: on four legs it can't tip far enough to dump (stand up); a dumped load
  spreads ±0.8 m, some buds miss the grate.
- Online hands: everything the player does starts on their side (s47–s49); what a machine DOES (a bag filling, the oven
  baking, Bob answering the bell) still comes from the host a round trip later. A predicted throw that the host sees
  bounce off Bob slides over to the host's path (eased, ~0.1–0.3 s).
  Not tested on Bob directly (the punch probe is the host's rule with Bob where my screen shows him).
- Chain modes (s50: every station's admin step checked with 2 browsers: state + props match); stations don't show their contents except the pot / bowl / bong water / oven ring.
- Siesta: Bob's straw hat covers his face while he naps (the mud
  marks show once he's up); Bob's mumbled phone chatter is a different (recorded) voice than his hillbilly lines.
- Phone: a pig can stand at the jack while Bob is on the phone without him noticing if it's out of his narrow cone (by
  design); the payphone has no booth to hide in; Bob always knows where a prank call came from after the 2nd one.
  The tall clock topples as soon as it's dragged (then it's dragged lying down, silent: it ticks / swings only upright).
- Outhouse: a tipped hut isn't in Bob's nav grid (baked upright; he may bump into it); Bob fixes it only when he passes
  by and sees it. Online: two pigs dragging side by side can bump (the player's predicted pig shoves the host's) →
  they pull at an angle, slower — stand on different sides of the safe. In one online test run the helper pig let go
  once with low strain (cause not found: maybe a follow bump → ragdoll); later runs held fine.
- Farm 5: Bob's nav grid ignores the ice (he walks onto it, slides, can slip mid-chase — intended); prints are flat decals
  (float a little on slopes); snowball piles restock even if a pig is standing on them.
- Headless SwiftShader sometimes captures a blank-sky frame right after a teleport (capture timing, not a game bug).
- Farm 4: lanterns can't be picked up (static); Bob doesn't miss his giant pumpkin once it's gone.
- Farm 3: the bull's charge is a straight line (by design; walking he paths round things) and he grazes outside once loose until the
  round ends; Bob doesn't lead him back. Milk puddles are flat decals (they float a bit on slopes).
- Farm 2: Bob only hears a shaken tree (noise), he doesn't notice empty trees / pressed apples; fruit on a tree shows
  all-or-nothing (hidden only when it's empty); the honey table is the picnic-table piece.
- Lock-pick / round progress online still only covered by the session-5 smoke test (lobby → start → snapshots fine).
- Gates: Bob walking right along a fence next to a gap may open / shut that gate as he passes (harmless). Hens flee a pig
  standing in the doorway (they won't walk out past you — herd them from behind).
- The cause of the user's crashes isn't confirmed (likely GPU / driver: watch the admin crash note).
- Bob still enters a bush when his path ends in one (a pig hiding there): by design (cost ×4, not blocked).
- A caged pig's noises keep Bob investigating near the cage (pre-existing loop, acts like guarding).
- Untested: guard mode (2 caged), fist (unreachable pig).
- Sim cost +20–35 % vs before M4.5 (grip hands / joints); parts cost nothing while in control (bodies + joints off).
- Prediction: the player's pig collides with others where the snapshot shows them (~100 ms in the past).
- Never tested on a real GPU: real FPS per preset, whether "auto" picks well (GPU-name heuristic), dynamic-resolution feel.
- Bob's mower parking collider is not in the nav grid (Bob can bump into it; the stuck logic copes).
- Round: Bob ignores the stash (doesn't take loot back yet); "pumpkin on the well" counts on the well's roof too; solo extra
  pigs in the sty are idle and don't count. Hens / chicks / ducks / cats / bunnies / sheep are still procedural (no CC0 pack in
  the same style found) — googly eyes make them match.
