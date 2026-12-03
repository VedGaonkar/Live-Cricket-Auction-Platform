import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Maximize2,
  Minimize2,
  PauseCircle,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { TeamBadge } from '../components/TeamBadge';
import { useAuctionSync } from '../hooks/useAuctionSync';
import { formatPoints, getBudgetHealth } from '../lib/format';
import { soundEngine } from '../lib/sound';

function AnimatedNumber({ value }: { value: number }) {
  const [displayVal, setDisplayVal] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    if (start === end) return;

    const startTime = performance.now();
    const duration = 260;
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayVal(Math.round(start + (end - start) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = end;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return <span className="tabular-nums">{formatPoints(displayVal)}</span>;
}

export function DisplayPage() {
  const { snapshot, connected } = useAuctionSync();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [localMuted, setLocalMuted] = useState(false);
  const [rngNumber, setRngNumber] = useState<number | null>(null);
  const [rngLocked, setRngLocked] = useState(false);

  const prevStageRef = useRef<string | null>(null);
  const prevBidRef = useRef<number>(0);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    soundEngine.unlock();
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const toggleSound = () => {
    const next = !localMuted;
    setLocalMuted(next);
    soundEngine.setLocalMuted(next);
    if (!next) soundEngine.unlock();
  };

  // Sync audio cues with auction stage & bid transitions
  useEffect(() => {
    if (!snapshot) return;
    const { auctionState, settings } = snapshot;
    const effectiveMuted = localMuted || !settings.soundEnabled;
    soundEngine.setLocalMuted(effectiveMuted);

    const prevStage = prevStageRef.current;
    if (prevStage !== auctionState.stage) {
      if (auctionState.stage === 'PLAYER_REVEAL') {
        soundEngine.playPlayerReveal();
      } else if (auctionState.stage === 'SOLD') {
        soundEngine.playSoldFanfare();
      } else if (auctionState.stage === 'UNSOLD') {
        soundEngine.playUnsoldGavel();
      }
      prevStageRef.current = auctionState.stage;
    }

    if (
      auctionState.stage === 'PLAYER_REVEAL' &&
      auctionState.currentBid !== prevBidRef.current
    ) {
      if (auctionState.currentBid > 0) {
        soundEngine.playBidUpdate();
      }
      prevBidRef.current = auctionState.currentBid;
    }
  }, [snapshot, localMuted]);

  // Animated decelerating Random Number Generator synchronized to backend rngStartedAt + rngDurationMs
  useEffect(() => {
    if (!snapshot) return;
    const { auctionState, stats, players } = snapshot;

    if (auctionState.stage !== 'RANDOMIZING' || auctionState.rngTargetSerial == null) {
      setRngLocked(false);
      setRngNumber(null);
      return;
    }

    const target = auctionState.rngTargetSerial;
    const duration = Math.max(1000, auctionState.rngDurationMs || 4000);
    const startMs = auctionState.rngStartedAt
      ? new Date(auctionState.rngStartedAt).getTime()
      : Date.now();

    const pool =
      stats.eligibleSerials.length > 0
        ? Array.from(new Set([...stats.eligibleSerials, target]))
        : players.map((p) => p.serialNumber);

    let timerId: number | null = null;
    let active = true;
    setRngLocked(false);

    const step = () => {
      if (!active) return;
      const elapsed = Math.max(0, Date.now() - startMs);
      const progress = Math.min(1, elapsed / duration);

      // Lock onto target during the final 14% of the animation so audience sees the highlight clearly
      if (progress >= 0.86) {
        setRngNumber(target);
        setRngLocked((wasLocked) => {
          if (!wasLocked) soundEngine.playLockIn();
          return true;
        });
        return;
      }

      const candidates = pool.filter((s) => s !== rngNumber);
      const pickList = candidates.length > 0 ? candidates : pool;
      const randomPick = pickList[Math.floor(Math.random() * pickList.length)] ?? target;
      setRngNumber(randomPick);
      soundEngine.playTick(0.85 + (1 - progress) * 0.45);

      // Gradually slow down interval from ~45ms to ~340ms
      const nextDelay = Math.round(45 + Math.pow(progress / 0.86, 2.4) * 300);
      timerId = window.setTimeout(step, nextDelay);
    };

    step();
    return () => {
      active = false;
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [
    snapshot?.auctionState.stage,
    snapshot?.auctionState.rngTargetSerial,
    snapshot?.auctionState.rngStartedAt,
    snapshot?.auctionState.rngDurationMs,
  ]);

  const headerLogo = snapshot?.settings.logoUrl;
  const recentDraws = useMemo(
    () => (snapshot?.drawHistory ?? []).slice(0, 6),
    [snapshot?.drawHistory]
  );

  if (!snapshot) {
    return (
      <div className="broadcast-grid-bg flex min-h-screen items-center justify-center p-8">
        <div className="text-center space-y-4">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-2 border-[#D4AF37] border-t-transparent" />
          <p className="font-broadcast text-2xl uppercase tracking-[0.25em] text-[#F3D578]">
            Connecting to Live Broadcast Feed...
          </p>
        </div>
      </div>
    );
  }

  const { settings, auctionState, teams, stats } = snapshot;
  const currentPlayer = auctionState.currentPlayer;
  const currentTeam = auctionState.currentBiddingTeam;
  const soldTeam =
    auctionState.lastSaleTeam ??
    teams.find((t) => t.id === currentPlayer?.teamId) ??
    currentTeam;
  const isAudioMuted = localMuted || !settings.soundEnabled;

  return (
    <div
      onClick={() => soundEngine.unlock()}
      className="broadcast-grid-bg relative flex min-h-screen w-full flex-col justify-between overflow-hidden select-none text-[#F8F6F0]"
    >
      {/* Subtle Ambient Gold Hairline Top Accent */}
      <div className="h-1 w-full bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent opacity-80" />

      {/* Broadcast Header */}
      <header className="flex items-center justify-between border-b border-[#D4AF37]/20 bg-[#0A0E16]/90 px-6 py-3 backdrop-blur-sm">
        <div className="flex items-center gap-4">
          {headerLogo ? (
            <img
              src={headerLogo}
              alt={settings.name}
              className="h-12 w-12 object-contain border border-[#D4AF37]/30 bg-[#0E141F] p-1"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center border border-[#D4AF37]/40 bg-[#121926] text-[#D4AF37]">
              <Trophy className="h-6 w-6" />
            </div>
          )}
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-broadcast text-2xl md:text-3xl font-bold uppercase tracking-wider text-[#F8F6F0]">
                {settings.name}
              </h1>
              <span className="border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-2.5 py-0.5 text-xs font-bold uppercase tracking-[0.2em] text-[#F3D578]">
                {auctionState.isReauction
                  ? `Re-Auction Round ${auctionState.roundNumber}`
                  : `Round ${auctionState.roundNumber}`}
              </span>
            </div>
            <p className="text-xs uppercase tracking-[0.25em] text-slate-400">
              {settings.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden lg:flex items-center gap-6 border-r border-slate-800 pr-6 text-right">
            <div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">Sold</div>
              <div className="font-broadcast text-xl font-bold tabular-nums text-emerald-400">
                {stats.soldCount}/{stats.totalPlayers}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">Remaining</div>
              <div className="font-broadcast text-xl font-bold tabular-nums text-[#F3D578]">
                {stats.eligibleInRoundCount}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">Total Spend</div>
              <div className="font-broadcast text-xl font-bold tabular-nums text-[#F8F6F0]">
                {formatPoints(stats.totalAuctionAmount)}
              </div>
            </div>
          </div>

          <ConnectionBadge connected={connected} subtle />

          <button
            type="button"
            onClick={toggleSound}
            title={isAudioMuted ? 'Unmute Broadcast Audio' : 'Mute Broadcast Audio'}
            className="border border-slate-700/80 bg-[#121925] p-2 text-slate-300 hover:border-[#D4AF37]/50 hover:text-[#F3D578] cursor-pointer"
          >
            {isAudioMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="border border-slate-700/80 bg-[#121925] p-2 text-slate-300 hover:border-[#D4AF37]/50 hover:text-[#F3D578] cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main 16:9 Broadcast Stage */}
      <main className="relative flex flex-1 items-center justify-center px-6 py-4 md:px-12">
        {/* Pause Overlay Banner */}
        {auctionState.isPaused && auctionState.phase === 'LIVE' && (
          <div className="absolute inset-x-0 top-4 z-30 flex justify-center pointer-events-none">
            <div className="flex items-center gap-3 border border-amber-400/50 bg-[#161207]/95 px-6 py-2.5 shadow-2xl">
              <PauseCircle className="h-5 w-5 text-amber-400 animate-pulse" />
              <span className="font-broadcast text-lg uppercase tracking-[0.25em] text-amber-300">
                Auction Paused by Official
              </span>
            </div>
          </div>
        )}

        <AnimatePresence mode="wait">
          {/* WELCOME / STARTING / BREAK / COMPLETED PHASES */}
          {auctionState.phase === 'WELCOME' && (
            <motion.div
              key="phase-welcome"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.45 }}
              className="w-full max-w-6xl text-center space-y-8"
            >
              <div className="space-y-3">
                <div className="inline-block border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-1 text-xs font-bold uppercase tracking-[0.35em] text-[#F3D578]">
                  Welcome to the Official Auction
                </div>
                <h2 className="font-broadcast text-5xl md:text-7xl font-bold uppercase tracking-wider text-[#F8F6F0]">
                  {settings.name}
                </h2>
                <p className="text-lg uppercase tracking-[0.3em] text-slate-400">
                  6 Franchises • {stats.totalPlayers} Registered Players • {formatPoints(stats.totalInitialBudget)} Total Points Purse
                </p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 pt-4">
                {teams.map((team) => (
                  <div
                    key={team.id}
                    className="flex flex-col items-center gap-3 border bg-[#0E141F]/90 p-5"
                    style={{ borderColor: `${team.color}44` }}
                  >
                    <TeamBadge team={team} size="lg" />
                    <div>
                      <div className="font-broadcast text-lg font-bold uppercase tracking-wide text-[#F8F6F0]">
                        {team.name}
                      </div>
                      <div className="text-xs text-slate-400">{team.ownerName}</div>
                    </div>
                    <div className="w-full border-t border-slate-800 pt-2 text-xs font-semibold tabular-nums text-[#F3D578]">
                      Purse: {formatPoints(team.startingBudget)}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {auctionState.phase === 'STARTING' && (
            <motion.div
              key="phase-starting"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="w-full max-w-4xl border border-[#D4AF37]/30 bg-[#0D121B]/95 p-12 text-center space-y-6 gold-shimmer-border"
            >
              <div className="mx-auto flex h-20 w-20 items-center justify-center border border-[#D4AF37]/50 bg-[#D4AF37]/10 text-[#F3D578]">
                <Trophy className="h-10 w-10" />
              </div>
              <div className="text-xs font-bold uppercase tracking-[0.35em] text-[#D4AF37]">
                Stand By • Broadcast Ready
              </div>
              <h2 className="font-broadcast text-5xl md:text-6xl font-bold uppercase tracking-wider">
                Auction Starting Shortly
              </h2>
              <p className="text-base text-slate-300 max-w-xl mx-auto">
                Team owners and captains, please take your positions. Each franchise enters with{' '}
                <span className="font-bold text-[#F3D578]">8,000 points</span>.
              </p>
            </motion.div>
          )}

          {auctionState.phase === 'BREAK' && (
            <motion.div
              key="phase-break"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full max-w-5xl border border-[#D4AF37]/30 bg-[#0D121B]/95 p-10 text-center space-y-8 gold-shimmer-border"
            >
              <div className="space-y-2">
                <div className="inline-block border border-amber-400/40 bg-amber-500/10 px-4 py-1 text-xs font-bold uppercase tracking-[0.3em] text-amber-300">
                  Intermission
                </div>
                <h2 className="font-broadcast text-5xl md:text-6xl font-bold uppercase tracking-wider">
                  Auction Break — Resuming Soon
                </h2>
              </div>

              <div className="grid grid-cols-3 gap-4 border-y border-slate-800 py-6">
                <div>
                  <div className="text-xs uppercase tracking-widest text-slate-400">Players Sold</div>
                  <div className="font-broadcast text-4xl font-bold tabular-nums text-emerald-400">
                    {stats.soldCount}
                  </div>
                </div>
                <div>
                  <div className="text-xs uppercase tracking-widest text-slate-400">Remaining</div>
                  <div className="font-broadcast text-4xl font-bold tabular-nums text-[#F3D578]">
                    {stats.eligibleInRoundCount}
                  </div>
                </div>
                <div>
                  <div className="text-xs uppercase tracking-widest text-slate-400">Total Spent</div>
                  <div className="font-broadcast text-4xl font-bold tabular-nums">
                    {formatPoints(stats.totalAuctionAmount)}
                  </div>
                </div>
              </div>

              {stats.highestSoldPlayer && (
                <div className="flex items-center justify-center gap-4 text-left">
                  <Award className="h-8 w-8 text-[#D4AF37]" />
                  <div>
                    <div className="text-xs uppercase tracking-widest text-[#D4AF37]">
                      Top Acquisition So Far
                    </div>
                    <div className="font-broadcast text-2xl font-bold uppercase">
                      {stats.highestSoldPlayer.name} —{' '}
                      <span className="text-[#F3D578]">
                        {formatPoints(stats.highestSoldPlayer.soldPrice)} pts
                      </span>{' '}
                      ({stats.highestSoldPlayer.team?.name})
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {auctionState.phase === 'COMPLETED' && (
            <motion.div
              key="phase-completed"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="w-full max-w-6xl space-y-6"
            >
              <div className="text-center space-y-2">
                <div className="inline-block border border-emerald-400/40 bg-emerald-500/10 px-4 py-1 text-xs font-bold uppercase tracking-[0.35em] text-emerald-300">
                  Official Conclusion
                </div>
                <h2 className="font-broadcast text-5xl font-bold uppercase tracking-wider text-[#F8F6F0]">
                  Auction Completed
                </h2>
                <p className="text-sm uppercase tracking-[0.25em] text-slate-400">
                  {stats.soldCount} Players Acquired • {formatPoints(stats.totalAuctionAmount)} Total Points Spent
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {teams.map((t) => (
                  <div
                    key={t.id}
                    className="border bg-[#0E141F]/95 p-4 space-y-2"
                    style={{ borderColor: `${t.color}55` }}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <TeamBadge team={t} size="sm" />
                        <div>
                          <div className="font-broadcast text-xl font-bold uppercase">{t.name}</div>
                          <div className="text-xs text-slate-400">{t.players.length} Players</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] uppercase text-slate-400">Remaining</div>
                        <div className="font-broadcast text-xl font-bold tabular-nums text-[#F3D578]">
                          {formatPoints(t.remainingBudget)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* LIVE PHASE */}
          {auctionState.phase === 'LIVE' && auctionState.stage === 'IDLE' && (
            <motion.div
              key="stage-idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full max-w-5xl border border-[#D4AF37]/25 bg-[#0D131D]/90 p-10 text-center space-y-6 gold-shimmer-border"
            >
              <div className="text-xs font-bold uppercase tracking-[0.35em] text-[#D4AF37]">
                {auctionState.isReauction
                  ? `Re-Auction Round ${auctionState.roundNumber}`
                  : `Main Auction Round`}
              </div>
              <h2 className="font-broadcast text-5xl md:text-6xl font-bold uppercase tracking-wider">
                Awaiting Next Player Draw
              </h2>
              <p className="text-base text-slate-300">
                <span className="font-bold text-[#F3D578] tabular-nums">
                  {stats.eligibleInRoundCount}
                </span>{' '}
                eligible players remaining in the draw pool.
              </p>

              {recentDraws.length > 0 && (
                <div className="border-t border-slate-800/80 pt-5">
                  <div className="mb-3 text-[11px] uppercase tracking-[0.25em] text-slate-400">
                    Recent Drawn Serials
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {recentDraws.map((d) => (
                      <div
                        key={d.id}
                        className="border border-slate-700/80 bg-[#121926] px-3 py-1.5 text-xs"
                      >
                        <span className="font-mono font-bold text-[#F3D578]">#{d.serialNumber}</span>{' '}
                        <span className="text-slate-300">{d.player.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* FULL-SCREEN ANIMATED RANDOM NUMBER GENERATOR */}
          {auctionState.phase === 'LIVE' && auctionState.stage === 'RANDOMIZING' && (
            <motion.div
              key="stage-rng"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.04 }}
              transition={{ duration: 0.35 }}
              className="flex w-full max-w-4xl flex-col items-center justify-center text-center space-y-6"
            >
              <div className="text-sm font-bold uppercase tracking-[0.4em] text-[#D4AF37]">
                {rngLocked ? 'Serial Number Locked' : 'Selecting Next Player'}
              </div>

              <motion.div
                animate={
                  rngLocked
                    ? {
                        scale: [1, 1.08, 1],
                        borderColor: ['rgba(212,175,55,0.4)', 'rgba(243,213,120,1)', 'rgba(212,175,55,0.9)'],
                      }
                    : { scale: 1 }
                }
                transition={{ duration: 0.4 }}
                className={`relative flex h-64 w-full max-w-xl items-center justify-center border-2 bg-gradient-to-b from-[#131B29] to-[#0A0F18] shadow-2xl ${
                  rngLocked
                    ? 'border-[#F3D578] shadow-[0_0_70px_-15px_rgba(212,175,55,0.6)]'
                    : 'border-[#D4AF37]/40'
                }`}
              >
                <div className="absolute top-3 left-4 text-xs font-mono uppercase tracking-widest text-slate-400">
                  SERIAL NO.
                </div>
                <div className="absolute top-3 right-4 text-xs font-mono uppercase tracking-widest text-[#D4AF37]">
                  POOL: {stats.eligibleInRoundCount + 1}
                </div>
                <div
                  className={`font-broadcast text-[130px] leading-none font-bold tabular-nums tracking-wider ${
                    rngLocked ? 'text-[#F3D578]' : 'text-[#F8F6F0]'
                  }`}
                >
                  #{rngNumber ?? auctionState.rngTargetSerial ?? '---'}
                </div>
              </motion.div>

              <p className="text-sm uppercase tracking-[0.3em] text-slate-400">
                {rngLocked
                  ? 'Revealing Player Profile...'
                  : 'Randomizing From Eligible Tournament Registry'}
              </p>
            </motion.div>
          )}

          {/* PLAYER REVEAL / SOLD / UNSOLD */}
          {auctionState.phase === 'LIVE' &&
            (auctionState.stage === 'PLAYER_REVEAL' ||
              auctionState.stage === 'SOLD' ||
              auctionState.stage === 'UNSOLD') &&
            currentPlayer && (
              <motion.div
                key={`player-${currentPlayer.id}-${auctionState.stage === 'PLAYER_REVEAL' ? 'reveal' : 'outcome'}`}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.4 }}
                className="relative w-full max-w-6xl border border-[#D4AF37]/30 bg-gradient-to-br from-[#101723] via-[#0C111A] to-[#080B10] shadow-2xl gold-shimmer-border"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 min-h-[460px]">
                  {/* LEFT: Large Prominent Player Photograph */}
                  <div className="relative md:col-span-5 border-b md:border-b-0 md:border-r border-[#D4AF37]/20 bg-[#0A0E16]">
                    <PlayerAvatar
                      photoUrl={currentPlayer.photoUrl}
                      name={currentPlayer.name}
                      size="broadcast"
                      className="h-[340px] md:h-[480px] border-none"
                    />
                    <div className="absolute top-4 left-4 flex items-center gap-2">
                      <span className="bg-[#080B10]/90 border border-[#D4AF37]/50 px-3.5 py-1.5 font-broadcast text-2xl font-bold tabular-nums text-[#F3D578]">
                        #{currentPlayer.serialNumber}
                      </span>
                      <span className="bg-[#080B10]/90 border border-slate-700 px-3 py-1.5 font-mono text-sm font-semibold text-slate-200">
                        {currentPlayer.formNumber}
                      </span>
                    </div>

                    {/* SOLD / UNSOLD CINEMATIC STAMP OVERLAY */}
                    {auctionState.stage === 'SOLD' && (
                      <motion.div
                        initial={{ scale: 2.3, opacity: 0, rotate: -18 }}
                        animate={{ scale: 1, opacity: 1, rotate: -9 }}
                        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                        className="pointer-events-none absolute bottom-6 right-5 z-20 border-4 border-emerald-400 bg-[#071A12]/92 px-7 py-2.5 shadow-[0_0_50px_rgba(16,185,129,0.5)]"
                      >
                        <div className="font-broadcast text-4xl md:text-5xl font-bold uppercase tracking-[0.25em] text-emerald-400">
                          SOLD
                        </div>
                      </motion.div>
                    )}

                    {auctionState.stage === 'UNSOLD' && (
                      <motion.div
                        initial={{ scale: 2.3, opacity: 0, rotate: -18 }}
                        animate={{ scale: 1, opacity: 1, rotate: -9 }}
                        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                        className="pointer-events-none absolute bottom-6 right-5 z-20 border-4 border-rose-500 bg-[#1B090D]/92 px-7 py-2.5 shadow-[0_0_50px_rgba(244,63,94,0.45)]"
                      >
                        <div className="font-broadcast text-4xl md:text-5xl font-bold uppercase tracking-[0.22em] text-rose-400">
                          UNSOLD
                        </div>
                      </motion.div>
                    )}
                  </div>

                  {/* RIGHT: Player Details, Live Bid & Current Bidding Team */}
                  <div className="md:col-span-7 min-w-0 flex flex-col justify-between p-6 md:p-10 space-y-6">
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.22em] text-[#F3D578]">
                          {currentPlayer.role}
                        </span>
                        <span className="border border-slate-700 bg-slate-800/70 px-3 py-1 text-xs font-medium text-slate-200">
                          Fitness: <span className="font-semibold text-white">{currentPlayer.fitness}</span>
                        </span>
                      </div>

                      <h2 className="font-broadcast text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-bold uppercase tracking-wide leading-[0.98] text-[#F8F6F0] break-words">
                        {currentPlayer.name}
                      </h2>
                    </div>

                    {/* Live Bid Display Box */}
                    <div className="border border-[#D4AF37]/30 bg-[#090D14]/90 p-5 md:p-6 space-y-4">
                      <div className="flex flex-wrap items-end justify-between gap-4">
                        <div>
                          <div className="text-xs font-bold uppercase tracking-[0.28em] text-slate-400">
                            {auctionState.stage === 'SOLD'
                              ? 'Final Sold Price'
                              : auctionState.stage === 'UNSOLD'
                              ? 'Auction Outcome'
                              : 'Current Auction Bid'}
                          </div>
                          <div className="font-broadcast text-6xl md:text-7xl font-bold leading-none text-[#F3D578] mt-1">
                            {auctionState.stage === 'UNSOLD' ? (
                              <span className="text-rose-400">UNSOLD</span>
                            ) : (
                              <>
                                <AnimatedNumber
                                  value={
                                    auctionState.stage === 'SOLD'
                                      ? currentPlayer.soldPrice ?? auctionState.currentBid
                                      : auctionState.currentBid
                                  }
                                />{' '}
                                <span className="text-2xl uppercase tracking-widest text-[#D4AF37]">
                                  PTS
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {auctionState.stage === 'SOLD' && soldTeam && (
                          <div className="text-right">
                            <div className="text-[11px] uppercase tracking-[0.2em] text-slate-400">
                              Updated Remaining Purse
                            </div>
                            <div className="font-broadcast text-3xl font-bold tabular-nums text-emerald-400">
                              {formatPoints(soldTeam.remainingBudget)} PTS
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Bidding / Purchasing Team Strip */}
                      {auctionState.stage !== 'UNSOLD' && (
                        <div className="border-t border-slate-800/90 pt-4">
                          {(auctionState.stage === 'SOLD' ? soldTeam : currentTeam) ? (
                            (() => {
                              const activeTeam = (auctionState.stage === 'SOLD'
                                ? soldTeam
                                : currentTeam)!;
                              return (
                                <div className="flex items-center justify-between gap-4">
                                  <div className="flex items-center gap-3.5">
                                    <TeamBadge team={activeTeam} size="md" />
                                    <div>
                                      <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-slate-400">
                                        {auctionState.stage === 'SOLD'
                                          ? 'Purchased By'
                                          : 'Current Highest Bidder'}
                                      </div>
                                      <div
                                        className="font-broadcast text-2xl md:text-3xl font-bold uppercase tracking-wide"
                                        style={{ color: activeTeam.color }}
                                      >
                                        {activeTeam.name}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="text-right hidden sm:block">
                                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                                      Available Purse
                                    </div>
                                    <div className="font-broadcast text-xl font-bold tabular-nums text-slate-200">
                                      {formatPoints(activeTeam.remainingBudget)}
                                    </div>
                                  </div>
                                </div>
                              );
                            })()
                          ) : (
                            <div className="text-sm uppercase tracking-[0.25em] text-slate-400">
                              Awaiting Opening Team Bid...
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
        </AnimatePresence>
      </main>

      {/* Bottom Broadcast Team Ticker */}
      <footer className="border-t border-[#D4AF37]/20 bg-[#080B10]/95 px-6 py-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {teams.map((team) => {
            const health = getBudgetHealth(team.remainingBudget, team.startingBudget);
            const isCurrentBidder =
              auctionState.stage === 'PLAYER_REVEAL' &&
              auctionState.currentBiddingTeamId === team.id;

            return (
              <div
                key={team.id}
                className={`flex items-center justify-between gap-2 border px-3 py-2 transition-colors ${
                  isCurrentBidder
                    ? 'bg-[#171E2C] border-[#D4AF37]'
                    : 'bg-[#0D121B] border-slate-800/90'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <TeamBadge team={team} size="sm" />
                  <div className="min-w-0">
                    <div className="truncate font-broadcast text-sm font-bold uppercase tracking-wide text-[#F8F6F0]">
                      {team.shortCode} • {team.players.length}P
                    </div>
                    <div className="truncate text-[10px] text-slate-400">{team.name}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`font-broadcast text-base font-bold tabular-nums ${health.textClass}`}>
                    {formatPoints(team.remainingBudget)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </footer>
    </div>
  );
}
