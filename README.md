# kwibaka-game-alendo

阿尔林铎棋 / Alendo — a triangular-board Othello variant from
**Hypergryph's 《来自星尘》 (Ex Astris)** mini-game.

Mounted as `src/games/alendo` on
[kwibaka-boardgame-platform](https://github.com/ZangXuanyi/kwibaka-boardgame-platform).

- 8×8-equivalent regular hexagonal board made of 96 unit triangles (side 4).
- Six centre pieces form a small hexagon (three black, three white).
- Captures follow straight strips of triangles of height √3/2; a strip is a
  trapezoid/parallelogram with own pieces at both ends and opponent pieces in
  between.
- Host chooses black/white before start; move hints are always on; counts,
  resignation, and spectator chat are supported.

Source attribution: the rules and board concept are from Hypergryph's
《来自星尘》. This is an unofficial fan implementation.

## Layout

```text
types.ts / game.ts / metadata.ts / worker.ts
web/alendo.js
```

## License

AGPL-3.0-only. See `LICENSE`.
