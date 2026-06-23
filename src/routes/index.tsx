import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useRef, createContext, useContext } from "react";
import { Menu, Trophy, Wallet, Minus, Plus, Rocket, Sparkles, User, Clock, Coins, Flame, History, Play, AlertCircle, X, ChevronRight, Check, Volume2, VolumeX } from "lucide-react";
import gameBg from "@/assets/game-bg.jpg";
import planeimg from "@/assets/plane-blue.png";
import planeRed from "@/assets/plane-red.png";
import { soundManager } from "@/lib/sounds";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SkyRush — Arcade Multiplier" },
      {
        name: "description",
        content:
          "Place a bet, watch the multiplier soar, and cash out before it flies away. SkyRush is a premium neon arcade multiplier experience built for mobile.",
      },
      { property: "og:title", content: "SkyRush — Arcade Multiplier" },
      {
        property: "og:description",
        content: "Premium neon arcade multiplier game built for mobile.",
      },
    ],
  }),
  component: SkyRushWrapper,
});

// --- TYPES ---
type GameState = "flying" | "crashed" | "waiting";

type MockPlayerBet = {
  id: string;
  username: string;
  betAmount: number;
  targetMult: number;
  cashedOut: boolean;
  winAmount: number;
  avatarColor: string;
};

type UserBet = {
  roundNumber: number;
  betAmount: number;
  cashoutMult: number | null;
  payout: number;
  timestamp: string;
};

type BetState = {
  amount: number;
  isPlaced: boolean;
  isCashedOut: boolean;
  winAmount: number;
  autoBet: boolean;
  autoCashout: boolean;
  cashoutMult: number;
  status: "idle" | "waiting_next" | "active" | "cashed_out" | "lost";
};

// --- MOCK CONSTANTS ---
const MOCK_NAMES = [
  "CryptoRider", "SolanaWhale", "NeonFlyer", "LuckyJet", "MarsBound",
  "MoonWalker", "LunaPilot", "AeroKing", "ApexFlyer", "TurboBet",
  "BullRun", "Degenerate", "Satoshi99", "StarGazer", "Orbital",
  "Velocity", "Zephyr", "AeroStar", "EthTrader", "RocketPro"
];

const AVATAR_COLORS = [
  "bg-[oklch(0.85_0.17_210)] text-[oklch(0.15_0.03_210)]", // Cyan
  "bg-[oklch(0.7_0.24_305)] text-white",                    // Purple
  "bg-[oklch(0.78_0.2_55)] text-[oklch(0.15_0.03_55)]",    // Orange
  "bg-[oklch(0.82_0.2_150)] text-[oklch(0.15_0.03_150)]",  // Green
  "bg-[oklch(0.75_0.24_350)] text-white",                   // Pink
];

const INITIAL_TOP_BETS = [
  { username: "SolanaWhale", round: 48210, multiplier: 84.20, payout: 8420.00, avatarColor: "bg-[oklch(0.7_0.24_305)] text-white" },
  { username: "LuckyJet", round: 48208, multiplier: 42.15, payout: 2107.50, avatarColor: "bg-[oklch(0.85_0.17_210)] text-[oklch(0.15_0.03_210)]" },
  { username: "MarsBound", round: 48211, multiplier: 28.50, payout: 1425.00, avatarColor: "bg-[oklch(0.78_0.2_55)] text-[oklch(0.15_0.03_55)]" },
  { username: "AeroKing", round: 48205, multiplier: 19.80, payout: 990.00, avatarColor: "bg-[oklch(0.82_0.2_150)] text-[oklch(0.15_0.03_150)]" },
  { username: "CryptoWhale", round: 48212, multiplier: 15.40, payout: 770.00, avatarColor: "bg-[oklch(0.75_0.24_350)] text-white" }
];

function generateMockBets(): MockPlayerBet[] {
  const count = 12 + Math.floor(Math.random() * 8);
  const bets: MockPlayerBet[] = [];
  const shuffledNames = [...MOCK_NAMES].sort(() => 0.5 - Math.random());
  
  for (let i = 0; i < count; i++) {
    const isInstaCrash = Math.random() < 0.08; // 8% chance of early crash
    let targetMult = 1.1 + Math.random() * 4.0;
    if (Math.random() < 0.12) {
      targetMult = 5.0 + Math.random() * 15.0; // higher multiplier
    }
    
    bets.push({
      id: Math.random().toString(36).substring(2, 9),
      username: shuffledNames[i % shuffledNames.length],
      betAmount: [10, 20, 50, 100, 200, 500][Math.floor(Math.random() * 6)],
      targetMult: isInstaCrash ? 1.00 : parseFloat(targetMult.toFixed(2)),
      cashedOut: false,
      winAmount: 0,
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)]
    });
  }
  return bets.sort((a, b) => b.betAmount - a.betAmount);
}

function generateCrashMultiplier(): number {
  const r = Math.random();
  if (r < 0.08) return 1.00; // 8% instant crash
  if (r < 0.20) return parseFloat((1.01 + Math.random() * 0.15).toFixed(2)); // early crash
  
  // Exponential distribution
  const val = 0.95 / (1 - Math.random() * 0.95);
  return parseFloat(Math.max(1.15, Math.min(300, val)).toFixed(2));
}

// --- CONTEXT ---
interface GameContextProps {
  state: GameState;
  multiplier: number;
  countdown: number;
  roundNumber: number;
  balance: number;
  setBalance: React.Dispatch<React.SetStateAction<number>>;
  history: number[];
  
  bet1: BetState;
  setBet1: React.Dispatch<React.SetStateAction<BetState>>;
  bet2: BetState;
  setBet2: React.Dispatch<React.SetStateAction<BetState>>;
  
  otherBets: MockPlayerBet[];
  userHistory: UserBet[];
  topBets: { username: string; round: number; multiplier: number; payout: number; avatarColor: string }[];
  
  placeBet: (boxIndex: 1 | 2, amount: number) => void;
  cancelBet: (boxIndex: 1 | 2) => void;
  cashout: (boxIndex: 1 | 2) => void;
  
  elapsedTime: number;
  flightPoints: { t: number; m: number }[];
  crashExplosion: { x: number; y: number; opacity: number; radius: number } | null;
  
  winNotification: { amount: number; multiplier: number; boxIndex: number } | null;
  setWinNotification: (notif: { amount: number; multiplier: number; boxIndex: number } | null) => void;
  activeTab: "all" | "mine" | "top";
  setActiveTab: React.Dispatch<React.SetStateAction<"all" | "mine" | "top" >>;
  isMuted: boolean;
  toggleMuted: () => void;
}

const GameContext = createContext<GameContextProps | undefined>(undefined);

