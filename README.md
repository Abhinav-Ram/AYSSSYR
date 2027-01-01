# AYSSSYR

**As You Sow, So Shall You Reap** is a two-player browser game based on Pallanguzhi, the traditional South Indian seed-sowing game, with a public bank twist.

**Play it here:** https://abhinav-ram.github.io/AYSSSYR/

## How to play

- Two players share one screen. Each side has six pits of six seeds and one public bank.
- On your turn, click one of your pits. Its seeds are sown clockwise, one at a time.
- **Rule of 3:** whenever a pit reaches exactly three seeds, they go straight to the owner of that side, even on the other player's turn.
- After the last seed, it depends on what comes next:

| What's next | What happens |
|---|---|
| A pit with seeds | Click it to pick them up and keep sowing |
| A public bank with seeds | Turn ends |
| An empty pit, then a public bank | Confirm to invest in that bank |
| An empty pit or empty bank, then a pit with seeds | Confirm to capture that pit and the one opposite |
| Two empty spots | Turn ends |

- A round ends when the player to move has no seeds in their pits. Leftover seeds go to the owner of that side. A bank goes to its investor, or is split if both invested (an odd seed stays). The game pauses and shows the full count before the next round.
- Each player then refills their pits with six seeds each. Pits you can't fill are closed, and you lose if you can't fill even one. If neither player can, the game is a draw.

## Not implemented yet

- Saving a game and loading it later.

## Run locally

Requires [Node.js](https://nodejs.org/).

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

Built with React, Vite, Tailwind CSS and Konva.
