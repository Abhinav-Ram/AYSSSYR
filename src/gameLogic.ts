import { Player, GameState, Highlight, RoundSummary, INITIAL_SEEDS, TOTAL_PITS, PUBLIC_BANK_INDICES, getPitOwner, isPublicBank, getOppositePit } from './types';

export function createInitialState(): GameState {
  const pits = new Array(TOTAL_PITS).fill(0);
  const activePits = new Array(TOTAL_PITS).fill(true);
  
  // Normal pits start with 6 seeds
  for (let i = 0; i < TOTAL_PITS; i++) {
    if (!isPublicBank(i)) {
      pits[i] = INITIAL_SEEDS;
    }
  }

  return {
    pits,
    privateBanks: [0, 0],
    investments: {
      3: new Set<Player>(),
      10: new Set<Player>(),
    },
    currentPlayer: Player.P1,
    isGameOver: false,
    winner: null,
    round: 1,
    message: "Player 1's Turn",
    isSowing: false,
    activePits,
    roundStarter: Player.P1,
    highlight: null,
    waitingFor: null,
    roundSummary: null,
  };
}

export class GameEngine {
  /**
   * Plays a whole turn and returns every animation step in order.
   * Steps with `waitingFor` set pause until the player acts.
   * The last step is the resting state, ready for the next player.
   */
  static playTurn(state: GameState, startIndex: number): GameState[] {
    const steps: GameState[] = [];
    let current: GameState = { ...state, isSowing: true };

    const step = (changes: Partial<GameState>, highlight: Highlight | null) => {
      current = { ...current, waitingFor: null, ...changes, highlight };
      steps.push(current);
    };

    const player = state.currentPlayer;
    const sowingMessage = `Player ${player + 1} is sowing...`;
    let pickupIndex = startIndex;
    let endMessage = '';

    while (true) {
      // Pick up
      let seedsInHand = current.pits[pickupIndex];
      step(
        { pits: this.withPits(current.pits, { [pickupIndex]: 0 }), message: sowingMessage },
        { kind: 'pickup', indices: [pickupIndex] }
      );

      // Drop one by one
      let index = pickupIndex;
      while (seedsInHand > 0) {
        index = this.nextIndex(current, index);
        seedsInHand--;
        step(
          { pits: this.withPits(current.pits, { [index]: current.pits[index] + 1 }), message: sowingMessage },
          { kind: 'drop', indices: [index] }
        );

        // Rule of 3: goes straight to the owner of that side
        if (!isPublicBank(index) && current.pits[index] === 3) {
          const owner = getPitOwner(index);
          step(
            {
              pits: this.withPits(current.pits, { [index]: 0 }),
              privateBanks: this.withSeeds(current.privateBanks, owner, 3),
              message: `Player ${owner + 1} collects 3 seeds!`,
            },
            { kind: 'collect', indices: [index], moved: [{ index, seeds: 3, to: owner }] }
          );
        }
      }

      // Look at what comes after the last seed
      const next = this.nextIndex(current, index);
      if (current.pits[next] > 0) {
        if (isPublicBank(next)) {
          endMessage = 'Landed before a public bank with seeds.';
          break;
        }
        step(
          { waitingFor: 'continue', message: 'Landed before seeds! Click the highlighted pit to continue.' },
          { kind: 'target', indices: [next] }
        );
        pickupIndex = next;
        continue;
      }

      // Empty pit or empty bank: look one further
      step({}, { kind: 'peek', indices: [next] });
      const target = this.nextIndex(current, next);

      if (isPublicBank(target)) {
        const investors = new Set(current.investments[target]);
        investors.add(player);
        const bankName = `Bank ${target === 3 ? 1 : 2}`;
        step(
          { waitingFor: 'investment', message: `Landed before ${bankName}! Confirm to invest.` },
          { kind: 'target', indices: [target] }
        );
        endMessage = `Player ${player + 1} invested in ${bankName}!`;
        step(
          { investments: { ...current.investments, [target]: investors }, message: endMessage },
          { kind: 'invest', indices: [target] }
        );
      } else if (current.pits[target] > 0) {
        const pits = [target, getOppositePit(target)].filter(i => current.pits[i] > 0);
        const moved = pits.map(i => ({ index: i, seeds: current.pits[i], to: player }));
        const captured = moved.reduce((sum, m) => sum + m.seeds, 0);
        endMessage = `Player ${player + 1} captured ${captured} seeds!`;
        step(
          { waitingFor: 'capture', message: `Capture opportunity! Confirm to claim ${captured} seeds.` },
          { kind: 'target', indices: pits }
        );
        step(
          {
            pits: this.withPits(current.pits, Object.fromEntries(pits.map(i => [i, 0]))),
            privateBanks: this.withSeeds(current.privateBanks, player, captured),
            message: endMessage,
          },
          { kind: 'capture', indices: pits, moved }
        );
      } else {
        endMessage = 'Two empty spots in a row.';
      }
      break;
    }

    // Pass the turn
    const nextPlayer = player === Player.P1 ? Player.P2 : Player.P1;
    const passed: GameState = { ...current, currentPlayer: nextPlayer };
    if (this.isRoundOver(passed)) {
      const settled = this.settleRound(current);
      const refilled = this.refill(settled);
      step(
        {
          waitingFor: 'nextRound',
          roundSummary: this.summarizeRound(current, settled, refilled),
          message: `Round ${current.round} over! Player ${nextPlayer + 1} has no seeds to sow.`,
        },
        { kind: 'roundEnd', indices: [] }
      );
      step({ ...settled, roundSummary: current.roundSummary }, settled.highlight!);
      step({ ...refilled, isSowing: false }, null);
    } else {
      step(
        { currentPlayer: nextPlayer, isSowing: false, message: `${endMessage} Player ${nextPlayer + 1}'s turn.` },
        null
      );
    }

    return steps;
  }