export function useGame() {
  const context = useContext(GameContext);
  if (!context) throw new Error("useGame must be used within a GameProvider");
  return context;
}

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<GameState>("waiting");
  const [multiplier, setMultiplier] = useState(1.0);
  const [countdown, setCountdown] = useState(5);
  const [roundNumber, setRoundNumber] = useState(48213);
  const [history, setHistory] = useState<number[]>([5.21, 1.03, 52.81, 14.85, 2.14, 1.41, 8.07, 1.18]);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [flightPoints, setFlightPoints] = useState<{ t: number; m: number }[]>([]);
  const [otherBets, setOtherBets] = useState<MockPlayerBet[]>([]);
  const [userHistory, setUserHistory] = useState<UserBet[]>([]);
  const [topBets, setTopBets] = useState(INITIAL_TOP_BETS);
  const [winNotification, setWinNotification] = useState<{ amount: number; multiplier: number; boxIndex: number } | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "mine" | "top">("all");
  const [crashExplosion, setCrashExplosion] = useState<{ x: number; y: number; opacity: number; radius: number } | null>(null);

  const [isMuted, setIsMuted] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("skyrush_muted") === "true";
    }
    return false;
  });

  useEffect(() => {
    soundManager.setMuted(isMuted);
  }, [isMuted]);

  const toggleMuted = () => {
    setIsMuted((prev) => {
      const next = !prev;
      soundManager.setMuted(next);
      return next;
    });
  };

  useEffect(() => {
    const resumeAudio = () => {
      soundManager.resumeContext();
      window.removeEventListener("click", resumeAudio);
      window.removeEventListener("keydown", resumeAudio);
      window.removeEventListener("touchstart", resumeAudio);
    };
    window.addEventListener("click", resumeAudio);
    window.addEventListener("keydown", resumeAudio);
    window.addEventListener("touchstart", resumeAudio);
    return () => {
      window.removeEventListener("click", resumeAudio);
      window.removeEventListener("keydown", resumeAudio);
      window.removeEventListener("touchstart", resumeAudio);
    };
  }, []);

  const [balance, setBalance] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("skyrush_balance");
      if (saved) return parseFloat(saved);
    }
    return 300.00;
  });

  useEffect(() => {
    localStorage.setItem("skyrush_balance", balance.toFixed(2));
  }, [balance]);

  // Bet states
  const [bet1, setBet1] = useState<BetState>({
    amount: 50, isPlaced: false, isCashedOut: false, winAmount: 0, autoBet: false, autoCashout: false, cashoutMult: 2.0, status: "idle"
  });
  const [bet2, setBet2] = useState<BetState>({
    amount: 150, isPlaced: false, isCashedOut: false, winAmount: 0, autoBet: false, autoCashout: true, cashoutMult: 5.0, status: "idle"
  });

  // Refs for RAF loop to prevent stale closure data
  const stateRef = useRef<GameState>("waiting");
  const multiplierRef = useRef(1.0);
  const crashAtRef = useRef(1.5);
  const startTimeRef = useRef(0);
  const lastPointTimeRef = useRef(0);
  const flightPointsRef = useRef<{ t: number; m: number }[]>([]);
  const otherBetsRef = useRef<MockPlayerBet[]>([]);
  
  const bet1Ref = useRef<BetState>(bet1);
  const bet2Ref = useRef<BetState>(bet2);
  const roundNumberRef = useRef(roundNumber);

  useEffect(() => { stateRef.current = state; }, [state]);
  useEffect(() => { multiplierRef.current = multiplier; }, [multiplier]);
  useEffect(() => { bet1Ref.current = bet1; }, [bet1]);
  useEffect(() => { bet2Ref.current = bet2; }, [bet2]);
  useEffect(() => { otherBetsRef.current = otherBets; }, [otherBets]);
  useEffect(() => { roundNumberRef.current = roundNumber; }, [roundNumber]);

  // Handle cashout action
  const cashout = (boxIndex: 1 | 2) => {
    const bet = boxIndex === 1 ? bet1Ref.current : bet2Ref.current;
    const setBet = boxIndex === 1 ? setBet1 : setBet2;

    if (bet.status !== "active") return;

    const currentMult = multiplierRef.current;
    const winVal = bet.amount * currentMult;
    setBalance((b) => b + winVal);
    soundManager.playCashout(currentMult);
    
    setBet((b) => ({
      ...b,
      isCashedOut: true,
      winAmount: winVal,
      status: "cashed_out"
    }));

    // Add to user history
    const historyItem: UserBet = {
      roundNumber: roundNumberRef.current,
      betAmount: bet.amount,
      cashoutMult: currentMult,
      payout: winVal,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };
    setUserHistory((h) => [historyItem, ...h]);

    // Update Top bets if the multiplier is high
    if (currentMult >= 10) {
      setTopBets((tb) => [
        {
          username: "You",
          round: roundNumberRef.current,
          multiplier: currentMult,
          payout: winVal,
          avatarColor: "bg-neon-cyan text-[oklch(0.15_0.03_210)] font-bold border border-white/20"
        },
        ...tb.slice(0, 9)
      ]);
    }

    setWinNotification({
      amount: winVal,
      multiplier: currentMult,
      boxIndex
    });
  };

  // Place bet action
  const placeBet = (boxIndex: 1 | 2, amount: number) => {
    const setBet = boxIndex === 1 ? setBet1 : setBet2;
    const bet = boxIndex === 1 ? bet1 : bet2;

    if (balance < amount) return;

    soundManager.playClick();
    setBalance((b) => b - amount);

    setBet((b) => {
      const isWaiting = stateRef.current === "waiting";
      return {
        ...b,
        amount,
        isPlaced: true,
        isCashedOut: false,
        winAmount: 0,
        status: isWaiting ? "active" : "waiting_next"
      };
    });
  };

  // Cancel bet action
  const cancelBet = (boxIndex: 1 | 2) => {
    const bet = boxIndex === 1 ? bet1Ref.current : bet2Ref.current;
    const setBet = boxIndex === 1 ? setBet1 : setBet2;

    if (bet.status === "waiting_next" || (stateRef.current === "waiting" && bet.status === "active")) {
      soundManager.playClick();
      setBalance((b) => b + bet.amount);
      setBet((b) => ({
        ...b,
        isPlaced: false,
        status: "idle"
      }));
    }
  };

  // Clean crash resolution
  const handleCrash = (crashVal: number) => {
    soundManager.playCrash();
    setHistory((h) => [crashVal, ...h.slice(0, 14)]);

    const handleBetEnd = (b: BetState, setB: React.Dispatch<React.SetStateAction<BetState>>) => {
      if (b.status === "active") {
        setB((prev) => ({ ...prev, status: "lost" }));
        setUserHistory((h) => [
          {
            roundNumber: roundNumberRef.current,
            betAmount: b.amount,
            cashoutMult: null,
            payout: 0,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
          },
          ...h
        ]);
      }
    };

    handleBetEnd(bet1Ref.current, setBet1);
    handleBetEnd(bet2Ref.current, setBet2);
  };

  // Main game loop
  useEffect(() => {
    let raf = 0;
    let crashTimer: ReturnType<typeof setTimeout> | undefined;

    const tick = () => {
      if (stateRef.current !== "flying") return;

      const now = performance.now();
      const elapsed = (now - startTimeRef.current) / 1000;
      const m = Math.pow(1.06, elapsed * 6);

      // Check if crashed
      if (m >= crashAtRef.current) {
        const finalCrash = crashAtRef.current;
        setMultiplier(finalCrash);
        setState("crashed");
        handleCrash(finalCrash);

        // Plane explosion position mapping
        const tMax = Math.max(6, elapsed * 1.15);
        const mMax = Math.max(2.0, finalCrash * 1.15);
        const pctX = elapsed / tMax;
        const pctY = (finalCrash - 1.0) / (mMax - 1.0);
        const x = 40 + pctX * 340;
        const y = 300 - pctY * 280;
        
        setCrashExplosion({ x, y, opacity: 1, radius: 5 });
        return;
      }

      setMultiplier(m);
      setElapsedTime(elapsed);

      // Record path points
      if (elapsed - lastPointTimeRef.current >= 0.05) {
        flightPointsRef.current.push({ t: elapsed, m });
        setFlightPoints([...flightPointsRef.current]);
        lastPointTimeRef.current = elapsed;
      }

      // Check user auto-cashouts
      if (bet1Ref.current.status === "active" && bet1Ref.current.autoCashout && m >= bet1Ref.current.cashoutMult) {
        cashout(1);
      }
      if (bet2Ref.current.status === "active" && bet2Ref.current.autoCashout && m >= bet2Ref.current.cashoutMult) {
        cashout(2);
      }

      // Check mock players cashouts
      let otherBetsChanged = false;
      const updatedOtherBets = otherBetsRef.current.map((p) => {
        if (!p.cashedOut && m >= p.targetMult && p.targetMult < crashAtRef.current) {
          otherBetsChanged = true;
          return {
            ...p,
            cashedOut: true,
            winAmount: parseFloat((p.betAmount * p.targetMult).toFixed(2))
          };
        }
        return p;
      });

      if (otherBetsChanged) {
        setOtherBets(updatedOtherBets);
      }

      raf = requestAnimationFrame(tick);
    };

    if (state === "flying") {
      soundManager.playTakeoff();
      flightPointsRef.current = [{ t: 0, m: 1.0 }];
      setFlightPoints([{ t: 0, m: 1.0 }]);
      lastPointTimeRef.current = 0;
      crashAtRef.current = generateCrashMultiplier();
      startTimeRef.current = performance.now();
      
      // Auto Bet trigger & activate scheduled bets
      const triggerAutoBets = (b: BetState, setB: React.Dispatch<React.SetStateAction<BetState>>) => {
        if (b.status === "waiting_next") {
          setB((prev) => ({ ...prev, status: "active", isPlaced: true, isCashedOut: false }));
        } else if (b.autoBet && b.status === "idle") {
          if (balance >= b.amount) {
            setBalance((bal) => bal - b.amount);
            setB((prev) => ({ ...prev, status: "active", isPlaced: true, isCashedOut: false }));
          } else {
            setB((prev) => ({ ...prev, autoBet: false })); // disable autobet due to low balance
          }
        } else if (b.status !== "active") {
          // Reset other statuses back to idle for the new round
          setB((prev) => ({ ...prev, status: "idle", isPlaced: false, isCashedOut: false, winAmount: 0 }));
        }
      };

      triggerAutoBets(bet1Ref.current, setBet1);
      triggerAutoBets(bet2Ref.current, setBet2);

      raf = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(raf);
    };
  }, [state]);

  // Handle waiting countdown & explosion expand & crashed timeout
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    let restartTimer: ReturnType<typeof setTimeout> | undefined;
    
    if (state === "waiting") {
      setOtherBets(generateMockBets());
      setWinNotification(null);
      setCrashExplosion(null);

      interval = setInterval(() => {
        setCountdown((c) => {
          if (c <= 1) {
            clearInterval(interval);
            setState("flying");
            setRoundNumber((rn) => rn + 1);
            return 0;
          }
          soundManager.playTick();
          return c - 1;
        });
      }, 1000);
    } else if (state === "crashed") {
      // Animate explosion fading out
      let frame = 0;
      const animateExplosion = () => {
        frame++;
        setCrashExplosion((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            radius: prev.radius + 1.2,
            opacity: Math.max(0, 1 - frame / 45)
          };
        });
        if (frame < 45) {
          requestAnimationFrame(animateExplosion);
        }
      };
      requestAnimationFrame(animateExplosion);

      // Decoupled restart timer that won't be cleared by game loop cleanup
      restartTimer = setTimeout(() => {
        setCrashExplosion(null);
        setState("waiting");
        setCountdown(5);
      }, 3000);
    }

    return () => {
      if (interval) clearInterval(interval);
      if (restartTimer) clearTimeout(restartTimer);
    };
  }, [state]);

  return (
    <GameContext.Provider value={{
      state, multiplier, countdown, roundNumber, balance, setBalance, history,
      bet1, setBet1, bet2, setBet2,
      otherBets, userHistory, topBets,
      placeBet, cancelBet, cashout,
      elapsedTime, flightPoints, crashExplosion,
      winNotification, setWinNotification,
      activeTab, setActiveTab,
      isMuted, toggleMuted
    }}>
      {children}
    </GameContext.Provider>
  );
}

