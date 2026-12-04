# Tiny World

Watch a tiny civilization rise and fall in your browser.

Four small peoples settle a randomly generated world with seas, plains, forests and mountains. Their camps grow into villages, towns and cities. They trade, go to war, catch plagues, invent things, rebel and collapse. You can't steer anything; you just watch, and a plain-English chronicle on the side tells the story.

**Try it:** https://unicornkiller42.github.io/civilization-sim/

- Pause, change the speed (years per second) or start a new world. Space pauses, N starts a new world.
- Every world has a seed in the address (`#seed=2026`), so you can share a world.
- Hover a settlement for details. Click a settlement or a traveler to follow it; a card keeps its story from the chronicle. Click a line in the chronicle to find the place on the map.

## Run it yourself

It is plain JavaScript modules with no build step and no dependencies. Serve the folder with any static server and open `index.html`:

```
python3 -m http.server
```

Run the checks with `npm test` (Node 20 or newer).

## License

MIT
