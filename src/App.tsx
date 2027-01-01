/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Stage, Layer, Circle, Text, Group, Rect } from 'react-konva';
import type Konva from 'konva';
import { motion } from 'motion/react';
import { Trophy, RotateCcw, Info, TrendingUp, Wallet } from 'lucide-react';
import confetti from 'canvas-confetti';
import { Player, GameState, HighlightKind, RoundSummary, INITIAL_SEEDS, isPublicBank, getPitOwner } from './types';
import { createInitialState, GameEngine } from './gameLogic';

const PIT_RADIUS = 45;
const BANK_WIDTH = 100;
const BANK_HEIGHT = 120;
const SEED_RADIUS = 5;
const BOARD_PADDING = 50;

// The board is drawn at this size, then scaled to fit its container
const BOARD_WIDTH = 900;
const BOARD_HEIGHT = 500;

// How long each animation step stays on screen, in milliseconds.
// 'drop' is the speed of one seed.
const STEP_MS: Record<Exclude<HighlightKind, 'target' | 'roundEnd'>, number> = {
  pickup: 400,
  drop: 350,
  collect: 600,
  peek: 450,
  capture: 700,
  invest: 900,
  settle: 1500,
};
const FLY_SECONDS = 0.55;

/** Seeds moving from a pit towards the side of the player who gets them. */
function FlyingSeeds({ x, y, seeds, to }: { x: number; y: number; seeds: number; to: Player }) {
  const ref = useRef<Konva.Group>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.to({
      y: node.y() + (to === Player.P1 ? 90 : -90),
      opacity: 0,
      duration: FLY_SECONDS,
    });
  }, [to]);

  return (
    <Group ref={ref} x={x} y={y} listening={false}>
      {Array.from({ length: Math.min(seeds, 6) }, (_, i) => (
        <Circle key={i} x={(i % 3) * 14 - 14} y={Math.floor(i / 3) * 14} radius={SEED_RADIUS + 1} fill="#D4AF37" stroke="#8B4513" strokeWidth={1} />
      ))}
      <Text text={`+${seeds}`} x={-30} y={-28} width={60} align="center" fontSize={18} fontStyle="bold" fill="#F27D26" />
    </Group>
  );
}

/** Scales up and back once, like a hand slapping the bank. */
function Slap({ x, y, active, children }: { x: number; y: number; active: boolean; children: React.ReactNode }) {
  const ref = useRef<Konva.Group>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || !active) return;
    node.to({
      scaleX: 1.18,
      scaleY: 1.18,
      duration: 0.12,
      onFinish: () => node.to({ scaleX: 1, scaleY: 1, duration: 0.25 }),
    });
  }, [active]);

  return <Group ref={ref} x={x} y={y} offsetX={x} offsetY={y}>{children}</Group>;
}

