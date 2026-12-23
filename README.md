# 🧩 Jigsaroo

A jigsaw puzzle app — pick a game, configure the rules, and play.

## Games

- **Classic Jigsaw** — timeless puzzle fun with classic interlocking pieces.
- **Special Pieces** — unconventional pieces: rectangle or wildly irregular shapes.

## Pictures

Each puzzle's cover image is chosen from an **image library** — pick a specific
picture on the setup page, or use **Random** to let the app choose one for you.
The library is managed on the **Settings** page (`/settings`), where you can
upload your own photos and delete ones you no longer want. Pictures are stored
locally in the browser (localStorage), with a few built-in procedurally
generated defaults always available.

The **Settings** page also holds a **Piece Shape** preference: **Regular**
uses the classic interlocking jigsaw shape, while **Square** uses plain
squares. A **Square** preference preselects **Rectangle** for Special Pieces;
Classic Jigsaw always uses interlocking pieces.

## Stats

Every puzzle you finish is recorded — the game, piece count, shape, timer
setting, time taken and moves — and kept locally in the browser. The **Stats**
page (`/stats`, linked from the home page) shows overall totals (puzzles
solved, total time, average time, fastest solve), per-game personal bests, and
your most recent solves, with a **Clear stats** button to wipe the history.

## Playing

The play page clock shows both the **time left** and the **elapsed** time — they
share one clock, so pausing the timer pauses both and the elapsed time always
matches the solve time reported when the puzzle is completed. Choose **No
timer** on the setup page for a relaxed game: there is no countdown and the
board never freezes — the clock simply counts up.

While solving, you can organise loose pieces into **sorting trays** below the
board. Use **+ Tray** / **− Tray** to add or remove trays (up to 5, always at
least one), and drop a piece into any tray band to park it there.

Stuck? Grab a piece and press **Hint** — the pieces that connect to it (its
interlocking neighbours in the solved puzzle, or the neighbours of the whole
cluster it is docked into) glow for a few seconds, wherever they currently
sit.

## Tech Stack

- [React](https://react.dev/) 18
- [Vite](https://vite.dev/) 8
- [React Router](https://reactrouter.com/) 7

## Getting Started

```sh
npm install
npm run dev
```

Then open the local URL Vite prints (usually http://localhost:5173).

## Scripts

| Script          | Description                            |
| --------------- | -------------------------------------- |
| `npm run dev`   | Start the dev server                   |
| `npm run build` | Build the production bundle into `dist` |
| `npm run preview` | Preview the production build        |
| `npm run smoke` | Run the smoke test                     |

## Project Structure

```
src/
  data/games.js      # Game catalog — add a new game here
  games/             # Game logic (art, jigsaw rules, ...)
  pages/             # Home, game setup, and play pages
  components/        # UI components (board, pickers, forms, ...)
```

## Adding a Game

The catalog lives in `src/data/games.js`. Adding a game is just a matter of
adding another entry to `GAMES`: give it an `id`, `name`, `tagline`, `icon`,
`accent` color, and a `fields` array describing the setup options its setup
page should offer.

## License

Private project — all rights reserved.
