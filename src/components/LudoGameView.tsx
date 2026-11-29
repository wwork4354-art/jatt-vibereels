import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Crown,
  Dices,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';

type LudoColor = 'red' | 'green' | 'yellow' | 'blue';
type GameScreenState = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';
type GameModeId = 'ai_1v1' | 'ai_4p' | 'pass_2p' | 'pass_3p' | 'pass_4p';

interface LudoToken {
  id: string;
  color: LudoColor;
  slotIndex: number; // 0..3
  progress: number; // -1 = Home Yard, 0..50 = Main Track, 51..55 = Home Stretch, 56 = Finished
}

interface LudoPlayerConfig {
  color: LudoColor;
  name: string;
  isBot: boolean;
  finishedCount: number;
  captures: number;
}

interface LudoGameViewProps {
  onBackToFeed?: () => void;
  onShowToast?: (msg: string) => void;
}

const COLOR_ORDER: LudoColor[] = ['red', 'green', 'yellow', 'blue'];

const COLOR_META: Record<
  LudoColor,
  {
    label: string;
    bgHex: string;
    darkHex: string;
    lightHex: string;
    ringClass: string;
    startTrackIdx: number;
  }
> = {
  red: {
    label: 'Red',
    bgHex: '#EF4444',
    darkHex: '#991B1B',
    lightHex: '#FCA5A5',
    ringClass: 'ring-red-400',
    startTrackIdx: 0,
  },
  green: {
    label: 'Green',
    bgHex: '#10B981',
    darkHex: '#065F46',
    lightHex: '#6EE7B7',
    ringClass: 'ring-emerald-400',
    startTrackIdx: 13,
  },
  yellow: {
    label: 'Yellow',
    bgHex: '#FACC15',
    darkHex: '#A16207',
    lightHex: '#FEF08A',
    ringClass: 'ring-yellow-300',
    startTrackIdx: 26,
  },
  blue: {
    label: 'Blue',
    bgHex: '#3B82F6',
    darkHex: '#1E40AF',
    lightHex: '#93C5FD',
    ringClass: 'ring-blue-400',
    startTrackIdx: 39,
  },
};

// Clockwise 52-square outer track on 15x15 grid (row 0..14, col 0..14)
const MAIN_TRACK_COORDS: [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], // 0..4 (Red start = 0)
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], // 5..10
  [0, 7], // 11
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], // 12..17 (Green start = 13)
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], // 18..23
  [7, 14], // 24
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], // 25..30 (Yellow start = 26)
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], // 31..36
  [14, 7], // 37
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], // 38..43 (Blue start = 39)
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], // 44..49
  [7, 0], // 50
  [6, 0], // 51
];

const SAFE_TRACK_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
const STAR_ONLY_INDICES = new Set<number>([8, 21, 34, 47]);

// Colored Home Stretch lanes (progress 51..55 -> coordinates, 56 = Center Finish)
const HOME_STRETCH_COORDS: Record<LudoColor, [number, number][]> = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};

const HOME_FINISH_CENTER_POS: Record<LudoColor, { leftPct: number; topPct: number }> = {
  red: { leftPct: 43.8, topPct: 50 },
  green: { leftPct: 50, topPct: 43.8 },
  yellow: { leftPct: 56.2, topPct: 50 },
  blue: { leftPct: 50, topPct: 56.2 },
};

// 4 Yard token positions in 15x15 percentage coordinates
const YARD_SLOT_PERCENT: Record<LudoColor, [number, number][]> = {
  red: [
    [13.3, 13.3],
    [26.6, 13.3],
    [13.3, 26.6],
    [26.6, 26.6],
  ],
  green: [
    [73.3, 13.3],
    [86.6, 13.3],
    [73.3, 26.6],
    [86.6, 26.6],
  ],
  yellow: [
    [73.3, 73.3],
    [86.6, 73.3],
    [73.3, 86.6],
    [86.6, 86.6],
  ],
  blue: [
    [13.3, 73.3],
    [26.6, 73.3],
    [13.3, 86.6],
    [26.6, 86.6],
  ],
};

function getAbsoluteTrackIndex(color: LudoColor, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (COLOR_META[color].startTrackIdx + progress) % 52;
}

function getTokenBoardPercent(token: LudoToken): { leftPct: number; topPct: number } {
  if (token.progress < 0) {
    const [lx, ty] = YARD_SLOT_PERCENT[token.color][token.slotIndex];
    return { leftPct: lx, topPct: ty };
  }
  if (token.progress >= 56) {
    return HOME_FINISH_CENTER_POS[token.color];
  }
  if (token.progress >= 51) {
    const [row, col] = HOME_STRETCH_COORDS[token.color][token.progress - 51];
    return {
      leftPct: ((col + 0.5) / 15) * 100,
      topPct: ((row + 0.5) / 15) * 100,
    };
  }
  const trackIdx = getAbsoluteTrackIndex(token.color, token.progress) ?? 0;
  const [row, col] = MAIN_TRACK_COORDS[trackIdx];
  return {
    leftPct: ((col + 0.5) / 15) * 100,
    topPct: ((row + 0.5) / 15) * 100,
  };
}

