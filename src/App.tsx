/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Stage, Layer, Circle, Text, Group, Rect } from 'react-konva';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, RotateCcw, Info, TrendingUp, Wallet } from 'lucide-react';
import confetti from 'canvas-confetti';
import { Player, GameState, isPublicBank, getPitOwner } from './types';
import { createInitialState, GameEngine } from './gameLogic';

const PIT_RADIUS = 45;
const BANK_WIDTH = 100;
const BANK_HEIGHT = 120;
const SEED_RADIUS = 5;
const BOARD_PADDING = 50;

export default function App() {
  const [gameState, setGameState] = useState<GameState>(createInitialState());
  const [dimensions, setDimensions] = useState({ width: 800, height: 500 });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight,
        });
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handlePitClick = useCallback((index: number) => {
    if (gameState.isGameOver || gameState.isSowing || gameState.pendingAction) return;
    if (isPublicBank(index)) return;

    // If there's a pending lap, only allow clicking that specific pit
    if (gameState.pendingLapIndex !== null) {
      if (index !== gameState.pendingLapIndex) return;
    } else {
      // Normal turn: check owner and active status
      if (getPitOwner(index) !== gameState.currentPlayer) return;
      if (gameState.pits[index] === 0 || !gameState.activePits[index]) return;
    }

    setGameState(prev => {
      const nextState = GameEngine.sow(prev, index);
      if (nextState.isGameOver) {
        confetti({
          particleCount: 150,
          spread: 70,
          origin: { y: 0.6 }
        });
      }
      return nextState;
    });
  }, [gameState]);

  const handleClaimDiscount = (index: number) => {
    setGameState(prev => GameEngine.claimDiscount(prev, index));
  };

  const confirmPendingAction = () => {
    setGameState(prev => GameEngine.confirmAction(prev));
  };

  const resetGame = () => {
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
    const x = BOARD_PADDING + col * (dimensions.width - 2 * BOARD_PADDING) / 6.5 + 50;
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
            className="relative bg-white rounded-[32px] shadow-2xl shadow-black/5 border border-[#1A1A1A]/5 overflow-hidden aspect-[16/9] min-h-[500px]"
          >
            <Stage width={dimensions.width} height={dimensions.height}>
              <Layer>
                {/* Board Background Decoration */}
                <Rect 
                  x={BOARD_PADDING} 
                  y={dimensions.height/2 - 180} 
                  width={dimensions.width - 2*BOARD_PADDING} 
                  height={360} 
                  fill="#FDFBF7" 
                  cornerRadius={40}
                  stroke="#1A1A1A"
                  strokeWidth={0.5}
                  dash={[10, 10]}
                />

                {/* Clockwise Direction Indicator */}
                <Text
                  x={dimensions.width / 2 - 100}
                  y={dimensions.height / 2 - 20}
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
                  const isPendingLap = gameState.pendingLapIndex === i;
                  const isActionTarget = gameState.pendingAction?.indices?.includes(i);
                  const isCurrentPlayerPit = (owner === gameState.currentPlayer && !isBank && !gameState.isGameOver && gameState.pendingLapIndex === null && !gameState.pendingAction) || isPendingLap;
                  const hasInvested = gameState.investments[i]?.has(Player.P1) || gameState.investments[i]?.has(Player.P2);

                  return (
                    <Group key={i} onClick={() => handlePitClick(i)} cursor={isCurrentPlayerPit && (seeds > 0 || isPendingLap) ? 'pointer' : 'default'}>
                      {isBank ? (
                        <Rect
                          x={x - BANK_WIDTH / 2}
                          y={y - BANK_HEIGHT / 2}
                          width={BANK_WIDTH}
                          height={BANK_HEIGHT}
                          fill={isActionTarget ? "#F27D26" : hasInvested ? "#F27D26" : "#E6E6E6"}
                          stroke={isActionTarget ? "#F27D26" : "#1A1A1A"}
                          strokeWidth={isActionTarget ? 4 : 2}
                          cornerRadius={12}
                          opacity={0.8}
                          shadowBlur={isActionTarget ? 15 : 0}
                          shadowColor="#F27D26"
                        />
                      ) : (
                        <Circle
                          x={x}
                          y={y}
                          radius={PIT_RADIUS}
                          fill={isPendingLap ? "#F27D26" : isActionTarget ? "#F27D26" : !isActive ? "#D1D1D1" : isCurrentPlayerPit && seeds > 0 ? "#FFF" : "#F5F5F5"}
                          stroke={isPendingLap || isActionTarget ? "#F27D26" : "#1A1A1A"}
                          strokeWidth={isCurrentPlayerPit && (seeds > 0 || isPendingLap) || isActionTarget ? 3 : 1}
                          shadowBlur={isCurrentPlayerPit && (seeds > 0 || isPendingLap) || isActionTarget ? 10 : 0}
                          shadowColor={isPendingLap || isActionTarget ? "#F27D26" : "#D4AF37"}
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

                      {/* Discount Button */}
                      {!isBank && seeds === 3 && (
                        <Group x={x - 15} y={y - 15} onClick={(e) => { e.cancelBubble = true; handleClaimDiscount(i); }}>
                          <Circle radius={15} fill="#F27D26" shadowBlur={5} />
                          <Text text="3" x={-5} y={-5} fontSize={12} fill="white" fontStyle="bold" />
                        </Group>
                      )}
                    </Group>
                  );
                })}
              </Layer>
            </Stage>

            {/* Turn Indicator Overlay */}
            <div className="absolute top-6 left-1/2 -translate-x-1/2 px-6 py-2 bg-[#1A1A1A] text-white rounded-full font-mono text-xs tracking-[0.2em] uppercase flex items-center gap-3 shadow-xl">
              <div className={`w-2 h-2 rounded-full animate-pulse ${gameState.currentPlayer === Player.P1 ? 'bg-emerald-400' : 'bg-white'}`} />
              Player {gameState.currentPlayer + 1}'s Turn
            </div>
          </div>

          {/* Game Status Message */}
          <AnimatePresence mode="wait">
            <motion.div 
              key={gameState.message}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-[#1A1A1A] text-white p-4 rounded-2xl flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <Info size={18} className="text-[#D4AF37]" />
                <span className="font-medium">{gameState.message}</span>
              </div>
              
              <div className="flex items-center gap-4">
                {gameState.pendingAction && (
                  <button 
                    onClick={confirmPendingAction}
                    className="px-4 py-1.5 bg-[#F27D26] text-white rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-opacity-90 transition-all shadow-lg shadow-[#F27D26]/20"
                  >
                    Confirm {gameState.pendingAction.type}
                  </button>
                )}
                <div className="text-[10px] uppercase tracking-widest opacity-50 font-bold">
                  Round {gameState.round}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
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
                <span>The <strong>Discount Rule</strong> triggers at exactly 3 seeds.</span>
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
                <h2 className="text-2xl font-bold uppercase tracking-tighter">Victory!</h2>
                <p className="text-sm opacity-90">Player {gameState.winner! + 1} has conquered the board.</p>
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
