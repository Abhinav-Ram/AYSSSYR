/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum Player {
  P1 = 0,
  P2 = 1,
}

export interface GameState {
  pits: number[]; // 14 pits: [P1_0, P1_1, P1_2, B0, P1_3, P1_4, P1_5, P2_0, P2_1, P2_2, B1, P2_3, P2_4, P2_5]
  privateBanks: [number, number]; // [P1, P2]
  investments: {
    [bankIndex: number]: Set<Player>;
  };
  currentPlayer: Player;
  isGameOver: boolean;
  winner: Player | null;
  round: number;
  message: string;
  isSowing: boolean;
  activePits: boolean[]; // Which pits are "rubbed out" (false) or active (true)
  pendingLapIndex: number | null; // Index of the pit to be picked up for the next lap
  roundStarter: Player;
  pendingAction: {
    type: 'capture' | 'investment' | 'refill';
    indices?: number[];
    seeds?: number;
  } | null;
}

export const INITIAL_SEEDS = 6;
export const TOTAL_PITS = 14;
export const PUBLIC_BANK_INDICES = [3, 10];
export const P1_PITS = [0, 1, 2, 4, 5, 6]; // Indices in the 14-array that are normal pits for P1
// Wait, let's re-index for clarity.
// 0, 1, 2, (3=B0), 4, 5, 6  <- P1 Side
// 7, 8, 9, (10=B1), 11, 12, 13 <- P2 Side

export const BOARD_LAYOUT = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

export function getOppositePit(index: number): number {
  return 13 - index;
}

export function isPublicBank(index: number): boolean {
  return index === 3 || index === 10;
}

export function getPitOwner(index: number): Player {
  return index < 7 ? Player.P1 : Player.P2;
}