// --- COMPONENTS ---

function Header() {
  const { balance, isMuted, toggleMuted } = useGame();
  return (
    <header className="flex items-center justify-between gap-3 px-4 pt-1.5 pb-1.5 z-10">
      <div className="flex items-center gap-2.5">
        <button
          aria-label="Menu"
          className="grid h-9 w-9 place-items-center rounded-xl glass-panel hover:bg-white/5 active:scale-95 transition cursor-pointer"
        >
          <Menu className="h-4.5 w-4.5 text-foreground/90" size={18} />
        </button>
        <div className="flex items-center gap-1.5">
          <span className="font-display uppercase text-[17px] font-bold tracking-tight text-foreground">
            Avia<span className="text-glow-cyan">tor</span>
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          aria-label="Leaderboard"
          className="grid h-9 w-9 place-items-center rounded-xl glass-panel hover:bg-white/5 active:scale-95 transition cursor-pointer"
        >
          <Trophy className="h-4 w-4 text-neon-orange" size={16} />
        </button>
        <button
          onClick={toggleMuted}
          aria-label={isMuted ? "Unmute Sound" : "Mute Sound"}
          className="grid h-9 w-9 place-items-center rounded-xl glass-panel hover:bg-white/5 active:scale-95 transition cursor-pointer"
        >
          {isMuted ? (
            <VolumeX className="h-4.5 w-4.5 text-white/40" size={18} />
          ) : (
            <Volume2 className="h-4.5 w-4.5 text-neon-cyan animate-pulse-glow" size={18} />
          )}
        </button>
        <div className="flex h-9 items-center gap-1.5 rounded-full bg-[oklch(0.18_0.05_270)] pl-1.5 pr-3 border border-[oklch(0.85_0.17_210/0.25)] glow-cyan select-none">
          <div className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-[oklch(0.85_0.18_85)] to-[oklch(0.7_0.2_55)]">
            <Wallet className="h-3 w-3 text-[oklch(0.18_0.05_50)]" size={12} />
          </div>
          <span className="text-[13px] font-bold tabular-nums text-foreground">{balance.toFixed(2)}</span>
          <span className="text-[11px] font-semibold text-neon-cyan">C</span>
        </div>
      </div>
    </header>
  );
}

