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
| Knife (Chameleon) | Left click |
| Camouflage toggle (Chameleon) | `Q` or right click |
| Detection scan (Chameleon) | `E` |
| Spectator fly (after elimination) | `WASD`, `Space` up, `C` down |

## Features

**Mecha Chameleon**
- Knife attack with a 0.8 s cooldown and about 2.4 m reach. The server checks range, facing and line of sight, so you can't stab through walls.
- **Camouflage**: the Chameleon is almost invisible when still and shows a faint shimmer when moving. It casts no shadow. Camouflage uses up energy (12 s), recharges over time and breaks when you attack.
- **Crawl**: very low and fits under the raised loading docks, where survivors can't follow.
- **Detection scan**: marks every survivor within 22 m through walls for 3.5 s, with a 15 s cooldown. Scanned survivors get a warning.

**Survivors**
- First-person movement, crouching, sprinting with stamina, and jumping onto crates and docks.
- Hide inside 5 buildings with doorways and two rooms each, or behind containers, crate stacks, hedges and tanks.
- A **heartbeat** pulse and sound when an uncamouflaged Chameleon is within 12 m.
- Name tags only show for teammates. After elimination you fly around as a spectator.

**Lobby and meta**
- Player list with colours, a HOST badge, open slots and kick buttons. If the host leaves, the host role passes to the next player.
- Lobby chat, round length setting, and copy buttons for the code and invite link.
- Persistent **leaderboard** of wins and losses (`data/leaderboard.json`), shown on the menu and after each round.
- No currency or economy, as per the MVP.

## Project layout

```
server.js          HTTP + WebSocket server: lobbies, codes, match phases, knife hits, abilities, leaderboard
shared/map.js      "Rustwater Yard" map (shared by client and server) + line-of-sight test
public/index.html  Menus, lobby, HUD, end screen
public/style.css   UI styling
public/main.js     Three.js renderer, movement + collision, avatars, abilities, HUD, networking
```

Tunables (hide time, knife range, camo energy, scan radius, round lengths …) are in `CONFIG` at the top of
`server.js`. `HIDE_SECONDS=5 npm start` shortens the hiding phase for quick testing.

## Notes and next steps

- Movement is client-reported (the server clamps values but trusts positions). That's fine for friend lobbies. Public matchmaking would need server-side movement validation.
- Ideas from the design doc for later: more maps (school, lab, mall, factory), Chameleon skins, more hiding spots, custom lobby settings, a follow-cam spectator mode and more camouflage abilities. The map is plain data in `shared/map.js`, so adding maps is straightforward.
