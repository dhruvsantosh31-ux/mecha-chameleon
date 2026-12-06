# Mecha Chameleon

A multiplayer first-person survival hide-and-seek game for the browser. One random player becomes the
**Mecha Chameleon** and hunts everyone else with a knife. Survivors win if at least one of them is
still alive when the timer runs out.

## Run it

```bash
npm install
npm start
```

Open http://localhost:3000. Friends on the same network can open `http://<your-ip>:3000`.
To play over the internet, deploy the folder to any Node host that supports WebSockets
(Render, Railway, Fly.io, a VPS …). The server listens on `PORT` (default 3000).

## How a match works

1. Enter a name and **Create private lobby**. You get a unique 6-character code
   (no confusing characters such as 0/O or 1/I).
2. Friends type the code, or open the **invite link** (`?code=XXXXXX`), and press **Join**. Up to 8 players.
3. The host can kick players, choose a 3, 4 or 5 minute round, and press **Start** (2+ players).
4. A random player becomes the Mecha Chameleon. Everyone else is a survivor.
5. Survivors get **25 seconds** to hide. The Chameleon is frozen in the warehouse with a black screen.
6. The hunt begins. The Chameleon wins by eliminating every survivor. The survivors win if anyone survives the timer.
7. Results and the leaderboard are shown, then everyone returns to the lobby.

## Controls

| Action | Key |
| --- | --- |
| Move / look | `WASD` + mouse |
| Sprint | `Shift` (survivors have stamina) |
| Crouch (survivor) / crawl (Chameleon) | `C` (or left `Ctrl`) |
| Jump | `Space` |
| Dash (everyone) | `F` (5 s cooldown) |
| Paint yourself (survivors) | `G` or right click while aiming at a surface |
| Knife (Chameleon) | Left click |
| Camouflage toggle (Chameleon) | `Q` or right click |
| Detection scan (Chameleon) | `E` |
| Leap (Chameleon) | `R` (8 s cooldown) |
| Slow Pulse (Chameleon) | `T` (20 s cooldown) |
| Decoy (survivors) | `V` (20 s cooldown) |
| Smoke cloud (survivors) | `B` (25 s cooldown) |
| Emotes | `1` wave, `2` dance, `3` taunt, `4` flex |
| Spectate camera (picture-in-picture) | `P` toggle, `[` `]` switch player (or click a name with the mouse freed) |
| Spectator fly (after elimination) | `WASD`, `Space` up, `C` down |

## Features

**Mecha Chameleon**
- Knife attack with a 0.8 s cooldown and about 2.4 m reach. The server checks range, facing and line of sight, so you can't stab through walls.
- **Camouflage**: the Chameleon is almost invisible when still and shows a faint shimmer when moving. It casts no shadow. Camouflage uses up energy (12 s), recharges over time and breaks when you attack.
- **Crawl**: very low and fits under the raised loading docks, where survivors can't follow.
- **Detection scan**: marks every survivor within 22 m through walls for 3.5 s, with a 15 s cooldown. Scanned survivors get a warning.

**Movement and power-ups (everyone)**
- **Trampolines** next to every building bounce you about 6 m up, onto the rooftops. Hold `Space` as you land to go higher.
- **Launch pads** (orange arrows) fling you across the yard.
- **Dash** gives a quick burst in the direction you're moving.
- **Power-ups** respawn 25 s after someone collects them:
  - ⚡ **Speed Boost** (8 s): run 60% faster, and stamina refills.
  - ⬆ **Jump Boost** (10 s): jumps and trampoline bounces go much higher. It's the only way up to the water tower deck.
  - 🛡 **Shield** (survivors only, 25 s): blocks one knife hit. Everyone can see the bubble.
- Some power-ups sit on rooftops and on the water tower, as a reward for climbing.

**Survivors**
- **Paint**: aim at any surface (a crate, brick wall, container, hedge, car, tree or the ground) and press `G`. Your body takes on that surface's texture and colour, and everyone sees it. Stand against a matching surface to blend in. Press `G` at the sky to wash the paint off.
- First-person movement, crouching, sprinting with stamina, and jumping onto crates and docks.
- Hide inside 5 buildings with doorways and two rooms each, on rooftops behind the AC units, inside tree leaves, or behind containers, parked cars, crate stacks, hedges and tanks.
- A **heartbeat** pulse and sound when an uncamouflaged Chameleon is within 12 m.
- Name tags only show for teammates. After elimination you fly around as a spectator.

