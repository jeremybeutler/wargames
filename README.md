# Wargames

**A full-stack, multiplayer strategy map game.** Players host a campaign on a laptop or TV,
friends join from their phones by QR code, and the server runs the rules, the bots and the
turn order. Two campaigns ship today on large, zoomable illustrated maps, with terrain that
changes how far armies can move.

`Java 17` · `Spring Boot` · `JPA` · `PostgreSQL / H2` · `Vue 3` · `Vite` · `WebRTC` · `Docker` · `Python`

---

## What this project demonstrates

| | |
| --- | --- |
| **Server-authoritative game logic** | Movement, combat, hidden positions, turn order, alliances and victory are all validated by the Spring Boot API; the browser only renders. |
| **Game AI** | Easy and hard bots for each campaign. Hard bots simulate the dice before each fight and only take good odds, and bots only see what a human on their team could see. A server-side scheduler paces bot turns so everyone can watch them play out. |
| **Spatial computation** | Paths are split into the terrain segments they cross and charged per terrain type, with river crossings, sailing between ports over a generated land/water mask, and impassable borders. |
| **Security without accounts** | No login: each seat gets a random 256-bit secret in an HttpOnly, SameSite=Strict, path-scoped cookie; the server stores only its SHA-256 hash. Map editing is gated by a separate admin token. |
| **Real-time features** | Text chat with rate limiting and a voice channel over browser-to-browser WebRTC, with the server relaying only connection setup. |
| **Image and data pipeline** | Python tooling that generates terrain data from map art (scikit-image), builds AI-upscaled (Real-ESRGAN) multi-level tile pyramids, and loads only the tiles in view. |
| **Optional generative AI** | A round-by-round chronicle that an LLM can retell, sending only public game facts and never player names. Off unless an API key is set. |
| **Deployment** | One Docker image serving API + frontend, a Render blueprint with Neon Postgres, and scripts that host a game from a home PC through a Cloudflare or Tailscale tunnel. |
| **Testing** | 89 JUnit tests covering game rules, movement math, seat sessions, chat and editor write protection. |

About 7,500 lines of Java and 8,000 lines of Vue/TypeScript.

## Architecture

```
frontend/   Vue 3 + Vite: lobby, map renderer, tile loader, map editor, chat/voice UI
backend/    Spring Boot REST API
  game rules      GameSessionController, ThronesGame, MovementPathCalculator, Battle
  bots            WarBot, ThronesBot, ThronesDeadAi, BotScheduler
  sessions        SeatSessions (hashed seat secrets), ChatService (chat + WebRTC signalling)
  map data        Campaign / Place / Route / Event / Army / TerrainRegion (JPA repositories)
scripts/    Python map, terrain and tile tooling; PowerShell hosting and test-game scripts
Dockerfile, render.yaml   single-image production deploy
```

## Run it locally

Requires Java 17+, Maven and Node 20+.

```sh
cd backend && mvn spring-boot:run      # API on :8080, file-backed H2 database, seeded on first run
cd frontend && npm install && npm run dev
```

Open the Vite URL; it proxies `/api` to the Java server. To spin up a game with every seat
filled in separate browser tabs:

```powershell
.\scripts\test-game.ps1 -Players 8 -Start
```

## Further reading

Rules for each campaign, hosting and deployment steps, the campaign REST API, the map
editor, and the terrain and tile pipelines are documented in [docs/GUIDE.md](docs/GUIDE.md).

---

Built by **Jeremy Beutler**. Interested in something similar for your team or product? [Get in touch](https://github.com/jeremybeutler).
