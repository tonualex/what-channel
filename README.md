# What Channel?

Football and cricket on TV, with the exact channel when it's known.

- `index.html` is the page. It reads `fixtures.json` and `channels.json`.
- `node build.mjs` rebuilds `fixtures.json` from ESPN, the Indian TV operators' programme guides and a UK programme guide. If ESPN or the Indian guides fail, it stops and keeps the old file. If the UK guide fails, UK matches show the rights holders.
- GitHub Actions runs it every evening, India time, and puts the page online.
- Visitor counter: set `COUNTER` near the end of `index.html` to a GoatCounter site code. Empty means no counting.

Channels are never guessed. An independent guide, not affiliated with any league or broadcaster.