**Lobby and meta**
- Player list with colours, a HOST badge, open slots and kick buttons. If the host leaves, the host role passes to the next player.
- Lobby chat, round length setting, and copy buttons for the code and invite link.
- Persistent **leaderboard** of wins and losses (`data/leaderboard.json`), shown on the menu and after each round.
- No currency or economy, as per the MVP.

**Special abilities** (cooldowns enforced by the server)
- **Leap** (Chameleon): a forward pounce. It breaks camouflage.
- **Slow Pulse** (Chameleon): every survivor within 9 m that the Chameleon can see is slowed to half speed for 3.5 s.
- **Decoy** (survivors): a running copy of you, with your colour and paint, that turns at walls. If the Chameleon knifes it, it pops and the knife is wasted.
- **Smoke** (survivors): a thick 9 s smoke cloud that blocks sight, and hides anyone inside it from the detection scan.

**Emotes**
- Press `1` to `4` to wave, dance, taunt or flex. The camera swings to third person so you can watch, and moving cancels the emote.
- The Mecha Chameleon automatically plays a kill emote (blade twirl, victory stomp, flex or dance) after every elimination.

**Spectate camera**
- A bar in the top-right corner lists the players you can watch. Their live view appears in a picture-in-picture window while you keep playing.
- To keep it fair, living survivors can only watch other survivors and the Chameleon can't watch anyone. Once eliminated, you can watch everyone, and your camera starts on the Chameleon.

**Maps** (the host picks one in the lobby, or Random)
- **Rustwater Yard**: an industrial yard in daylight, with buildings, containers, docks, a water tower and trampolines up to the rooftops.
- **Blackwood Mansion**: a two-storey house with a grand staircase, servants' stairs, a library, kitchen, bedrooms, bathrooms, a games room with pool table and arcade, chandeliers and a garage.
- **Neon City**: downtown at night, with lit office towers, a park with a fountain, a diner, an arcade, a gas station, a parking lot, a basketball court, a construction scaffold, fire escapes to an apartment rooftop, traffic lights and moving neon.

**Rustwater Yard in detail**
- A daylight sky with sun glow, soft shadows and a city skyline beyond the walls.
- Brick, plaster and metal buildings with windows and plaster interiors, plus rooftop AC units and stairs up to one roof.
- Cracked asphalt, painted road lines, parking bays, sidewalks and grass edges.
- Parked cars, trees, barrels, shipping containers, storage tanks, loading docks and a climbable water tower.
- All textures are generated in code, so there are no image files to download.

## Project layout

```
server.js          HTTP + WebSocket server: lobbies, codes, match phases, knife hits, abilities, leaderboard
shared/maps.js     Map registry, power-ups, abilities and emotes (shared by client and server)
shared/mapkit.js   MapBuilder helpers (walls with doors, stairs, furniture…) + line-of-sight / collision tests
shared/maps/*.js   The maps: yard.js, mansion.js, city.js
public/index.html  Menus, lobby, HUD, end screen
public/style.css   UI styling
public/world.js    Renderer, sky, lighting, procedural textures, every map object, power-up and pad visuals
public/main.js     Movement + collision, trampolines/pads/dash, avatars, paint, abilities, HUD, networking
```

Tunables (hide time, knife range, camo energy, scan radius, round lengths …) are in `CONFIG` at the top of
`server.js`. `HIDE_SECONDS=5 npm start` shortens the hiding phase for quick testing.

## Notes and next steps

- Movement is client-reported (the server clamps values but trusts positions). That's fine for friend lobbies. Public matchmaking would need server-side movement validation.
- Ideas from the design doc for later: more maps (school, lab, mall, factory), Chameleon skins and custom lobby settings. Maps are plain data built with `MapBuilder`. To add one, create `shared/maps/<name>.js` and register it in `shared/maps.js`.