function HistoryRow() {
  const { history } = useGame();
  return (
    <div className="px-4 z-10">
      <div className="no-scrollbar flex gap-2 overflow-x-auto py-2">
        {history.map((val, i) => (
          <span key={i} className={`chip-base border ${chipClass(val)} hover:brightness-110 cursor-default transition`}>
            {val.toFixed(2)}x
          </span>
        ))}
      </div>
    </div>
  );
}
function chipClass(v: number) {
  if (v < 1.5) return "text-[oklch(0.78_0.18_25)] border-[oklch(0.78_0.18_25/0.4)] bg-[oklch(0.78_0.18_25/0.05)]";
  if (v < 5) return "text-neon-cyan border-[oklch(0.85_0.17_210/0.5)] bg-[oklch(0.85_0.17_210/0.05)]";
  if (v < 20) return "text-neon-purple border-[oklch(0.7_0.24_305/0.5)] bg-[oklch(0.7_0.24_305/0.05)]";
  return "text-neon-orange border-[oklch(0.78_0.2_55/0.5)] bg-[oklch(0.78_0.2_55/0.05)] glow-orange";
}

function GameCanvas() {
  const { state, multiplier, countdown, elapsedTime, flightPoints, crashExplosion, roundNumber } = useGame();

  // Graph borders: X from 40 to 380 (width 340), Y from 20 to 300 (height 280)
  const CURVE_POWER = 2.2;
  const tMax = Math.max(6, elapsedTime * 1.15);
  const mMax = Math.max(2.0, multiplier * 1.15);

  const getX = (t: number) => 40 + (t / tMax) * 340;
  const getY = (m: number) => {
    // Power scale (2.2) for a smooth flat takeoff staying on runway longer (like the requested image)
    const val = Math.pow((m - 1.0) / (mMax - 1.0), CURVE_POWER);
    return 300 - val * 280;
  };

  // Plane Coordinates
  let planeX = 40;
  let planeY = 300;
  let planeAngle = 0;

  if (state === "flying" || state === "crashed") {
    planeX = getX(elapsedTime);
    planeY = getY(multiplier);

    // Calculate flight angle dynamically to match the takeoff curve (like the image)
    const prevT = Math.max(0, elapsedTime - 0.06);
    const prevM = Math.pow(1.06, prevT * 6);
    const prevX = getX(prevT);
    const prevY = getY(prevM);
    const dx = planeX - prevX;
    const dy = planeY - prevY;

    const baseAngle = Math.atan2(-dy, dx) * (180 / Math.PI);
    // Clamp angle between 5 degrees (taxiing/starting flat) and 45 degrees (steady climb)
    planeAngle = Math.max(5, Math.min(45, baseAngle));
  }

  // Crash rocket eject animation
  const [crashedPlane, setCrashedPlane] = useState<{ x: number; y: number; angle: number; opacity: number } | null>(null);

  useEffect(() => {
    if (state === "crashed") {
      let f = 0;
      const startX = planeX;
      const startY = planeY;
      const startAngle = planeAngle;
      
      const crashAnimate = () => {
        f++;
        setCrashedPlane({
          // Fly off screen along the 45 degree flight vector
          x: startX + f * 5.0,
          y: startY - f * 5.0,
          angle: startAngle + f * 1.5,
          opacity: Math.max(0, 1 - f / 24)
        });
        if (f < 24) {
          requestAnimationFrame(crashAnimate);
        }
      };
      requestAnimationFrame(crashAnimate);
    } else {
      setCrashedPlane(null);
    }
  }, [state]);

  // Trail Path String (uses clean coordinates to prevent trail shaking)
  const trailPathD = useMemo(() => {
    if (flightPoints.length === 0) return "";
    let d = "";
    flightPoints.forEach((pt, idx) => {
      const x = getX(pt.t);
      const y = getY(pt.m);
      if (idx === 0) {
        d = `M ${x} ${y}`;
      } else {
        d += ` L ${x} ${y}`;
      }
    });
    // Add current position to close trail gaps
    if (state === "flying") {
      d += ` L ${getX(elapsedTime)} ${getY(multiplier)}`;
    }
    return d;
  }, [flightPoints, elapsedTime, multiplier, state, tMax, mMax]);

  // Trail Fill String
  const fillPathD = useMemo(() => {
    if (!trailPathD) return "";
    // close polygon back to bottom margin (runway)
    const endX = state === "flying" ? getX(elapsedTime) : (flightPoints.length > 0 ? getX(flightPoints[flightPoints.length - 1].t) : 40);
    return `${trailPathD} L ${endX} 300 L 40 300 Z`;
  }, [trailPathD, elapsedTime, state, flightPoints, tMax, mMax]);

  // Grid tick numbers calculations (power scaling for visually equal intervals)
  const yTicks = useMemo(() => {
    const ticks = [];
    for (let i = 0; i <= 4; i++) {
      const pctY = i * 0.25;
      // Inverse power calculation matching CURVE_POWER
      const val = 1.0 + Math.pow(pctY, 1 / CURVE_POWER) * (mMax - 1.0);
      ticks.push({
        val,
        y: 300 - pctY * 280
      });
    }
    return ticks;
  }, [mMax]);

  const xTicks = useMemo(() => {
    const ticks = [];
    const step = tMax / 4;
    for (let i = 1; i <= 4; i++) {
      const val = i * step;
      ticks.push({
        val,
        x: getX(val)
      });
    }
    return ticks;
  }, [tMax]);

  return (
    <div className="px-4">
      <div className="relative aspect-[10/11] w-full overflow-hidden rounded-3xl glass-panel">
        {/* Deep space background image */}
        <img
          src={gameBg}
          alt=""
          aria-hidden
          width={768}
          height={1024}
          className="absolute inset-0 h-full w-full object-cover opacity-90 transition duration-700 pointer-events-none select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[oklch(0.14_0.07_275/0.25)] via-transparent to-[oklch(0.08_0.04_265/0.95)]" />

        {/* Floating background grids and graphs SVG */}
        <svg
          viewBox="0 0 400 350"
          className="absolute inset-0 h-full w-full select-none"
          preserveAspectRatio="none"
        >
          <defs>
            {/* Trail gradient definitions */}
            <linearGradient id="trail-glow" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--neon-cyan)" stopOpacity="0.1" />
              <stop offset="50%" stopColor="var(--neon-purple)" stopOpacity="0.7" />
              <stop offset="100%" stopColor="var(--neon-orange)" stopOpacity="1" />
            </linearGradient>
            <linearGradient id="trail-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--neon-orange)" stopOpacity="0.25" />
              <stop offset="50%" stopColor="var(--neon-purple)" stopOpacity="0.1" />
              <stop offset="100%" stopColor="var(--neon-cyan)" stopOpacity="0" />
            </linearGradient>
            {/* Explosion flash gradient */}
            <radialGradient id="exp-glow">
              <stop offset="0%" stopColor="oklch(0.95 0.12 65)" stopOpacity="1" />
              <stop offset="40%" stopColor="oklch(0.78 0.22 55)" stopOpacity="0.8" />
              <stop offset="70%" stopColor="oklch(0.7 0.24 305)" stopOpacity="0.3" />
              <stop offset="100%" stopColor="oklch(0.14 0.07 275)" stopOpacity="0" />
            </radialGradient>
          </defs>



          {/* Dynamic Grid coordinates */}
          {/* Horizontal solid lines */}
          {yTicks.map((tick, idx) => (
            <g key={`y-${idx}`} className="transition duration-100">
              <line
                x1="40"
                y1={tick.y}
                x2="380"
                y2={tick.y}
                stroke="oklch(1 0 0 / 0.03)"
                strokeWidth="1"
              />
              {/* Accurately positioned Y-Axis Label */}
              <text
                x="32"
                y={tick.y}
                textAnchor="end"
                dominantBaseline="middle"
                fill="oklch(0.92 0.02 250 / 0.3)"
                className="font-display text-[7.5px] font-bold tracking-tight tabular-nums"
              >
                {tick.val.toFixed(2)}x
              </text>
            </g>
          ))}

          {/* Vertical solid lines */}
          {xTicks.map((tick, idx) => (
            <g key={`x-${idx}`} className="transition duration-100">
              <line
                x1={tick.x}
                y1="20"
                x2={tick.x}
                y2="300"
                stroke="oklch(1 0 0 / 0.025)"
                strokeWidth="1"
              />
              {/* Accurately positioned X-Axis Label */}
              <text
                x={tick.x}
                y="318"
                textAnchor="middle"
                fill="oklch(0.92 0.02 250 / 0.3)"
                className="font-display text-[7.5px] font-bold tracking-tight tabular-nums"
              >
                {tick.val.toFixed(1)}s
              </text>
            </g>
          ))}

          {/* Ground Runway styling */}
          <line
            x1="40"
            y1="300"
            x2="380"
            y2="300"
            stroke="oklch(0.92 0.02 250 / 0.1)"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Curved Flight Path Area and Line */}
          {(state === "flying" || state === "crashed") && trailPathD && (
            <>
              {/* Glow Area */}
              <path d={fillPathD} fill="url(#trail-area)" />
              {/* Glowing Outline */}
              <path
                d={trailPathD}
                fill="none"
                stroke="url(#trail-glow)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Explosion flash at crash coordinates */}
          {state === "crashed" && crashExplosion && (
            <circle
              cx={crashExplosion.x}
              cy={crashExplosion.y}
              r={crashExplosion.radius}
              fill="url(#exp-glow)"
              opacity={crashExplosion.opacity}
            />
          )}
        </svg>

        {/* Live Flying Plane Object wrapper */}
        {state === "flying" && (
          <div
            className="absolute select-none pointer-events-none"
            style={{
              left: `${(planeX / 400) * 100}%`,
              top: `${(planeY / 350) * 100}%`,
              transform: "translate(-50%, -50%)",
            }}
          >
            {/* Plane and Flame aligner container */}
            <div 
              className="relative w-28 h-28 flex items-center justify-center transition-transform duration-75"
              style={{
                transform: `rotate(${-planeAngle}deg)`
              }}
            >
              {/* Blue Jet Plane PNG image */}
              <img 
                src={planeimg} 
                alt="Blue Jet" 
                className="w-24 h-24 object-contain filter drop-shadow(0 4px 8px oklch(0 0 0 / 0.6)) z-10"
              />
            </div>
          </div>
        )}

        {/* Ejected Plane flyoff on crash */}
        {state === "crashed" && crashedPlane && (
          <div
            className="absolute select-none pointer-events-none"
            style={{
              left: `${(crashedPlane.x / 400) * 100}%`,
              top: `${(crashedPlane.y / 350) * 100}%`,
              transform: "translate(-50%, -50%)",
              opacity: crashedPlane.opacity
            }}
          >
            <div 
              className="relative w-28 h-28 flex items-center justify-center"
              style={{
                transform: `rotate(${-crashedPlane.angle}deg)`
              }}
            >
              <img 
                src={planeimg} 
                alt="Blue Jet Ejecting" 
                className="w-24 h-24 object-contain filter grayscale saturate-200 brightness-50 opacity-80"
              />
            </div>
          </div>
        )}

        {/* Central Display: multiplier payout values */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none select-none z-10">
          {state === "flying" && (
            <>
              <span className="text-[11px] uppercase tracking-[0.25em] text-foreground/50 font-bold">
                Current multiplier
              </span>
              <span className="font-display text-[64px] font-black leading-none tracking-tight text-white">
                {multiplier.toFixed(2)}x
              </span>
            </>
          )}
          {state === "crashed" && (
            <div className="animate-pulse-glow flex flex-col items-center">
              <span className="text-[11px] uppercase tracking-[0.25em] text-neon-orange font-bold mb-2">
                Flew Away
              </span>
              <span className="font-display text-[60px] font-black leading-none text-neon-orange">
                {multiplier.toFixed(2)}x
              </span>
            </div>
          )}
          {state === "waiting" && (
            <div className="flex flex-col items-center">
              <span className="text-[11px] uppercase tracking-[0.25em] text-neon-cyan font-bold mb-1">
                Next Flight In
              </span>
              <span className="font-display text-[84px] font-black leading-none text-neon-cyan">
                {countdown}s
              </span>
              <span className="mt-1 text-xs text-foreground/50 font-semibold">Place your bets now</span>
            </div>
          )}
        </div>

        {/* Round identifier positioned on the right */}
        <div className="absolute right-3 top-3 chip-base border border-[oklch(1_0_0/0.08)] text-[10px] uppercase tracking-widest text-foreground/50">
          Round #{roundNumber}
        </div>
      </div>
    </div>
  );
}

const QUICK_ROW = ["Min", "+50", "+100", "+200", "+500", "Max"] as const;

function BetCard({ index, initial, accent }: { index: 1 | 2; initial: number; accent: "orange" | "cyan" }) {
  const { state, multiplier, placeBet, cancelBet, cashout, bet1, setBet1, bet2, setBet2, balance } = useGame();
  
  const betState = index === 1 ? bet1 : bet2;
  const setBetState = index === 1 ? setBet1 : setBet2;

  const [inputAmount, setInputAmount] = useState(initial);

  const dec = () => setInputAmount((a) => Math.max(10, a - 10));
  const inc = () => setInputAmount((a) => a + 10);

  const quick = (q: (typeof QUICK_ROW)[number]) => {
    if (q === "Min") setInputAmount(10);
    else if (q === "Max") setInputAmount(300);
    else setInputAmount((a) => a + Number(q.replace("+", "")));
  };

  const isIdle = betState.status === "idle";
  const isActive = betState.status === "active";
  const isWaitingNext = betState.status === "waiting_next";
  const isCashedOut = betState.status === "cashed_out";
  const isLost = betState.status === "lost";

  const handleAction = () => {
    if (isIdle || isLost) {
      placeBet(index, inputAmount);
    } else if (isWaitingNext || (state === "waiting" && isActive)) {
      cancelBet(index);
    } else if (isActive && state === "flying") {
      cashout(index);
    }
  };

  return (
    <div className="glass-panel relative overflow-hidden rounded-2xl p-3.5">
      {/* Decorative gradient overlay */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-60"
        style={{
          background:
            accent === "orange"
              ? "radial-gradient(120% 60% at 90% 0%, oklch(0.78 0.2 55 / 0.12), transparent 60%)"
              : "radial-gradient(120% 60% at 10% 100%, oklch(0.85 0.17 210 / 0.12), transparent 60%)",
        }}
      />

      <div className="relative flex items-center gap-2">
        {/* Amount Stepper */}
        <div className="flex flex-1 items-center justify-between rounded-2xl bg-[oklch(0.16_0.05_270)] px-3 py-2.5 border border-[oklch(1_0_0/0.06)]">
          <button
            onClick={dec}
            disabled={!isIdle && !isLost}
            aria-label="Decrease bet"
            className="grid h-9.5 w-9.5 place-items-center rounded-xl bg-[oklch(0.24_0.07_275)] text-foreground/80 active:scale-95 transition disabled:opacity-40 disabled:scale-100 cursor-pointer"
          >
            <Minus size={15} />
          </button>
          <div className="flex items-center gap-1.5 select-none">
            <span className="text-foreground/45 font-sans font-medium text-[12.5px]">Bet</span>
            <span className="font-display font-bold text-[19px] tabular-nums text-foreground">{inputAmount.toFixed(0)}</span>
          </div>
          <button
            onClick={inc}
            disabled={!isIdle && !isLost}
            aria-label="Increase bet"
            className="grid h-9.5 w-9.5 place-items-center rounded-xl bg-[oklch(0.24_0.07_275)] text-foreground/80 active:scale-95 transition disabled:opacity-40 disabled:scale-100 cursor-pointer"
          >
            <Plus size={15} />
          </button>
        </div>

        {/* Primary Action Button */}
        <button
          onClick={handleAction}
          disabled={(state === "crashed") || isCashedOut}
          className={`h-[60px] min-w-[136px] rounded-xl px-4 flex flex-col items-center justify-center font-display tracking-widest transition-all duration-300 font-bold text-[13.5px] select-none active:scale-[0.97] disabled:scale-100 disabled:opacity-50 cursor-pointer ${
            isActive && state === "flying"
              ? "bg-gradient-to-r from-[oklch(0.82_0.2_150)] to-[oklch(0.74_0.2_180)] text-[oklch(0.15_0.04_160)] shadow-[inset_0_1px_0_white/20] font-extrabold"
              : isWaitingNext
              ? "bg-red-500/10 text-red-400 border border-red-500/30 hover:bg-red-500/20"
              : state === "waiting" && isActive
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/35"
              : isCashedOut
              ? "bg-emerald-950/40 text-emerald-400 border border-emerald-500/30 cursor-not-allowed"
              : isLost
              ? "bg-red-950/20 text-red-500/60 border border-red-950/50"
              : accent === "orange"
              ? "bet-button hover:brightness-110"
              : "bg-gradient-to-br from-[oklch(0.85_0.17_210)] to-[oklch(0.7_0.24_305)] text-[oklch(0.12_0.04_180)] hover:brightness-110 shadow-[inset_0_1px_0_white/20]"
          }`}
        >
          {isActive && state === "flying" ? (
            <>
              <span>CASHOUT</span>
              <span className="text-[12px] font-black tabular-nums mt-0.5 tracking-normal opacity-90">
                {(inputAmount * multiplier).toFixed(2)} C
              </span>
            </>
          ) : isWaitingNext ? (
            <>
              <span>CANCEL</span>
              <span className="text-[10px] font-semibold mt-0.5 tracking-tight opacity-80">(Next Round)</span>
            </>
          ) : state === "waiting" && isActive ? (
            <>
              <span>CANCEL</span>
              <span className="text-[10px] font-semibold mt-0.5 tracking-tight opacity-80">(In Queue)</span>
            </>
          ) : isCashedOut ? (
            <>
              <span className="flex items-center gap-1"><Check size={13} strokeWidth={3} /> WIN</span>
              <span className="text-[11px] font-bold mt-0.5 tracking-tight text-emerald-300">
                +{betState.winAmount.toFixed(2)}
              </span>
            </>
          ) : isLost ? (
            <span>LOST</span>
          ) : (
            <span>BET</span>
          )}
        </button>
      </div>

      {/* Quick selection amounts */}
      <div className="relative mt-2.5 grid grid-cols-6 gap-1.5">
        {QUICK_ROW.map((q) => (
          <button
            key={q}
            disabled={!isIdle && !isLost}
            onClick={() => quick(q)}
            className="rounded-xl bg-[oklch(0.2_0.06_270)] py-2 text-[12px] font-bold text-foreground/75 border border-[oklch(1_0_0/0.04)] active:bg-[oklch(0.26_0.08_275)] transition disabled:opacity-30 disabled:scale-100 disabled:active:bg-[oklch(0.2_0.06_270)] cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Settings Row: Auto Bet / Auto Cashout */}
      <div className="relative mt-3 flex items-center gap-1.5 border-t border-white/5 pt-2.5">
        <Toggle
          label="Auto Bet"
          on={betState.autoBet}
          onChange={() => setBetState((b) => ({ ...b, autoBet: !b.autoBet }))}
        />
        <Toggle
          label="Auto Cashout"
          on={betState.autoCashout}
          onChange={() => setBetState((b) => ({ ...b, autoCashout: !b.autoCashout }))}
        />
        
        {/* Cashout Multiplier Value Stepper */}
        <div className="ml-auto flex items-center gap-1.5 rounded-xl border border-[oklch(0.85_0.17_210/0.25)] bg-[oklch(0.18_0.05_270)] px-2 py-1.5">
          <button
            disabled={!betState.autoCashout}
            onClick={() => setBetState(b => ({ ...b, cashoutMult: Math.max(1.1, parseFloat((b.cashoutMult - 0.1).toFixed(1))) }))}
            className="text-[14px] font-bold text-neon-cyan opacity-80 active:scale-95 disabled:opacity-30 px-1 hover:bg-white/5 rounded cursor-pointer"
          >
            -
          </button>
          <span className="text-[12px] font-black text-neon-cyan tabular-nums tracking-wide select-none min-w-[28px] text-center">
            {betState.cashoutMult.toFixed(1)}x
          </span>
          <button
            disabled={!betState.autoCashout}
            onClick={() => setBetState(b => ({ ...b, cashoutMult: parseFloat((b.cashoutMult + 0.1).toFixed(1)) }))}
            className="text-[14px] font-bold text-neon-cyan opacity-80 active:scale-95 disabled:opacity-30 px-1 hover:bg-white/5 rounded cursor-pointer"
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: () => void }) {
  return (
    <button
      onClick={onChange}
      className="flex items-center gap-1.5 rounded-xl bg-[oklch(0.18_0.05_270)] px-2 py-1.5 border border-[oklch(1_0_0/0.05)] cursor-pointer select-none whitespace-nowrap"
    >
      <span
        className={
          "relative h-3.5 w-6 rounded-full transition " +
          (on
            ? "bg-gradient-to-r from-[oklch(0.85_0.17_210)] to-[oklch(0.7_0.24_305)]"
            : "bg-[oklch(0.3_0.06_270)]")
        }
      >
        <span
          className={
            "absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white transition-all " +
            (on ? "left-3" : "left-0.5")
          }
        />
      </span>
      <span className="text-xs font-bold text-foreground/50 tracking-tight whitespace-nowrap">{label}</span>
    </button>
  );
}

// --- NEW COMPREHENSIVE BETS PANEL ---

function BetsPanel() {
  const { activeTab, setActiveTab, otherBets, userHistory, topBets, state, multiplier, bet1, bet2 } = useGame();

  const tabs: { id: typeof activeTab; label: string; icon: React.ReactNode }[] = [
    { id: "all", label: "All Bets", icon: <User size={13} /> },
    { id: "mine", label: "My History", icon: <Clock size={13} /> },
    { id: "top", label: "Top Wins", icon: <Trophy size={13} /> },
  ];

  // Count active players
  const playersActiveCount = useMemo(() => {
    return otherBets.filter(p => !p.cashedOut).length + 
      ((bet1.status === "active") && !bet1.isCashedOut ? 1 : 0) +
      ((bet2.status === "active") && !bet2.isCashedOut ? 1 : 0);
  }, [otherBets, bet1, bet2]);

  return (
    <div className="px-4 mt-1 flex flex-col gap-2">
      {/* Premium Tab Bar Headers */}
      <div className="glass-panel mx-auto w-full flex items-center gap-1 rounded-2xl p-1">
        {tabs.map((t) => {
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={
                "flex-1 rounded-xl py-2 flex items-center justify-center gap-1.5 text-xs font-bold transition-all duration-300 cursor-pointer " +
                (isActive
                  ? "bg-gradient-to-r from-[oklch(0.85_0.17_210)] to-[oklch(0.7_0.24_305)] text-[oklch(0.14_0.04_270)] shadow-[0_0_12px_oklch(0.85_0.17_210/0.3)] font-extrabold"
                  : "text-foreground/50 hover:text-foreground/80 hover:bg-white/5")
              }
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Bets Container Board */}
      <div className="glass-panel rounded-2xl p-3 flex flex-col min-h-[220px]">
        {/* Status indicator under the headers */}
        {activeTab === "all" && (
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/5 text-[10px] font-bold text-foreground/40 uppercase tracking-widest">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-neon-green animate-ping" />
              Live Players: {otherBets.length + 2}
            </span>
            <span>In Flight: {state === "flying" ? playersActiveCount : 0}</span>
          </div>
        )}

        {/* Tab Panel contents */}
        <div className="no-scrollbar overflow-y-auto max-h-[260px] flex-1">
          {activeTab === "all" && (
            <div className="flex flex-col gap-1.5">
              {/* Render player's own active bet 1 */}
              {bet1.status !== "idle" && (
                <div className="flex items-center justify-between py-1.5 px-2.5 rounded-xl bg-neon-orange/5 border border-neon-orange/20">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-black bg-neon-orange text-[oklch(0.15_0.03_55)] shadow-[0_0_8px_oklch(0.78_0.2_55/0.4)]">
                      ME
                    </div>
                    <span className="text-xs font-bold text-neon-orange flex items-center gap-1">
                      You (Bet 1)
                    </span>
                  </div>
                  <div className="flex items-center gap-5 text-right font-semibold">
                    <span className="text-xs tabular-nums text-foreground/80">{bet1.amount.toFixed(0)} C</span>
                    {bet1.status === "cashed_out" ? (
                      <span className="text-xs text-neon-green font-bold tabular-nums">
                        {bet1.winAmount.toFixed(2)} C
                      </span>
                    ) : bet1.status === "lost" ? (
                      <span className="text-xs text-red-500/60 font-bold">Lost</span>
                    ) : (
                      <span className="text-xs text-foreground/40">-</span>
                    )}
                  </div>
                </div>
              )}

              {/* Render player's own active bet 2 */}
              {bet2.status !== "idle" && (
                <div className="flex items-center justify-between py-1.5 px-2.5 rounded-xl bg-neon-cyan/5 border border-neon-cyan/20">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-black bg-neon-cyan text-[oklch(0.15_0.03_210)] shadow-[0_0_8px_oklch(0.85_0.17_210/0.4)]">
                      ME
                    </div>
                    <span className="text-xs font-bold text-neon-cyan flex items-center gap-1">
                      You (Bet 2)
                    </span>
                  </div>
                  <div className="flex items-center gap-5 text-right font-semibold">
                    <span className="text-xs tabular-nums text-foreground/80">{bet2.amount.toFixed(0)} C</span>
                    {bet2.status === "cashed_out" ? (
                      <span className="text-xs text-neon-green font-bold tabular-nums">
                        {bet2.winAmount.toFixed(2)} C
                      </span>
                    ) : bet2.status === "lost" ? (
                      <span className="text-xs text-red-500/60 font-bold">Lost</span>
                    ) : (
                      <span className="text-xs text-foreground/40">-</span>
                    )}
                  </div>
                </div>
              )}

              {/* Render other mock players */}
              {otherBets.map((player) => {
                const isCashed = player.cashedOut;
                return (
                  <div 
                    key={player.id} 
                    className={`flex items-center justify-between py-1.5 px-2.5 rounded-xl transition duration-300 ${
                      isCashed ? "bg-emerald-950/20 border border-emerald-500/10" : "bg-[oklch(0.2_0.06_270/0.3)] border border-white/[0.02]"
                    }`}
                  >
                    {/* User column */}
                    <div className="flex items-center gap-2">
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black ${player.avatarColor}`}>
                        {player.username.substring(0, 2).toUpperCase()}
                      </div>
                      <span className="text-xs font-semibold text-foreground/80">{player.username}</span>
                    </div>

                    {/* Bet details & cashout status */}
                    <div className="flex items-center gap-5 text-right">
                      <span className="text-xs font-bold tabular-nums text-foreground/50">{player.betAmount} C</span>
                      
                      <div className="min-w-[64px] flex flex-col items-end">
                        {isCashed ? (
                          <>
                            <span className="text-[10px] font-extrabold text-neon-green bg-neon-green/10 px-1.5 py-0.5 rounded-md">
                              {player.targetMult.toFixed(2)}x
                            </span>
                            <span className="text-[11px] font-bold text-neon-green tabular-nums mt-0.5">
                              {player.winAmount.toFixed(0)} C
                            </span>
                          </>
                        ) : state === "crashed" ? (
                          <span className="text-xs text-red-500/30 font-bold">Lost</span>
                        ) : (
                          <span className="text-xs text-foreground/20">-</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === "mine" && (
            <div className="flex flex-col gap-1.5">
              {userHistory.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center opacity-40">
                  <Coins className="h-8 w-8 mb-2" />
                  <span className="text-xs font-bold">No bets placed yet</span>
                  <span className="text-[10px]">Your round logs will display here</span>
                </div>
              ) : (
                userHistory.map((bet, i) => {
                  const isWin = bet.cashoutMult !== null;
                  return (
                    <div key={i} className="flex items-center justify-between py-2 px-3 rounded-xl bg-[oklch(0.2_0.06_270/0.45)] border border-white/5">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-bold text-foreground/90">Round #{bet.roundNumber}</span>
                        <span className="text-[9px] font-semibold text-foreground/40">{bet.timestamp}</span>
                      </div>
                      <div className="flex items-center gap-6 text-right">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-[10px] uppercase font-bold text-foreground/30">Bet</span>
                          <span className="text-xs font-bold tabular-nums text-foreground/75">{bet.betAmount} C</span>
                        </div>
                        <div className="flex flex-col gap-0.5 min-w-[50px]">
                          <span className="text-[10px] uppercase font-bold text-foreground/30">Mult</span>
                          <span className={`text-xs font-bold tabular-nums ${isWin ? "text-neon-cyan" : "text-red-500/80"}`}>
                            {isWin ? `${bet.cashoutMult?.toFixed(2)}x` : "Lost"}
                          </span>
                        </div>
                        <div className="flex flex-col gap-0.5 min-w-[64px]">
                          <span className="text-[10px] uppercase font-bold text-foreground/30">Payout</span>
                          <span className={`text-xs font-black tabular-nums ${isWin ? "text-neon-green" : "text-foreground/30"}`}>
                            {isWin ? `${bet.payout.toFixed(2)} C` : "0 C"}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === "top" && (
            <div className="flex flex-col gap-1.5">
              {topBets.map((tb, idx) => (
                <div key={idx} className="flex items-center justify-between py-2 px-3 rounded-xl bg-[oklch(0.2_0.06_270/0.4)] border border-white/[0.03] hover:border-white/10 transition">
                  <div className="flex items-center gap-2">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black ${tb.avatarColor}`}>
                      {tb.username === "You" ? "ME" : tb.username.substring(0, 2).toUpperCase()}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-foreground/90">{tb.username}</span>
                      <span className="text-[9px] font-semibold text-foreground/40">Round #{tb.round}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-6 text-right">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[10px] uppercase font-bold text-foreground/30">Multiplier</span>
                      <span className="text-xs font-black text-neon-orange bg-neon-orange/10 px-2 py-0.5 rounded-lg border border-neon-orange/20 tabular-nums">
                        {tb.multiplier.toFixed(2)}x
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 min-w-[80px]">
                      <span className="text-[10px] uppercase font-bold text-foreground/30">Win Profit</span>
                      <span className="text-xs font-black text-neon-green tabular-nums">
                        {tb.payout.toFixed(0)} C
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- WIN NOTIFICATION POPUP PANEL ---

function WinBanner() {
  const { winNotification, setWinNotification } = useGame();
  
  useEffect(() => {
    if (winNotification) {
      const timer = setTimeout(() => {
        setWinNotification(null);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [winNotification]);

  if (!winNotification) return null;

  return (
    <div className="absolute top-[80px] left-1/2 -translate-x-1/2 w-[85%] z-50 animate-bounce">
      <div 
        className="glass-panel border-emerald-500/40 bg-emerald-950/70 p-3 rounded-2xl flex items-center justify-between shadow-[0_4px_30px_oklch(0.82_0.2_150/0.45)] cursor-pointer"
        onClick={() => setWinNotification(null)}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-neon-green flex items-center justify-center text-[oklch(0.15_0.03_150)] shadow-[0_0_12px_oklch(0.82_0.2_150/0.5)] animate-pulse">
            <Sparkles size={16} />
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-[9px] uppercase tracking-wider text-emerald-400 font-extrabold">Cashed Out!</span>
            <span className="text-[10px] text-white/50 font-bold">Bet {winNotification.boxIndex}</span>
          </div>
        </div>

        <div className="text-right flex items-center gap-3">
          <div className="flex flex-col leading-tight">
            <span className="text-xs font-extrabold text-neon-green tabular-nums">+{winNotification.amount.toFixed(2)} C</span>
            <span className="text-[10px] font-bold text-white/70 tabular-nums">@{winNotification.multiplier.toFixed(2)}x</span>
          </div>
          <button className="text-white/40 hover:text-white/80 transition p-1 cursor-pointer">
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

// --- MAIN WRAPPERS ---

function SkyRush() {
  return (
    <div className="min-h-[100dvh] w-full" style={{ background: "var(--gradient-bg)" }}>
      <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-[430px] flex-col pb-4">
        {/* Ambient background glows */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-[oklch(0.7_0.24_305/0.18)] blur-3xl" />
          <div className="absolute top-1/3 -right-20 h-64 w-64 rounded-full bg-[oklch(0.85_0.17_210/0.12)] blur-3xl" />
          <div className="absolute bottom-1/4 -left-20 h-64 w-64 rounded-full bg-[oklch(0.78_0.2_55/0.12)] blur-3xl" />
        </div>

        {/* Sticky Header and History Row container */}
        <div className="sticky-header-container">
          <Header />
          <HistoryRow />
        </div>
        
        {/* Real-time win notification banner popup overlay */}
        <div className="relative w-full">
          <WinBanner />
        </div>

        <main className="flex flex-1 flex-col gap-3.5 pt-1.5 pb-2">
          {/* Plane Graph canvas container */}
          <GameCanvas />
          
          {/* Double betting controls */}
          <div className="flex flex-col gap-3 px-4">
            <BetCard index={1} initial={50} accent="orange" />
            <BetCard index={2} initial={150} accent="cyan" />
          </div>

          {/* Scrolling interactive Live Bets panel */}
          <BetsPanel />
        </main>
      </div>
    </div>
  );
}

export default function SkyRushWrapper() {
  return (
    <GameProvider>
      <SkyRush />
    </GameProvider>
  );
}
