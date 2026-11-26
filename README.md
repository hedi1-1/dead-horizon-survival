# Dead Horizon

**Status: In development — early playable prototype.**

Dead Horizon is a dependency-free, browser-playable first-person zombie survival sandbox with a ray-cast 2.5D view. Scavenge an abandoned town, manage scarce supplies, and choose when to fight, flee, or stay quiet. This early build includes a day/night cycle, animated zombies, melee and firearm combat, loot, survival stats, crafting, barricades, and local saves.

## Run

Open the project through a local static web server (ES modules are not supported consistently from `file://` URLs):

```powershell
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Controls

- **WASD / arrow keys** — move
- **Mouse** — look around (click the game view to capture the mouse); **left/right arrows** also turn
- **Shift** — sprint (drains stamina and creates more noise); **Ctrl** — crouch (move quietly and reduce zombie sight range)
- **Space** — melee attack (uses a carried knife or wooden stake if available)
- **Q** — switch between melee and a carried pistol; **left mouse / G** fire; **R** reload from loose 9mm rounds
- **E** — scavenge a nearby cache
- **F** — eat or drink the most-needed carried item
- **H** — treat bleeding or use painkillers
- **I** — open inventory
- **C** — craft a bandage from fabric scraps or a wooden stake from scrap wood
- **B** — barricade a nearby entrance with three scrap wood
- **Esc** — pause and save

Survival is saved in browser local storage. Resume is available from the title screen; starting a new run replaces the existing save.

## Structure

- `src/main.js` — game loop, input, interactions, and saving
- `src/world.js` — town layout, building access, and collision
- `src/entities.js` — zombie state and behavior
- `src/systems.js` — survival stats, inventory, and loot
- `src/render.js` — first-person ray-cast renderer and sprite billboards
- `src/ui.js` — HUD, inventory, and crafting panels

## Third-party art

- `assets/Zombie/walk/` and `assets/Zombie/Attack/` — animated first-person shooter zombie frames from “Zombie shooter sprites (3d like)” by Jorge Avila, downloaded from [OpenGameArt](https://opengameart.org/content/zombie-shooter-sprites-3d-like), licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The included PNG frames are rendered as animated, camera-facing zombies. No external asset requests are made at runtime.
