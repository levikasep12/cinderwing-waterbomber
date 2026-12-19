# cinderwing-waterbomber

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/levikasep12/cinderwing-waterbomber/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/levikasep12/cinderwing-waterbomber/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Cinderwing is a complete flight game for the desktop browser. You fly CW-1, an amphibian waterbomber, over the volcanic Emberfall archipelago in a chase view with a full instrument HUD — compass ribbon, speed and altitude tapes, artificial horizon, fuel / water / hull gauges and a live map. Each sortie threads three thermal rings over the ridge, skims the lagoon flat and slow to scoop six tonnes of water, leads the growing wildfires so the drop lands on the flames, and brings her home to the lit strip at Kestrel before fuel or hull runs out. Throttle discipline, bank-to-turn, a stall that drops the nose, flaps, wind and gusts, graded landings, a debrief, and harder sorties with more fires. Synthesized radial-engine and wind audio, no assets, no network.

Controls: mouse or ←/→ roll · ↑/↓ pitch (stick sense) · W/S throttle · Q/E rudder · F flaps · SPACE drop water · P pause · R restart · M mute.

## Run it

```sh
# open game/index.html in a desktop browser, or serve it:
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

The hand-in program copies `game/` and `screenshots/` to `/output` and writes the dossier:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=4qtem8kg&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