function isLegalMove(token: LudoToken, roll: number): boolean {
  if (token.progress >= 56) return false;
  if (token.progress === -1) return roll === 6;
  return token.progress + roll <= 56;
}

function createInitialTokens(activeColors: LudoColor[]): LudoToken[] {
  const tokens: LudoToken[] = [];
  for (const color of activeColors) {
    for (let i = 0; i < 4; i++) {
      tokens.push({
        id: `${color}-${i}`,
        color,
        slotIndex: i,
        progress: -1,
      });
    }
  }
  return tokens;
}

// Lightweight Web Audio FX generator for Ludo
class LudoSoundFX {
  private ctx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const ACtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (ACtx) this.ctx = new ACtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainVal = 0.08,
    delaySec = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // ignore audio context errors
    }
  }

  roll(muted: boolean) {
    if (muted) return;
    [240, 310, 270, 360].forEach((f, idx) => {
      this.playTone(f, 0.055, 'triangle', 0.05, idx * 0.06);
    });
  }

  rolledSix(muted: boolean) {
    if (muted) return;
    this.playTone(523.25, 0.11, 'sine', 0.09, 0);
    this.playTone(659.25, 0.13, 'sine', 0.09, 0.09);
    this.playTone(783.99, 0.18, 'triangle', 0.1, 0.18);
  }

  move(muted: boolean) {
    if (muted) return;
    this.playTone(440, 0.075, 'sine', 0.07, 0);
    this.playTone(587.33, 0.08, 'sine', 0.06, 0.05);
  }

  capture(muted: boolean) {
    if (muted) return;
    this.playTone(740, 0.09, 'sawtooth', 0.06, 0);
    this.playTone(554, 0.1, 'sawtooth', 0.06, 0.08);
    this.playTone(880, 0.2, 'triangle', 0.09, 0.16);
  }

  homeGoal(muted: boolean) {
    if (muted) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone(f, 0.16, 'triangle', 0.08, idx * 0.07);
    });
  }

  win(muted: boolean) {
    if (muted) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
      this.playTone(f, 0.25, 'triangle', 0.1, idx * 0.1);
    });
  }
}

const ludoFx = new LudoSoundFX();

const DICE_PIP_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function chooseSmartBotToken(
  botColor: LudoColor,
  tokens: LudoToken[],
  roll: number
): LudoToken | null {
  const candidates = tokens.filter((t) => t.color === botColor && isLegalMove(t, roll));
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  const opponents = tokens.filter(
    (t) => t.color !== botColor && t.progress >= 0 && t.progress <= 50
  );

  let best = candidates[0];
  let bestScore = -Infinity;

  for (const tok of candidates) {
    let score = 0;
    const nextProgress = tok.progress === -1 ? 0 : tok.progress + roll;

    if (nextProgress === 56) {
      score += 140; // Reach Home finish
    }

    if (tok.progress === -1 && roll === 6) {
      score += 55; // Bring token onto board
    }

    if (nextProgress >= 51 && nextProgress < 56 && tok.progress <= 50) {
      score += 42; // Enter safe Home stretch
    }

    if (nextProgress >= 0 && nextProgress <= 50) {
      const targetAbsIdx = getAbsoluteTrackIndex(botColor, nextProgress)!;
      const targetIsSafe = SAFE_TRACK_INDICES.has(targetAbsIdx);

      // Check capture opportunity
      if (!targetIsSafe) {
        const oppAtTarget = opponents.filter(
          (o) => getAbsoluteTrackIndex(o.color, o.progress) === targetAbsIdx
        );
        if (oppAtTarget.length > 0) {
          score += 115 + oppAtTarget.length * 20;
        }
      }

      if (targetIsSafe) {
        score += 36;
      }

      // Check if currently in danger on non-safe tile
      if (tok.progress >= 0 && tok.progress <= 50) {
        const curAbs = getAbsoluteTrackIndex(botColor, tok.progress)!;
        const curSafe = SAFE_TRACK_INDICES.has(curAbs);
        const oppBehindCur = opponents.some((o) => {
          const oAbs = getAbsoluteTrackIndex(o.color, o.progress)!;
          const dist = (curAbs - oAbs + 52) % 52;
          return dist >= 1 && dist <= 6;
        });
        if (!curSafe && oppBehindCur) {
          score += 48; // Escape threat
        }
        if (curSafe && !targetIsSafe) {
          score -= 14; // Prefer keeping token on safe square unless winning/capturing
        }
      }

      // Check if landing spot is threatened by opponent behind
      if (!targetIsSafe) {
        const oppBehindNext = opponents.some((o) => {
          const oAbs = getAbsoluteTrackIndex(o.color, o.progress)!;
          const dist = (targetAbsIdx - oAbs + 52) % 52;
          return dist >= 1 && dist <= 6;
        });
        if (oppBehindNext) {
          score -= 18;
        }
      }
    }

    // Advance leading tokens slightly faster
    score += nextProgress * 0.4;

    if (score > bestScore) {
      bestScore = score;
      best = tok;
    }
  }

  return best;
}

