# Extinct-ish 🦖☄️

*A game about the beginning of the end.*

![Extinct-ish teaser: big bang, anime roll call, and a run from the jungle to the sky on fire](docs/teaser.gif)

A top-down dino roguelite made for a Thanksgiving game jam. Hatch, eat, grow, dodge
everything the Cretaceous throws at you, and get as far as you can before the meteor
lands. You will die. Your fossils make the next dino a little less doomed.

**Play:** https://arongida.github.io/dino-jam/

![In-game: an Adult T-Rex entering The Sky Is On Fire, lava pouring from the wall](docs/screenshot.png)

## Jam themes

| Theme | How it shows up |
|---|---|
| **Beginning of time** | Dinosaurs, a big bang cold open, and the meteor that ends every run |
| **Adapt to survive** | Roguelite loop: die, collect fossils, buy permanent upgrades on the evolution tree |
| **Growing things** | Your dino grows during a run (Hatchling → Juvenile → Adult → Absolute Unit), and the evolution tree in the Nest literally grows with each upgrade |

## How to play

| Key | Action |
|---|---|
| `A` / `D` or `←` / `→` | Steer |
| `Space` | Jump (clears low obstacles) |
| `Shift` | Your dino's ability |
| `P` / `Esc` | Pause |
| `M` | Mute / unmute |

- **Eat** ferns and fruit to grow. Bigger dinos have more hearts and smash through rocks, but turn slower and are easier to hit. Fruit also heals.
- **Getting hit** costs a heart *and* knocks growth out of you, which can shrink you back a stage.
- **Jump** over rocks, rivals and fallen trees. Land on mammals or mosquitoes to **stomp** them; an Absolute Unit landing smashes everything nearby.
- Scrape past danger without getting hit for a **CLOSE!** fossil bonus.
- **Fossils** come from pickups, distance, how big you got, and a bonus for making it all the way to the meteor.
- Spend them in **the Nest** on the evolution tree, or on unlocking new dinos.

### Dinos

Every dino costs the same and has the same stat budget. Your first one is free.

| Dino | Strength | Ability |
|---|---|---|
| **T-Rex** | Grows fastest | **Roar**: clears a cone ahead of you |
| **Triceratops** | Most hearts | **Charge**: unstoppable for a moment, no steering |
| **Velociraptor** | Fastest steering, fragile | **Dash**: quick sidestep |
| **Stegosaurus** | Sturdy | **Tail Spin**: bowls obstacles back up the screen; chain hits pay fossils |

### The run

| Distance | Biome | Watch out for |
|---|---|---|
| 0 m | Fern Jungle | Boulders, falling trees, food-stealing mammals |
| 350 m | Swamp | Tar pits, mosquito swarms |
| 700 m | Volcanic Plains | Lava flows, charging rival dinos |
| 1050 m | The Sky Is On Fire | Meteorites, diving pterosaurs |
| 1500 m | — | The meteor. Reach it to see the ending. |

### Evolution tree

Toughness (+hearts), Legs (steering), Metabolism (double-bite chance), Thick Skin
(hits cost less growth), Instinct (shorter ability cooldown), Early Bloomer (hatch as a Juvenile).

## Tech

- [Phaser 3](https://phaser.io/) + TypeScript + Vite
- **No asset files.** All pixel art is generated in code at startup from character grids
  and small drawing functions. Dinos are built from parts (head, body, legs, tail, extras)
  and auto-outlined; skeletons and locked silhouettes are palette swaps of the same grids.
- **No audio files either.** Sound effects and music are synthesized with the Web Audio
  API: square/triangle/saw oscillators and filtered noise, plus a small step sequencer
  for the per-biome tracks.
- Progress is saved in `localStorage`.
- 320×180 art resolution on a 640×360 canvas with a 2× camera zoom, so growth stages
  scale in whole screen pixels.

## Development

```bash
npm install
npm run dev       # dev server with hot reload
npm run build     # type-check + production build -> dist/
npm run preview   # serve the production build locally
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/pages.yml`
(the repo's Pages source must be set to **GitHub Actions**).

### Project layout

```
src/
  main.ts            game config, scene list
  scenes/            Boot (press any key) → Intro → Title → Nest ⇄ Select → Run (+ Pause) → Ending
  data/              dinos, abilities, stages, biomes, upgrades, all the jokes
  systems/           audio synth, save/load, stat + reward calculations
  sprites/           pixel-art generators (dino parts, plants, biome tiles, enemies)
```

Most tuning lives in `src/data/`: stage thresholds, dino stats, ability cooldowns,
biome hazard and enemy weights, upgrade costs.

### Debugging

The game instance is exposed as `window.__game`. Handy console snippets:

```js
const run = __game.scene.getScene('Run');
run.distance = 1040;        // skip ahead to a biome
run.invulnUntil = 1e12;     // god mode
localStorage.removeItem('extinctish-save-v1'); // wipe progress
```