  /** Next spot clockwise, skipping closed pits. */
  private static nextIndex(state: GameState, index: number): number {
    let next = (index - 1 + TOTAL_PITS) % TOTAL_PITS;
    while (!state.activePits[next] && !isPublicBank(next)) {
      next = (next - 1 + TOTAL_PITS) % TOTAL_PITS;
    }
    return next;
  }

  private static withPits(pits: number[], changes: Record<number, number>): number[] {
    return pits.map((seeds, i) => changes[i] ?? seeds);
  }

  private static withSeeds(banks: [number, number], player: Player, seeds: number): [number, number] {
    return player === Player.P1 ? [banks[0] + seeds, banks[1]] : [banks[0], banks[1] + seeds];
  }

  static isRoundOver(state: GameState): boolean {
    const currentPlayerPits = state.currentPlayer === Player.P1 ? [0,1,2,4,5,6] : [7,8,9,11,12,13];
    const canMove = currentPlayerPits.some(i => state.pits[i] > 0 && state.activePits[i]);
    return !canMove;
  }

  /** Pays out the public banks, and gives leftover pit seeds to the owner of that side. */
  private static settleRound(state: GameState): GameState {
    const newState: GameState = {
      ...state,
      pits: [...state.pits],
      privateBanks: [state.privateBanks[0], state.privateBanks[1]],
      investments: { ...state.investments },
      message: 'Settling banks and collecting leftover seeds...',
    };
    const moved: NonNullable<Highlight['moved']> = [];
    const pay = (index: number, seeds: number, to: Player) => {
      if (seeds === 0) return;
      newState.pits[index] -= seeds;
      newState.privateBanks[to] += seeds;
      moved.push({ index, seeds, to });
    };

    for (let i = 0; i < TOTAL_PITS; i++) {
      if (!isPublicBank(i)) {
        pay(i, newState.pits[i], getPitOwner(i));
        continue;
      }
      const investors = Array.from(newState.investments[i]);
      if (investors.length === 1) {
        pay(i, newState.pits[i], investors[0]);
      } else if (investors.length === 2) {
        // An odd seed stays in the bank
        const half = Math.floor(newState.pits[i] / 2);
        pay(i, half, Player.P1);
        pay(i, half, Player.P2);
      }
      newState.investments[i] = new Set<Player>();
    }

    newState.highlight = { kind: 'settle', indices: [...new Set(moved.map(m => m.index))], moved };
    return newState;
  }

