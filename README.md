# AYSSSYR

**As You Sow, So Shall You Reap** is a two-player browser game based on Pallanguzhi, the traditional South Indian seed-sowing game, with a public bank twist.

**Play it here:** https://abhinav-ram.github.io/AYSSSYR/

## How to play

- Two players share one screen. Each side has six pits of six seeds and one public bank.
- On your turn, click one of your pits to sow its seeds clockwise, one at a time.
- If the next pit has seeds, click it to keep going.
- If the next pit is empty and the one after it has seeds, you capture those seeds and the ones opposite.
- Landing just before a public bank can let you invest in it. Investors share the bank's seeds when the round ends.
- When a pit has exactly three seeds, its owner can claim them.
- A round ends when the player to move has no seeds left. Pits are then refilled from each player's own seeds, and you lose if you can't fill even one.

## Run locally

Requires [Node.js](https://nodejs.org/).

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

Built with React, Vite, Tailwind CSS and Konva.