export const LudoGameView: React.FC<LudoGameViewProps> = ({ onBackToFeed, onShowToast }) => {
  const [screen, setScreen] = useState<GameScreenState>('TITLE_MENU');
  const [selectedMode, setSelectedMode] = useState<GameModeId>('ai_1v1');
  const [humanColor, setHumanColor] = useState<LudoColor>('red');
  const [isMuted, setIsMuted] = useState(false);

  const [players, setPlayers] = useState<LudoPlayerConfig[]>([]);
  const [tokens, setTokens] = useState<LudoToken[]>([]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [diceValue, setDiceValue] = useState<number>(6);
  const [isRolling, setIsRolling] = useState(false);
  const [awaitingMove, setAwaitingMove] = useState(false);
  const [consecutiveSixes, setConsecutiveSixes] = useState(0);
  const [statusMessage, setStatusMessage] = useState('Roll the dice to begin!');
  const [winner, setWinner] = useState<LudoPlayerConfig | null>(null);
  const [totalTurnsPlayed, setTotalTurnsPlayed] = useState(0);

  const timersRef = useRef<number[]>([]);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  const startNewGame = useCallback(
    (modeOverride?: GameModeId, colorOverride?: LudoColor) => {
      clearAllTimers();
      const mode = modeOverride ?? selectedMode;
      const preferredColor = colorOverride ?? humanColor;

      let roster: LudoPlayerConfig[] = [];
      if (mode === 'ai_1v1') {
        const oppColor: LudoColor =
          preferredColor === 'red'
            ? 'yellow'
            : preferredColor === 'yellow'
            ? 'red'
            : preferredColor === 'green'
            ? 'blue'
            : 'green';
        roster = [
          { color: preferredColor, name: 'You', isBot: false, finishedCount: 0, captures: 0 },
          {
            color: oppColor,
            name: 'Smart Bot',
            isBot: true,
            finishedCount: 0,
            captures: 0,
          },
        ];
      } else if (mode === 'ai_4p') {
        const idx = COLOR_ORDER.indexOf(preferredColor);
        const ordered = [
          ...COLOR_ORDER.slice(idx),
          ...COLOR_ORDER.slice(0, idx),
        ];
        roster = ordered.map((c, i) => ({
          color: c,
          name: i === 0 ? 'You' : `Bot ${COLOR_META[c].label}`,
          isBot: i !== 0,
          finishedCount: 0,
          captures: 0,
        }));
      } else if (mode === 'pass_2p') {
        roster = [
          { color: 'red', name: 'Player 1 (Red)', isBot: false, finishedCount: 0, captures: 0 },
          { color: 'yellow', name: 'Player 2 (Yellow)', isBot: false, finishedCount: 0, captures: 0 },
        ];
      } else if (mode === 'pass_3p') {
        roster = [
          { color: 'red', name: 'Player 1', isBot: false, finishedCount: 0, captures: 0 },
          { color: 'green', name: 'Player 2', isBot: false, finishedCount: 0, captures: 0 },
          { color: 'yellow', name: 'Player 3', isBot: false, finishedCount: 0, captures: 0 },
        ];
      } else {
        roster = COLOR_ORDER.map((c, i) => ({
          color: c,
          name: `Player ${i + 1}`,
          isBot: false,
          finishedCount: 0,
          captures: 0,
        }));
      }

      setPlayers(roster);
      setTokens(createInitialTokens(roster.map((p) => p.color)));
      setTurnIndex(0);
      setDiceValue(6);
      setIsRolling(false);
      setAwaitingMove(false);
      setConsecutiveSixes(0);
      setWinner(null);
      setTotalTurnsPlayed(0);
      setStatusMessage(`${roster[0].name}'s turn — Roll the dice!`);
      setScreen('PLAYING');
    },
    [clearAllTimers, humanColor, selectedMode]
  );

  const activePlayer = players[turnIndex] || null;

  const legalTokenIds = useMemo(() => {
    if (!awaitingMove || !activePlayer) return new Set<string>();
    return new Set(
      tokens
        .filter((t) => t.color === activePlayer.color && isLegalMove(t, diceValue))
        .map((t) => t.id)
    );
  }, [activePlayer, awaitingMove, diceValue, tokens]);

  const executeTokenMove = useCallback(
    (
      tokenId: string,
      currentTokens: LudoToken[],
      currentPlayers: LudoPlayerConfig[],
      currentTurnIdx: number,
      roll: number
    ) => {
      const mover = currentPlayers[currentTurnIdx];
      const movingToken = currentTokens.find((t) => t.id === tokenId);
      if (!mover || !movingToken || !isLegalMove(movingToken, roll)) return;

      const nextProgress = movingToken.progress === -1 ? 0 : movingToken.progress + roll;
      let capturedCount = 0;
      let reachedHome = false;

      const targetAbsIdx =
        nextProgress >= 0 && nextProgress <= 50
          ? getAbsoluteTrackIndex(mover.color, nextProgress)
          : null;
      const targetIsSafe = targetAbsIdx !== null && SAFE_TRACK_INDICES.has(targetAbsIdx);

      const updatedTokens = currentTokens.map((t) => {
        if (t.id === tokenId) {
          return { ...t, progress: nextProgress };
        }
        // Check capture on non-safe track square
        if (
          targetAbsIdx !== null &&
          !targetIsSafe &&
          t.color !== mover.color &&
          t.progress >= 0 &&
          t.progress <= 50
        ) {
          const oppAbsIdx = getAbsoluteTrackIndex(t.color, t.progress);
          if (oppAbsIdx === targetAbsIdx) {
            capturedCount += 1;
            return { ...t, progress: -1 };
          }
        }
        return t;
      });

      if (nextProgress === 56) {
        reachedHome = true;
      }

      const myFinishedCount = updatedTokens.filter(
        (t) => t.color === mover.color && t.progress >= 56
      ).length;

      const updatedPlayers = currentPlayers.map((p, idx) =>
        idx === currentTurnIdx
          ? {
              ...p,
              finishedCount: myFinishedCount,
              captures: p.captures + capturedCount,
            }
          : p
      );

      setTokens(updatedTokens);
      setPlayers(updatedPlayers);
      setAwaitingMove(false);
      setTotalTurnsPlayed((n) => n + 1);

      if (myFinishedCount >= 4) {
        ludoFx.win(isMuted);
        setWinner(updatedPlayers[currentTurnIdx]);
        setStatusMessage(`${mover.name} wins the Ludo Championship!`);
        setScreen('GAME_OVER');
        onShowToast?.(`${mover.name} won the Ludo match!`);
        return;
      }

      if (capturedCount > 0) {
        ludoFx.capture(isMuted);
      } else if (reachedHome) {
        ludoFx.homeGoal(isMuted);
      } else {
        ludoFx.move(isMuted);
      }

      const earnedBonusTurn = roll === 6 || capturedCount > 0 || reachedHome;
      if (earnedBonusTurn) {
        const reason =
          capturedCount > 0
            ? `${mover.name} captured an opponent! Bonus roll!`
            : reachedHome
            ? `${mover.name} reached Home! Bonus roll!`
            : `${mover.name} rolled a 6! Bonus roll!`;
        setStatusMessage(reason);
      } else {
        const nextIdx = (currentTurnIdx + 1) % updatedPlayers.length;
        setTurnIndex(nextIdx);
        setConsecutiveSixes(0);
        setStatusMessage(`${updatedPlayers[nextIdx].name}'s turn — Roll the dice!`);
      }
    },
    [isMuted, onShowToast]
  );

  const handleRollDice = useCallback(() => {
    if (screen !== 'PLAYING' || isRolling || awaitingMove || !activePlayer) return;

    setIsRolling(true);
    ludoFx.roll(isMuted);

    // Quick animated dice cycle
    const spinInterval = window.setInterval(() => {
      setDiceValue(Math.floor(Math.random() * 6) + 1);
    }, 65);

    scheduleTimeout(() => {
      window.clearInterval(spinInterval);
      const rolled = Math.floor(Math.random() * 6) + 1;
      setDiceValue(rolled);
      setIsRolling(false);

      const nextSixStreak = rolled === 6 ? consecutiveSixes + 1 : 0;
      if (rolled === 6 && nextSixStreak >= 3) {
        setConsecutiveSixes(0);
        setStatusMessage(`${activePlayer.name} rolled three 6s! Turn passes.`);
        scheduleTimeout(() => {
          const nextIdx = (turnIndex + 1) % players.length;
          setTurnIndex(nextIdx);
          setStatusMessage(`${players[nextIdx].name}'s turn — Roll the dice!`);
        }, 700);
        return;
      }

      setConsecutiveSixes(nextSixStreak);
      if (rolled === 6) {
        ludoFx.rolledSix(isMuted);
      }

      const validMoves = tokens.filter(
        (t) => t.color === activePlayer.color && isLegalMove(t, rolled)
      );

      if (validMoves.length === 0) {
        setStatusMessage(`${activePlayer.name} rolled ${rolled} — No valid moves.`);
        scheduleTimeout(() => {
          const nextIdx = (turnIndex + 1) % players.length;
          setTurnIndex(nextIdx);
          setConsecutiveSixes(0);
          setStatusMessage(`${players[nextIdx].name}'s turn — Roll the dice!`);
        }, 650);
        return;
      }

      setAwaitingMove(true);

      if (activePlayer.isBot) {
        setStatusMessage(`${activePlayer.name} rolled ${rolled}... thinking`);
        scheduleTimeout(() => {
          const botPick = chooseSmartBotToken(activePlayer.color, tokens, rolled);
          if (botPick) {
            executeTokenMove(botPick.id, tokens, players, turnIndex, rolled);
          }
        }, 420);
      } else if (validMoves.length === 1) {
        // Single legal move: highlight briefly then move automatically for effortless speed
        setStatusMessage(`${activePlayer.name} rolled ${rolled} — Moving token...`);
        scheduleTimeout(() => {
          executeTokenMove(validMoves[0].id, tokens, players, turnIndex, rolled);
        }, 320);
      } else {
        setStatusMessage(`${activePlayer.name} rolled ${rolled} — Tap a highlighted token!`);
      }
    }, 360);
  }, [
    activePlayer,
    awaitingMove,
    consecutiveSixes,
    executeTokenMove,
    isMuted,
    isRolling,
    players,
    scheduleTimeout,
    screen,
    tokens,
    turnIndex,
  ]);

  // Automatically trigger Smart Bot's roll when it becomes Bot's turn
  useEffect(() => {
    if (screen !== 'PLAYING' || !activePlayer?.isBot || isRolling || awaitingMove) return;
    const id = window.setTimeout(() => {
      handleRollDice();
    }, 480);
    return () => window.clearTimeout(id);
  }, [activePlayer, awaitingMove, handleRollDice, isRolling, screen]);

  // Compute grouped visual positions so tokens on same tile fan out neatly
  const renderedTokenPositions = useMemo(() => {
    const groups = new Map<string, LudoToken[]>();
    for (const tok of tokens) {
      const base = getTokenBoardPercent(tok);
      const key = `${Math.round(base.leftPct * 10)}:${Math.round(base.topPct * 10)}`;
      const arr = groups.get(key) || [];
      arr.push(tok);
      groups.set(key, arr);
    }

    const posMap = new Map<string, { leftPct: number; topPct: number; scale: number }>();
    groups.forEach((group) => {
      const n = group.length;
      group.forEach((tok, idx) => {
        const base = getTokenBoardPercent(tok);
        if (n === 1) {
          posMap.set(tok.id, { ...base, scale: 1 });
        } else {
          const angle = (idx / n) * Math.PI * 2;
          const offset = n === 2 ? 1.15 : 1.35;
          posMap.set(tok.id, {
            leftPct: base.leftPct + Math.cos(angle) * offset,
            topPct: base.topPct + Math.sin(angle) * offset,
            scale: n >= 3 ? 0.78 : 0.86,
          });
        }
      });
    });
    return posMap;
  }, [tokens]);

  // Precompute static 15x15 track cell styling
  const boardCells = useMemo(() => {
    const trackLookup = new Map<string, number>();
    MAIN_TRACK_COORDS.forEach(([r, c], idx) => trackLookup.set(`${r},${c}`, idx));

    const homeLookup = new Map<string, LudoColor>();
    COLOR_ORDER.forEach((color) => {
      HOME_STRETCH_COORDS[color].forEach(([r, c]) => homeLookup.set(`${r},${c}`, color));
    });

    const cells: React.ReactNode[] = [];
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        // Skip the four 6x6 corner yards and center 3x3 home goal (rendered cleanly as crisp overlays)
        const inTopLeft = r < 6 && c < 6;
        const inTopRight = r < 6 && c >= 9;
        const inBottomLeft = r >= 9 && c < 6;
        const inBottomRight = r >= 9 && c >= 9;
        const inCenter = r >= 6 && r <= 8 && c >= 6 && c <= 8;
        if (inTopLeft || inTopRight || inBottomLeft || inBottomRight || inCenter) {
          continue;
        }

        const key = `${r},${c}`;
        const trackIdx = trackLookup.get(key);
        const homeColor = homeLookup.get(key);

        let bgStyle: React.CSSProperties = { backgroundColor: '#f8fafc' };
        let startColor: LudoColor | null = null;
        if (trackIdx === 0) startColor = 'red';
        if (trackIdx === 13) startColor = 'green';
        if (trackIdx === 26) startColor = 'yellow';
        if (trackIdx === 39) startColor = 'blue';

        if (startColor) {
          bgStyle = { backgroundColor: COLOR_META[startColor].bgHex };
        } else if (homeColor) {
          bgStyle = { backgroundColor: COLOR_META[homeColor].bgHex };
        }

        const isStar = trackIdx !== undefined && STAR_ONLY_INDICES.has(trackIdx);

        cells.push(
          <div
            key={key}
            style={{
              gridRowStart: r + 1,
              gridColumnStart: c + 1,
              ...bgStyle,
            }}
            className="border-[0.5px] border-neutral-400/80 flex items-center justify-center relative select-none"
          >
            {startColor && (
              <Star className="w-3/5 h-3/5 text-white/95 fill-white/30" />
            )}
            {isStar && (
              <Star className="w-3/5 h-3/5 text-amber-500 fill-amber-400/50" />
            )}
          </div>
        );
      }
    }
    return cells;
  }, []);

  const activeColorHex = activePlayer ? COLOR_META[activePlayer.color].bgHex : '#ec4899';

  return (
    <div className="w-full h-full overflow-y-auto no-scrollbar bg-neutral-950 text-white pb-24 lg:pb-6 px-3 sm:px-6 pt-3">
      <div className="max-w-3xl mx-auto space-y-3">
        {/* Top Game Header */}
        <div className="flex items-center justify-between gap-2 bg-neutral-900/90 border border-neutral-800 rounded-2xl px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            {onBackToFeed && (
              <button
                type="button"
                onClick={onBackToFeed}
                className="min-h-[34px] px-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Reels</span>
              </button>
            )}
            <div className="flex items-center gap-1.5 min-w-0">
              <Dices className="w-4 h-4 text-amber-400 shrink-0" />
              <h2 className="text-sm font-black tracking-tight truncate">
                JATT Ludo Pro
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              className="min-h-[34px] px-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
              title={isMuted ? 'Unmute game sounds' : 'Mute game sounds'}
            >
              {isMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-400" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span className="hidden sm:inline">{isMuted ? 'Muted' : 'Sound'}</span>
            </button>

            {screen !== 'TITLE_MENU' && (
              <button
                type="button"
                onClick={() => {
                  clearAllTimers();
                  setScreen('TITLE_MENU');
                }}
                className="min-h-[34px] px-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Mode</span>
              </button>
            )}
          </div>
        </div>

        {/* SCREEN 1: TITLE MENU / MODE SETUP */}
        {screen === 'TITLE_MENU' && (
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-4 sm:p-6 space-y-5 shadow-2xl">
            <div className="text-center space-y-1.5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-red-500 via-amber-400 to-emerald-500 p-0.5 shadow-lg">
                <div className="w-full h-full rounded-[14px] bg-neutral-950 flex items-center justify-center">
                  <Crown className="w-7 h-7 text-amber-400" />
                </div>
              </div>
              <h3 className="text-lg font-black text-white">Classic Ludo Championship</h3>
              <p className="text-xs text-neutral-400 max-w-md mx-auto">
                Roll a 6 to exit your yard, take shelter on Safe Star squares, capture rivals back
                home for bonus rolls, and race all 4 tokens to the center crown.
              </p>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-neutral-400 block">
                Choose Game Mode
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: 'ai_1v1',
                      title: '1P vs Smart AI Bot',
                      sub: 'Fast 1v1 diagonal duel',
                      icon: Bot,
                    },
                    {
                      id: 'ai_4p',
                      title: '1P vs 3 AI Bots',
                      sub: 'Full 4-corner championship',
                      icon: Bot,
                    },
                    {
                      id: 'pass_2p',
                      title: 'Pass & Play (2 Players)',
                      sub: 'Red vs Yellow on same phone',
                      icon: Users,
                    },
                    {
                      id: 'pass_4p',
                      title: 'Pass & Play (4 Players)',
                      sub: 'All 4 friends on same phone',
                      icon: Users,
                    },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = selectedMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMode(m.id)}
                      className={`p-3 rounded-2xl border text-left flex items-center gap-3 cursor-pointer transition-all ${
                        active
                          ? 'bg-pink-600/20 border-pink-400 text-white shadow-sm'
                          : 'bg-neutral-950/70 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          active ? 'bg-pink-500 text-white' : 'bg-neutral-800 text-neutral-400'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black truncate">{m.title}</p>
                        <p className="text-[10px] text-neutral-400 truncate">{m.sub}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Extra 3-Player Pass & Play Option */}
              <button
                type="button"
                onClick={() => setSelectedMode('pass_3p')}
                className={`w-full p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  selectedMode === 'pass_3p'
                    ? 'bg-pink-600/20 border-pink-400 text-white'
                    : 'bg-neutral-950/70 border-neutral-800 text-neutral-400 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Pass &amp; Play (3 Players)</span>
              </button>
            </div>

            {(selectedMode === 'ai_1v1' || selectedMode === 'ai_4p') && (
              <div className="space-y-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-neutral-400 block">
                  Pick Your Color
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {COLOR_ORDER.map((c) => {
                    const selected = humanColor === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setHumanColor(c)}
                        style={{ backgroundColor: COLOR_META[c].bgHex }}
                        className={`py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer border-2 ${
                          c === 'yellow' ? 'text-black' : 'text-white'
                        } ${
                          selected
                            ? 'border-white scale-[1.03] shadow-lg'
                            : 'border-transparent opacity-75 hover:opacity-100'
                        }`}
                      >
                        {COLOR_META[c].label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => startNewGame()}
              className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-pink-600 via-rose-500 to-amber-500 hover:brightness-110 text-white text-sm font-black flex items-center justify-center gap-2 shadow-xl shadow-pink-600/25 cursor-pointer transition-all"
            >
              <Dices className="w-5 h-5" />
              <span>Start Ludo Match</span>
            </button>
          </div>
        )}

        {/* SCREEN 2 & 3: ACTIVE BOARD & WINNER OVERLAY */}
        {screen !== 'TITLE_MENU' && (
          <div className="space-y-3">
            {/* Player Score / Turn Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {players.map((p, idx) => {
                const isActive = idx === turnIndex && screen === 'PLAYING';
                const meta = COLOR_META[p.color];
                return (
                  <div
                    key={p.color}
                    style={{
                      borderColor: isActive ? meta.bgHex : undefined,
                    }}
                    className={`rounded-xl px-2.5 py-1.5 border bg-neutral-900/90 flex items-center justify-between gap-2 transition-all ${
                      isActive ? 'ring-1 ring-white/40 bg-neutral-800/95' : 'border-neutral-800 opacity-80'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        style={{ backgroundColor: meta.bgHex }}
                        className="w-3 h-3 rounded-full shrink-0 border border-white/50"
                      />
                      <span className="text-[11px] font-black truncate">{p.name}</span>
                    </div>
                    <span className="text-[10px] font-bold text-neutral-300 tabular-nums shrink-0">
                      {p.finishedCount}/4
                    </span>
                  </div>
                );
              })}
            </div>

            {/* 15x15 Classic Ludo Board */}
            <div className="relative mx-auto w-full max-w-[min(92vw,460px)] aspect-square rounded-2xl overflow-hidden border-4 border-neutral-800 shadow-2xl bg-white select-none">
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(15, minmax(0, 1fr))',
                  gridTemplateRows: 'repeat(15, minmax(0, 1fr))',
                }}
                className="w-full h-full relative"
              >
                {/* Track & Home Stretch Cells */}
                {boardCells}

                {/* 4 Colored Home Yards (6x6 each) */}
                {(
                  [
                    { color: 'red' as const, r1: 1, r2: 7, c1: 1, c2: 7 },
                    { color: 'green' as const, r1: 1, r2: 7, c1: 10, c2: 16 },
                    { color: 'blue' as const, r1: 10, r2: 16, c1: 1, c2: 7 },
                    { color: 'yellow' as const, r1: 10, r2: 16, c1: 10, c2: 16 },
                  ] as const
                ).map((yard) => (
                  <div
                    key={yard.color}
                    style={{
                      gridRow: `${yard.r1} / ${yard.r2}`,
                      gridColumn: `${yard.c1} / ${yard.c2}`,
                      backgroundColor: COLOR_META[yard.color].bgHex,
                    }}
                    className="p-[14%] border border-neutral-700/40"
                  >
                    <div className="w-full h-full bg-white rounded-2xl border-2 border-black/15 grid grid-cols-2 grid-rows-2 gap-[18%] p-[16%] shadow-inner">
                      {[0, 1, 2, 3].map((slot) => (
                        <div
                          key={slot}
                          style={{ backgroundColor: COLOR_META[yard.color].lightHex }}
                          className="rounded-full border border-black/20"
                        />
                      ))}
                    </div>
                  </div>
                ))}

                {/* Center 3x3 Home Goal Crown Triangles */}
                <div
                  style={{ gridRow: '7 / 10', gridColumn: '7 / 10' }}
                  className="relative border border-neutral-700/50 overflow-hidden bg-white"
                >
                  <svg viewBox="0 0 100 100" className="w-full h-full block">
                    <polygon points="0,0 50,50 0,100" fill={COLOR_META.red.bgHex} />
                    <polygon points="0,0 100,0 50,50" fill={COLOR_META.green.bgHex} />
                    <polygon points="100,0 100,100 50,50" fill={COLOR_META.yellow.bgHex} />
                    <polygon points="0,100 50,50 100,100" fill={COLOR_META.blue.bgHex} />
                    <line x1="0" y1="0" x2="100" y2="100" stroke="#1e293b" strokeWidth="1.2" />
                    <line x1="100" y1="0" x2="0" y2="100" stroke="#1e293b" strokeWidth="1.2" />
                  </svg>
                  <Crown className="w-5 h-5 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Interactive Ludo Tokens Layer */}
              <div className="absolute inset-0 pointer-events-none">
                {tokens.map((tok) => {
                  const pos = renderedTokenPositions.get(tok.id);
                  if (!pos) return null;
                  const canMove =
                    screen === 'PLAYING' &&
                    !activePlayer?.isBot &&
                    legalTokenIds.has(tok.id);
                  const meta = COLOR_META[tok.color];

                  return (
                    <button
                      key={tok.id}
                      type="button"
                      disabled={!canMove}
                      onClick={() => {
                        if (!canMove || !activePlayer) return;
                        executeTokenMove(tok.id, tokens, players, turnIndex, diceValue);
                      }}
                      aria-label={`${meta.label} token ${tok.slotIndex + 1}`}
                      style={{
                        left: `${pos.leftPct}%`,
                        top: `${pos.topPct}%`,
                        transform: `translate(-50%, -50%) scale(${
                          canMove ? pos.scale * 1.18 : pos.scale
                        })`,
                        zIndex: canMove ? 30 : tok.progress >= 56 ? 10 : 20,
                      }}
                      className={`absolute w-[6.1%] h-[6.1%] min-w-[20px] min-h-[20px] rounded-full transition-all duration-200 flex items-center justify-center ${
                        canMove
                          ? 'pointer-events-auto cursor-pointer ring-3 ring-white shadow-[0_0_12px_rgba(0,0,0,0.85)] animate-bounce'
                          : 'pointer-events-none'
                      }`}
                    >
                      <span
                        style={{
                          backgroundColor: meta.bgHex,
                          borderColor: '#ffffff',
                          boxShadow: `inset 0 -3px 0 ${meta.darkHex}, 0 2px 5px rgba(0,0,0,0.55)`,
                        }}
                        className="w-full h-full rounded-full border-2 flex items-center justify-center"
                      >
                        <span className="w-[42%] h-[42%] rounded-full bg-white/85" />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Celebratory Winner Overlay */}
              {screen === 'GAME_OVER' && winner && (
                <div className="absolute inset-0 z-40 bg-black/82 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center space-y-4">
                  <div
                    style={{ borderColor: COLOR_META[winner.color].bgHex }}
                    className="w-16 h-16 rounded-2xl bg-neutral-900 border-2 flex items-center justify-center shadow-xl"
                  >
                    <Trophy
                      style={{ color: COLOR_META[winner.color].bgHex }}
                      className="w-9 h-9"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-400">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Match Winner</span>
                    </div>
                    <h3 className="text-xl font-black text-white">{winner.name} Wins!</h3>
                    <p className="text-xs text-neutral-300">
                      {winner.captures} capture{winner.captures === 1 ? '' : 's'} ·{' '}
                      {totalTurnsPlayed} total moves
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 w-full max-w-xs">
                    <button
                      type="button"
                      onClick={() => startNewGame()}
                      className="flex-1 min-h-[42px] rounded-xl bg-gradient-to-r from-pink-600 to-amber-500 text-white text-xs font-black cursor-pointer shadow-lg"
                    >
                      Play Again
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('TITLE_MENU')}
                      className="flex-1 min-h-[42px] rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 text-xs font-bold cursor-pointer"
                    >
                      Change Mode
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Interactive Dice Bar & Status */}
            <div className="bg-neutral-900/95 border border-neutral-800 rounded-2xl p-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <span
                    style={{ backgroundColor: activeColorHex }}
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                  />
                  <span className="text-xs font-black text-white truncate">
                    {activePlayer ? `${activePlayer.name}'s Turn` : 'Match Complete'}
                  </span>
                </div>
                <p className="text-[11px] text-neutral-300 leading-snug line-clamp-2">
                  {statusMessage}
                </p>
              </div>

              {/* 3D Tactile Rolling Dice Button */}
              <button
                type="button"
                disabled={
                  screen !== 'PLAYING' ||
                  isRolling ||
                  awaitingMove ||
                  Boolean(activePlayer?.isBot)
                }
                onClick={handleRollDice}
                style={{
                  borderColor: activeColorHex,
                  boxShadow:
                    !isRolling && !awaitingMove && !activePlayer?.isBot
                      ? `0 0 18px ${activeColorHex}55`
                      : undefined,
                }}
                className={`relative w-14 h-14 rounded-2xl bg-white border-3 p-2 grid grid-cols-3 grid-rows-3 place-items-center shrink-0 transition-transform ${
                  isRolling
                    ? 'animate-spin scale-110'
                    : !awaitingMove && !activePlayer?.isBot && screen === 'PLAYING'
                    ? 'hover:scale-105 active:scale-95 cursor-pointer'
                    : 'opacity-80 cursor-not-allowed'
                }`}
                aria-label={`Roll dice (currently ${diceValue})`}
                title="Tap to Roll Dice"
              >
                {Array.from({ length: 9 }).map((_, idx) => {
                  const hasPip = (DICE_PIP_POSITIONS[diceValue] || []).includes(idx);
                  return (
                    <span
                      key={idx}
                      style={{
                        backgroundColor: hasPip ? activeColorHex : 'transparent',
                      }}
                      className="w-2.5 h-2.5 rounded-full"
                    />
                  );
                })}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