/** The full count at the end of a round, so players can check it against the board. */
function RoundSummaryPanel({ summary }: { summary: RoundSummary }) {
  const row = (label: string, values: [React.ReactNode, React.ReactNode], strong = false) => (
    <tr className={strong ? 'font-bold border-t border-white/20' : ''}>
      <td className="py-1.5 pr-4">{label}</td>
      <td className="py-1.5 px-4 text-right font-mono">{values[0]}</td>
      <td className="py-1.5 pl-4 text-right font-mono">{values[1]}</td>
    </tr>
  );
  const plus = ([p1, p2]: [number, number]): [string, string] => [`+${p1}`, `+${p2}`];
  const investorText = (investors: Player[]) =>
    investors.length === 0 ? 'nobody invested' : investors.length === 2 ? 'both invested' : `Player ${investors[0] + 1} invested`;
  const pits = (count: number) => `${count} ${count === 1 ? 'pit' : 'pits'} × ${INITIAL_SEEDS}`;

  return (
    <div className="bg-[#1A1A1A] text-white p-6 rounded-2xl text-sm space-y-5">
      <table className="w-full">
        <thead>
          <tr className="text-[10px] uppercase tracking-widest opacity-50">
            <th className="text-left pb-2">Round {summary.round} count</th>
            <th className="text-right pb-2 px-4">Player 1</th>
            <th className="text-right pb-2 pl-4">Player 2</th>
          </tr>
        </thead>
        <tbody>
          {row('In wallet', summary.wallets)}
          {row('Left in own pits', plus(summary.leftovers))}
          {summary.banks.map(bank => <React.Fragment key={bank.name}>{row(`From ${bank.name}`, plus(bank.paid))}</React.Fragment>)}
          {row('Total', summary.totals, true)}
          {row(summary.isGameOver ? 'Pits they can fill' : `Round ${summary.round + 1} pits`, [pits(summary.nextPits[0]), pits(summary.nextPits[1])])}
          {row('Left in wallet', summary.nextWallets)}
        </tbody>
      </table>
      <div className="space-y-1 text-white/70">
        {summary.banks.map(bank => (
          <p key={bank.name}>
            <strong className="text-white">{bank.name}</strong> had {bank.seeds}, {investorText(bank.investors)}.{' '}
            {bank.stays === 0 ? 'Nothing stays in it.' : `${bank.stays} ${bank.stays === 1 ? 'stays' : 'stay'} in it.`}
          </p>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const [gameState, setGameState] = useState<GameState>(createInitialState());
  const [queue, setQueue] = useState<GameState[]>([]); // Animation steps still to show
  const [boardScale, setBoardScale] = useState(1);
  const dimensions = { width: BOARD_WIDTH, height: BOARD_HEIGHT };
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current) {
        setBoardScale(containerRef.current.clientWidth / BOARD_WIDTH);
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const showNextStep = useCallback(() => {
    if (queue.length === 0) return;
    setGameState(queue[0]);
    setQueue(queue.slice(1));
  }, [queue]);

  // Play the queued steps one after another, pausing when the player has to act
  useEffect(() => {
    if (queue.length === 0 || gameState.waitingFor) return;
    const kind = gameState.highlight?.kind;
    const delay = kind && kind !== 'target' && kind !== 'roundEnd' ? STEP_MS[kind] : 0;
    const timer = setTimeout(showNextStep, delay);
    return () => clearTimeout(timer);
  }, [queue, gameState, showNextStep]);

  useEffect(() => {
    if (!gameState.isGameOver || gameState.winner === null) return;
    confetti({
      particleCount: 150,
      spread: 70,
      origin: { y: 0.6 }
    });
  }, [gameState.isGameOver, gameState.winner]);

  const handlePitClick = useCallback((index: number) => {
    if (gameState.waitingFor === 'continue' && gameState.highlight?.indices.includes(index)) {
      showNextStep();
      return;
    }
    if (gameState.isGameOver || gameState.isSowing) return;
    if (isPublicBank(index)) return;
    if (getPitOwner(index) !== gameState.currentPlayer) return;
    if (gameState.pits[index] === 0 || !gameState.activePits[index]) return;

    const [first, ...rest] = GameEngine.playTurn(gameState, index);
    setGameState(first);
    setQueue(rest);
  }, [gameState, showNextStep]);

  const resetGame = () => {
    setQueue([]);
    setGameState(createInitialState());
  };

  const renderSeeds = (count: number, x: number, y: number, radius: number) => {
    const seeds = [];
    const goldenRatio = (1 + Math.sqrt(5)) / 2;
    for (let i = 0; i < count; i++) {
      const r = (radius - 10) * Math.sqrt(i / count);
      const theta = 2 * Math.PI * goldenRatio * i;
      seeds.push(
        <Circle
          key={i}
          x={x + r * Math.cos(theta)}
          y={y + r * Math.sin(theta)}
          radius={SEED_RADIUS}
          fill="#D4AF37"
          stroke="#8B4513"
          strokeWidth={1}
          shadowBlur={2}
        />
      );
    }
    return seeds;
  };

  const getPitCoords = (index: number) => {
    const isTop = index >= 7;
    const col = isTop ? 13 - index : index;
    const edge = BOARD_PADDING + PIT_RADIUS + 20;
    const x = edge + col * (dimensions.width - 2 * edge) / 6;
    const y = isTop ? dimensions.height / 2 - 100 : dimensions.height / 2 + 100;
    return { x, y };
  };

  return (
    <div className="min-h-screen bg-[#F5F2ED] text-[#1A1A1A] font-sans selection:bg-[#D4AF37]/30">
      {/* Header */}
      <header className="p-6 flex justify-between items-center border-b border-[#1A1A1A]/10 bg-white/50 backdrop-blur-md sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#1A1A1A] rounded-full flex items-center justify-center text-white font-bold text-xl">A</div>
          <div>
            <h1 className="text-xl font-bold tracking-tight uppercase">AYSSSYR</h1>
            <p className="text-[10px] text-[#1A1A1A]/50 font-mono tracking-widest uppercase">Public Bank Variant</p>
          </div>
        </div>
        
        <div className="flex items-center gap-6">
          <div className="flex gap-8">
            <div className="text-center">
              <p className="text-[10px] uppercase tracking-widest text-[#1A1A1A]/40 font-semibold mb-1">Player 1</p>
              <div className="flex items-center gap-2">
                <Wallet size={14} className="text-[#D4AF37]" />
                <span className="text-xl font-mono font-bold">{gameState.privateBanks[0]}</span>
              </div>
            </div>
            <div className="text-center">
              <p className="text-[10px] uppercase tracking-widest text-[#1A1A1A]/40 font-semibold mb-1">Player 2</p>
              <div className="flex items-center gap-2">
                <Wallet size={14} className="text-[#D4AF37]" />
                <span className="text-xl font-mono font-bold">{gameState.privateBanks[1]}</span>
              </div>
            </div>
          </div>
          <button 
            onClick={resetGame}
            className="p-2 hover:bg-[#1A1A1A]/5 rounded-full transition-colors"
            title="Reset Game"
          >
            <RotateCcw size={20} />
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-8 grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Game Board Area */}
        <div className="lg:col-span-3 space-y-6">
          <div 
            ref={containerRef}
            className="relative bg-white rounded-[32px] shadow-2xl shadow-black/5 border border-[#1A1A1A]/5 overflow-hidden aspect-[9/5]"
          >
            <Stage width={BOARD_WIDTH * boardScale} height={BOARD_HEIGHT * boardScale} scaleX={boardScale} scaleY={boardScale}>
              <Layer>
                {/* Board Background Decoration */}
                <Rect 
                  x={BOARD_PADDING} 
                  y={dimensions.height/2 - 180} 
                  width={dimensions.width - 2*BOARD_PADDING} 
                  height={376} 
                  fill="#FDFBF7" 
                  cornerRadius={40}
                  stroke="#1A1A1A"
                  strokeWidth={0.5}
                  dash={[10, 10]}
                />

                {/* Clockwise Direction Indicator */}
                <Text
                  x={dimensions.width / 2 - 100}
                  y={dimensions.height / 2 + 2}
                  text="↻ CLOCKWISE SOWING"
                  fontSize={12}
                  fontFamily="monospace"
                  fill="#1A1A1A"
                  opacity={0.2}
                  letterSpacing={2}
                />

                {gameState.pits.map((seeds, i) => {
                  const { x, y } = getPitCoords(i);
                  const isBank = isPublicBank(i);
                  const owner = getPitOwner(i);
                  const isActive = gameState.activePits[i];
                  const kind = gameState.highlight?.kind;
                  const isHighlighted = !!gameState.highlight?.indices.includes(i);
                  const isPeek = isHighlighted && kind === 'peek';
                  const isActionTarget = isHighlighted && !isPeek;
                  const isCurrentPlayerPit = owner === gameState.currentPlayer && !isBank && !gameState.isGameOver && !gameState.isSowing;
                  const hasInvested = gameState.investments[i]?.has(Player.P1) || gameState.investments[i]?.has(Player.P2);

                  return (
                    <Group key={i} onClick={() => handlePitClick(i)} cursor={isCurrentPlayerPit && seeds > 0 ? 'pointer' : 'default'}>
                      {isBank ? (
                        <Slap x={x} y={y} active={isHighlighted && kind === 'invest'}>
                        <Rect
                          x={x - BANK_WIDTH / 2}
                          y={y - BANK_HEIGHT / 2}
                          width={BANK_WIDTH}
                          height={BANK_HEIGHT}
                          fill={isActionTarget ? "#F27D26" : hasInvested ? "#F27D26" : "#E6E6E6"}
                          stroke={isActionTarget || isPeek ? "#F27D26" : "#1A1A1A"}
                          strokeWidth={isActionTarget || isPeek ? 4 : 2}
                          cornerRadius={12}
                          opacity={0.8}
                          shadowBlur={isHighlighted && kind === 'invest' ? 40 : isActionTarget ? 15 : 0}
                          shadowColor="#F27D26"
                        />
                        </Slap>
                      ) : (
                        <Circle
                          x={x}
                          y={y}
                          radius={PIT_RADIUS}
                          fill={isActionTarget ? "#F27D26" : !isActive ? "#D1D1D1" : isCurrentPlayerPit && seeds > 0 ? "#FFF" : "#F5F5F5"}
                          stroke={isActionTarget || isPeek ? "#F27D26" : "#1A1A1A"}
                          strokeWidth={isCurrentPlayerPit && seeds > 0 || isActionTarget || isPeek ? 3 : 1}
                          shadowBlur={isCurrentPlayerPit && seeds > 0 || isActionTarget ? 10 : 0}
                          shadowColor={isActionTarget ? "#F27D26" : "#D4AF37"}
                        />
                      )}
                      
                      {/* Seed Count Text */}
                      <Text
                        x={x - 20}
                        y={y + (isBank ? BANK_HEIGHT/2 + 10 : PIT_RADIUS + 10)}
                        text={isBank ? `BANK ${i === 3 ? '1' : '2'}` : `PIT ${i < 7 ? i : 13-i}`}
                        fontSize={10}
                        fontFamily="monospace"
                        fill="#1A1A1A"
                        opacity={0.4}
                        align="center"
                        width={40}
                      />
                      
                      {/* Seeds */}
                      {isActive && renderSeeds(seeds, x, y, isBank ? 30 : PIT_RADIUS)}
                      
                      {/* Investment Markers */}
                      {isBank && (
                        <Group x={x - BANK_WIDTH/2 + 5} y={y - BANK_HEIGHT/2 + 5}>
                          {gameState.investments[i].has(Player.P1) && (
                            <Circle radius={6} fill="#1A1A1A" x={10} y={10} />
                          )}
                          {gameState.investments[i].has(Player.P2) && (
                            <Circle radius={6} fill="#FFF" stroke="#1A1A1A" strokeWidth={1} x={BANK_WIDTH - 20} y={10} />
                          )}
                        </Group>
                      )}

                      {/* Rule of 3 badge, shown just before the seeds are collected */}
                      {!isBank && seeds === 3 && (
                        <Group x={x} y={y} listening={false}>
                          <Circle radius={15} fill="#FFF" stroke="#F27D26" strokeWidth={2} shadowBlur={5} />
                          <Text text="3" x={-15} y={-6} width={30} align="center" fontSize={14} fill="#F27D26" fontStyle="bold" />
                        </Group>
                      )}
                    </Group>
                  );
                })}

                {/* Seeds on their way to a wallet */}
                {gameState.highlight?.moved?.map(({ index, seeds, to }) => {
                  const { x, y } = getPitCoords(index);
                  return <FlyingSeeds key={`${queue.length}-${index}-${to}`} x={x} y={y} seeds={seeds} to={to} />;
                })}
              </Layer>
            </Stage>

            {/* Turn Indicator Overlay */}
            <div className="absolute top-6 left-1/2 -translate-x-1/2 px-6 py-2 bg-[#1A1A1A] text-white rounded-full font-mono text-xs tracking-[0.2em] uppercase flex items-center gap-3 shadow-xl">
              <div className={`w-2 h-2 rounded-full animate-pulse ${gameState.currentPlayer === Player.P1 ? 'bg-emerald-400' : 'bg-white'}`} />
              {gameState.isGameOver ? 'Game Over' : `Player ${gameState.currentPlayer + 1}'s Turn`}
            </div>
          </div>

          {/* Game Status Message */}
          <div className="bg-[#1A1A1A] text-white p-4 rounded-2xl flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Info size={18} className="text-[#D4AF37]" />
                <span className="font-medium">{gameState.message}</span>
              </div>
              
              <div className="flex items-center gap-4">
                {(gameState.waitingFor === 'capture' || gameState.waitingFor === 'investment') && (
                  <button 
                    onClick={showNextStep}
                    className="px-4 py-1.5 bg-[#F27D26] text-white rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-opacity-90 transition-all shadow-lg shadow-[#F27D26]/20"
                  >
                    Confirm {gameState.waitingFor}
                  </button>
                )}
                {gameState.waitingFor === 'nextRound' && (
                  <button 
                    onClick={showNextStep}
                    className="px-4 py-1.5 bg-[#F27D26] text-white rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-opacity-90 transition-all shadow-lg shadow-[#F27D26]/20"
                  >
                    {gameState.roundSummary?.isGameOver ? 'See result' : `Start round ${gameState.round + 1}`}
                  </button>
                )}
                <div className="text-[10px] uppercase tracking-widest opacity-50 font-bold">
                  Round {gameState.round}
                </div>
              </div>
          </div>

          {gameState.roundSummary && <RoundSummaryPanel summary={gameState.roundSummary} />}
        </div>

        {/* Sidebar Info */}
        <div className="space-y-6">
          {/* Rules Card */}
          <div className="bg-white p-6 rounded-[32px] border border-[#1A1A1A]/5 shadow-sm space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-widest flex items-center gap-2">
              <TrendingUp size={14} className="text-[#D4AF37]" />
              Strategic Guide
            </h3>
            <ul className="space-y-3 text-sm text-[#1A1A1A]/70 leading-relaxed">
              <li className="flex gap-2">
                <span className="font-bold text-[#1A1A1A]">01.</span>
                <span>Sowing is <strong>clockwise</strong>. Plan your path carefully.</span>
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[#1A1A1A]">02.</span>
                <span>The <strong>Discount Rule</strong> triggers at exactly 3 seeds. They go to the owner of that side.</span>
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[#1A1A1A]">03.</span>
                <span>Invest in <strong>Public Banks</strong> for long-term gains.</span>
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[#1A1A1A]">04.</span>
                <span>Capture by landing before an empty pit.</span>
              </li>
            </ul>
          </div>

          {/* Winner Card */}
          {gameState.isGameOver && (
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-[#D4AF37] p-8 rounded-[32px] text-white text-center space-y-4 shadow-2xl shadow-[#D4AF37]/20"
            >
              <Trophy size={48} className="mx-auto" />
              <div>
                <h2 className="text-2xl font-bold uppercase tracking-tighter">{gameState.winner === null ? 'Draw!' : 'Victory!'}</h2>
                <p className="text-sm opacity-90">{gameState.winner === null ? 'Neither player can fill a pit.' : `Player ${gameState.winner + 1} has conquered the board.`}</p>
              </div>
              <button 
                onClick={resetGame}
                className="w-full py-3 bg-white text-[#1A1A1A] rounded-2xl font-bold uppercase text-xs tracking-widest hover:bg-opacity-90 transition-all"
              >
                Play Again
              </button>
            </motion.div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="p-8 text-center border-t border-[#1A1A1A]/5 mt-12">
        <p className="text-[10px] uppercase tracking-[0.3em] text-[#1A1A1A]/30 font-bold">
          A Traditional South Indian Strategy Game • Reimagined
        </p>
      </footer>
    </div>
  );
}
