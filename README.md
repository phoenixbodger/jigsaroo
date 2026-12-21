# 🧩 Jigsaroo

A jigsaw puzzle app — pick a game, configure the rules, and play.

## Games

- **Classic Jigsaw** — timeless puzzle fun with classic interlocking pieces.
- **Special Pieces** — unconventional pieces: rectangle or wildly irregular shapes.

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