  private static summarizeRound(before: GameState, settled: GameState, refilled: GameState): RoundSummary {
    const moved = settled.highlight?.moved ?? [];
    const paidFrom = (from: (index: number) => boolean): [number, number] => {
      const sum = (to: Player) =>
        moved.filter(m => m.to === to && from(m.index)).reduce((total, m) => total + m.seeds, 0);
      return [sum(Player.P1), sum(Player.P2)];
    };
    const countPits = (player: Player) =>
      refilled.activePits.filter((active, i) => active && !isPublicBank(i) && getPitOwner(i) === player).length;

    return {
      round: before.round,
      wallets: before.privateBanks,
      leftovers: paidFrom(i => !isPublicBank(i)),
      banks: PUBLIC_BANK_INDICES.map((bank, i) => ({
        name: `Bank ${i + 1}`,
        seeds: before.pits[bank],
        investors: Array.from(before.investments[bank]).sort(),
        paid: paidFrom(index => index === bank),
        stays: settled.pits[bank],
      })),
      totals: settled.privateBanks,
      nextPits: [countPits(Player.P1), countPits(Player.P2)],
      nextWallets: refilled.privateBanks,
      isGameOver: refilled.isGameOver,
    };
  }

  /** Refills each side from its own wallet; pits that can't be filled are closed. */
  private static refill(state: GameState): GameState {
    const newState: GameState = {
      ...state,
      pits: [...state.pits],
      activePits: [...state.activePits],
      privateBanks: [state.privateBanks[0], state.privateBanks[1]],
    };

    const totalSeeds = [newState.privateBanks[0], newState.privateBanks[1]];
    newState.privateBanks = [0, 0];
    
    let p1PitsFilled = 0;
    for (let i = 0; i < 7; i++) {
      if (isPublicBank(i)) continue;
      if (totalSeeds[0] >= 6) {
        newState.pits[i] = 6;
        totalSeeds[0] -= 6;
        newState.activePits[i] = true;
        p1PitsFilled++;
      } else {
        newState.pits[i] = 0;
        newState.activePits[i] = false;
      }
    }
    newState.privateBanks[0] = totalSeeds[0];

    let p2PitsFilled = 0;
    for (let i = 7; i < 14; i++) {
      if (isPublicBank(i)) continue;
      if (totalSeeds[1] >= 6) {
        newState.pits[i] = 6;
        totalSeeds[1] -= 6;
        newState.activePits[i] = true;
        p2PitsFilled++;
      } else {
        newState.pits[i] = 0;
        newState.activePits[i] = false;
      }
    }
    newState.privateBanks[1] = totalSeeds[1];

    if (p1PitsFilled === 0 && p2PitsFilled === 0) {
      newState.isGameOver = true;
      newState.winner = null;
      newState.message = "Game Over! It's a draw, neither player can fill a pit.";
    } else if (p1PitsFilled === 0 || p2PitsFilled === 0) {
      newState.isGameOver = true;
      newState.winner = p1PitsFilled > 0 ? Player.P1 : Player.P2;
      newState.message = `Game Over! Player ${newState.winner + 1} Wins!`;
    } else {
      newState.round++;
      // Alternate round starter
      newState.roundStarter = newState.roundStarter === Player.P1 ? Player.P2 : Player.P1;
      newState.currentPlayer = newState.roundStarter;
      newState.message = `Round ${newState.round} Started! Player ${newState.currentPlayer + 1} begins.`;
    }

    return newState;
  }
}
