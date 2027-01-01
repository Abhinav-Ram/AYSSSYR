import { Player, GameState, INITIAL_SEEDS, TOTAL_PITS, PUBLIC_BANK_INDICES, getPitOwner, isPublicBank, getOppositePit } from './types';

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
    pendingLapIndex: null,
    roundStarter: Player.P1,
    pendingAction: null,
  };
}

export class GameEngine {
  static sow(state: GameState, startIndex: number): GameState {
    let newState: GameState = { 
      ...state, 
      pits: [...state.pits], 
      privateBanks: [state.privateBanks[0], state.privateBanks[1]],
      investments: { ...state.investments },
      pendingLapIndex: null,
      pendingAction: null
    };

    let seedsInHand = newState.pits[startIndex];
    newState.pits[startIndex] = 0;
    
    let currentIndex = startIndex;
    
    while (seedsInHand > 0) {
      // Find next active pit
      let nextIndex = (currentIndex - 1 + TOTAL_PITS) % TOTAL_PITS;
      while (!newState.activePits[nextIndex] && !isPublicBank(nextIndex)) {
        nextIndex = (nextIndex - 1 + TOTAL_PITS) % TOTAL_PITS;
      }
      currentIndex = nextIndex;

      newState.pits[currentIndex]++;
      seedsInHand--;
      
      // Manual Discount Rule: Removed automatic claim from here

      if (seedsInHand === 0) {
        // Find next active pit for lap/capture check
        let nextIdx = (currentIndex - 1 + TOTAL_PITS) % TOTAL_PITS;
        while (!newState.activePits[nextIdx] && !isPublicBank(nextIdx)) {
          nextIdx = (nextIdx - 1 + TOTAL_PITS) % TOTAL_PITS;
        }
        
        const nextPitSeeds = newState.pits[nextIdx];
        
        if (isPublicBank(nextIdx)) {
          if (nextPitSeeds === 0) {
            newState.pendingAction = {
              type: 'investment',
              indices: [nextIdx]
            };
            newState.message = `Landed before an empty Public Bank! Click to confirm investment.`;
          } else {
            newState.message = "Turn ended: Landed before a Public Bank.";
            newState.currentPlayer = newState.currentPlayer === Player.P1 ? Player.P2 : Player.P1;
            if (this.isRoundOver(newState)) newState = this.prepareRefill(newState);
          }
          return newState;
        } else if (nextPitSeeds > 0) {
          newState.pendingLapIndex = nextIdx;
          newState.message = "Landed before seeds! Click the highlighted pit to continue your lap.";
          return newState;
        } else {
          // Next active pit is empty - Check for Capture/Investment
          let afterNextIdx = (nextIdx - 1 + TOTAL_PITS) % TOTAL_PITS;
          while (!newState.activePits[afterNextIdx] && !isPublicBank(afterNextIdx)) {
            afterNextIdx = (afterNextIdx - 1 + TOTAL_PITS) % TOTAL_PITS;
          }

          if (newState.pits[afterNextIdx] === 0) {
            newState.message = "Turn ended: Multiple empty pits ahead.";
            newState.currentPlayer = newState.currentPlayer === Player.P1 ? Player.P2 : Player.P1;
            if (this.isRoundOver(newState)) newState = this.prepareRefill(newState);
          } else {
            const targetIndex = afterNextIdx;
            if (isPublicBank(targetIndex)) {
              newState.pendingAction = {
                type: 'investment',
                indices: [targetIndex]
              };
              newState.message = `Landed before an empty pit followed by a Public Bank! Click to confirm investment.`;
            } else {
              const oppositeIndex = getOppositePit(targetIndex);
              // Rule: Capture one side even if other is deactivated
              const captured = newState.pits[targetIndex] + (newState.activePits[oppositeIndex] ? newState.pits[oppositeIndex] : 0);
              newState.pendingAction = {
                type: 'capture',
                indices: [targetIndex, oppositeIndex],
                seeds: captured
              };
              newState.message = `Capture opportunity! Click to claim ${captured} seeds.`;
            }
          }
          return newState;
        }
      }
    }
    
    return newState;
  }

  static claimDiscount(state: GameState, index: number): GameState {
    if (state.pits[index] !== 3 || isPublicBank(index)) return state;
    
    let newState: GameState = { 
      ...state, 
      pits: [...state.pits], 
      privateBanks: [state.privateBanks[0], state.privateBanks[1]]
    };
    
    const owner = getPitOwner(index);
    newState.privateBanks[owner] += 3;
    newState.pits[index] = 0;
    newState.message = `Player ${owner + 1} claimed a 3-seed discount!`;
    
    return newState;
  }

  static confirmAction(state: GameState): GameState {
    let newState: GameState = { 
      ...state, 
      pits: [...state.pits], 
      privateBanks: [state.privateBanks[0], state.privateBanks[1]],
      investments: { ...state.investments },
      pendingAction: null
    };

    const action = state.pendingAction;
    if (!action) return state;

    if (action.type === 'investment') {
      const bankIndex = action.indices![0];
      const newInvestments = new Set(newState.investments[bankIndex]);
      newInvestments.add(newState.currentPlayer);
      newState.investments[bankIndex] = newInvestments;
      newState.message = "Investment confirmed.";
      newState.currentPlayer = newState.currentPlayer === Player.P1 ? Player.P2 : Player.P1;
    } else if (action.type === 'capture') {
      const [target, opposite] = action.indices!;
      newState.privateBanks[newState.currentPlayer] += action.seeds!;
      newState.pits[target] = 0;
      newState.pits[opposite] = 0;
      newState.message = `Captured ${action.seeds} seeds!`;
      newState.currentPlayer = newState.currentPlayer === Player.P1 ? Player.P2 : Player.P1;
    } else if (action.type === 'refill') {
      return this.executeRefill(newState);
    }

    if (this.isRoundOver(newState)) {
      newState = this.prepareRefill(newState);
    }

    return newState;
  }

  static isRoundOver(state: GameState): boolean {
    const currentPlayerPits = state.currentPlayer === Player.P1 ? [0,1,2,4,5,6] : [7,8,9,11,12,13];
    const canMove = currentPlayerPits.some(i => state.pits[i] > 0 && state.activePits[i]);
    return !canMove;
  }

  static prepareRefill(state: GameState): GameState {
    let newState = { ...state };
    newState.pendingAction = { type: 'refill' };
    newState.message = "Round ended! Click to settle banks and refill pits.";
    return newState;
  }

  static executeRefill(state: GameState): GameState {
    let newState: GameState = { 
      ...state, 
      pits: [...state.pits], 
      privateBanks: [state.privateBanks[0], state.privateBanks[1]],
      investments: { ...state.investments }
    };
    
    // 1. Settle Banks
    for (const bankIndexStr in newState.investments) {
      const bankIndex = parseInt(bankIndexStr);
      const investors = Array.from(newState.investments[bankIndex]);
      const seeds = newState.pits[bankIndex];
      
      if (investors.length === 1) {
        newState.privateBanks[investors[0]] += seeds;
        newState.pits[bankIndex] = 0;
      } else if (investors.length === 2) {
        const half = Math.floor(seeds / 2);
        newState.privateBanks[0] += half;
        newState.privateBanks[1] += half;
        newState.pits[bankIndex] = seeds % 2;
      }
      newState.investments[bankIndex] = new Set<Player>();
    }

    // 2. Refilling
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

    if (p1PitsFilled === 0 || p2PitsFilled === 0) {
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
