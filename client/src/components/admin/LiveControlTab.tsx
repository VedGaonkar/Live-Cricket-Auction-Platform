import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Dices,
  Keyboard,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { PlayerAvatar } from '../PlayerAvatar';
import { TeamBadge } from '../TeamBadge';
import { apiPost } from '../../lib/api';
import { formatPoints, getBudgetHealth } from '../../lib/format';
import type { AuctionPhase, AuctionSnapshot } from '../../types';

interface Props {
  snapshot: AuctionSnapshot;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const PHASES: Array<{ value: AuctionPhase; label: string }> = [
  { value: 'WELCOME', label: 'Welcome' },
  { value: 'STARTING', label: 'Starting Soon' },
  { value: 'LIVE', label: 'Live Stage' },
  { value: 'BREAK', label: 'Break' },
  { value: 'COMPLETED', label: 'Completed' },
];

export function LiveControlTab({ snapshot, onNotify }: Props) {
  const { auctionState, teams, players, settings, stats, transactions } = snapshot;

  const [manualBidInput, setManualBidInput] = useState<string>('0');
  const [manualPlayerId, setManualPlayerId] = useState<string>('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmSoldOpen, setConfirmSoldOpen] = useState(false);
  const [confirmUnsoldOpen, setConfirmUnsoldOpen] = useState(false);
  const [confirmUndoOpen, setConfirmUndoOpen] = useState(false);

  const optimisticBidRef = useRef<number>(auctionState.currentBid ?? 0);
  const bidQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const serverBid = auctionState.currentBid ?? 0;
    optimisticBidRef.current = serverBid;
    setManualBidInput(String(serverBid));
  }, [auctionState.currentBid, auctionState.currentPlayerId]);

  const currentPlayer = auctionState.currentPlayer;
  const selectedTeam = auctionState.currentBiddingTeam;
  const parsedBid = Math.max(0, Math.trunc(Number(manualBidInput) || 0));

  const selectablePlayers = players.filter((p) => p.status !== 'SOLD');
  const latestActiveSale = transactions.find((tr) => tr.type === 'SALE' && !tr.isUndone);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    if (busyAction) return;
    setBusyAction(key);
    try {
      await fn();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePhaseChange = (phase: AuctionPhase) =>
    runAction(`phase-${phase}`, async () => {
      await apiPost('/api/auction/phase', { phase });
      onNotify('success', `Display switched to ${phase}`);
    });

  const handleTogglePause = () =>
    runAction('pause', async () => {
      await apiPost('/api/auction/pause', { isPaused: !auctionState.isPaused });
      onNotify('success', auctionState.isPaused ? 'Auction resumed' : 'Auction paused');
    });

  const handleStartRandomizer = () =>
    runAction('rng', async () => {
      await apiPost('/api/auction/randomizer/start', {});
    });

  const handleManualSelect = () => {
    const id = Number(manualPlayerId);
    if (!id) return;
    void runAction('manual-select', async () => {
      await apiPost('/api/auction/select-player', { playerId: id });
      setManualPlayerId('');
    });
  };

  const adjustBid = (newBid: number, teamId?: number | null) => {
    const clamped = Math.max(0, Math.trunc(newBid));
    optimisticBidRef.current = clamped;
    setManualBidInput(String(clamped));
    bidQueueRef.current = bidQueueRef.current
      .then(async () => {
        await apiPost('/api/auction/bid', {
          currentBid: clamped,
          ...(teamId !== undefined ? { currentBiddingTeamId: teamId } : {}),
        });
      })
      .catch((err) => {
        onNotify('error', err instanceof Error ? err.message : 'Bid update failed');
      });
  };

  const incrementBid = (delta: number) => {
    adjustBid(optimisticBidRef.current + delta);
  };

  const handleConfirmSold = () =>
    runAction('sold', async () => {
      if (!currentPlayer || !selectedTeam) return;
      await apiPost('/api/auction/sold', {
        playerId: currentPlayer.id,
        teamId: selectedTeam.id,
        amount: parsedBid,
      });
      setConfirmSoldOpen(false);
      onNotify(
        'success',
        `SOLD: ${currentPlayer.name} to ${selectedTeam.name} for ${formatPoints(parsedBid)} pts`
      );
    });

  const handleConfirmUnsold = () =>
    runAction('unsold', async () => {
      if (!currentPlayer) return;
      await apiPost('/api/auction/unsold', { playerId: currentPlayer.id });
      setConfirmUnsoldOpen(false);
      onNotify('success', `${currentPlayer.name} marked UNSOLD`);
    });

  const handleNextPlayer = () =>
    runAction('next', async () => {
      await apiPost('/api/auction/next', {});
    });

  const handleUndoLastSale = () =>
    runAction('undo', async () => {
      await apiPost('/api/auction/undo', {});
      setConfirmUndoOpen(false);
      onNotify('success', 'Last sale undone and team budget restored.');
    });

  const handleStartReauction = () =>
    runAction('reauction', async () => {
      await apiPost('/api/auction/reauction/start', {});
      onNotify('success', 'Re-auction round started for unsold players.');
    });

  // Keyboard shortcuts for fast auctioneer operation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (confirmSoldOpen || confirmUnsoldOpen || confirmUndoOpen) {
        if (e.key === 'Escape') {
          setConfirmSoldOpen(false);
          setConfirmUnsoldOpen(false);
          setConfirmUndoOpen(false);
        }
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        if (
          !auctionState.isPaused &&
          auctionState.stage !== 'RANDOMIZING' &&
          stats.eligibleInRoundCount > 0
        ) {
          e.preventDefault();
          void handleStartRandomizer();
        }
      } else if (e.key === 'n' || e.key === 'N') {
        if (auctionState.stage === 'SOLD' || auctionState.stage === 'UNSOLD') {
          e.preventDefault();
          void handleNextPlayer();
        }
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        void handleTogglePause();
      } else if (e.key >= '1' && e.key <= '6') {
        if (auctionState.stage === 'PLAYER_REVEAL') {
          const team = teams[Number(e.key) - 1];
          if (team) {
            e.preventDefault();
            void adjustBid(auctionState.currentBid, team.id);
          }
        }
      } else if (e.key === 's' || e.key === 'S') {
        if (
          auctionState.stage === 'PLAYER_REVEAL' &&
          currentPlayer &&
          selectedTeam &&
          auctionState.currentBid > 0 &&
          auctionState.currentBid <= selectedTeam.remainingBudget
        ) {
          e.preventDefault();
          setConfirmSoldOpen(true);
        }
      } else if (e.key === 'u' || e.key === 'U') {
        if (auctionState.stage === 'PLAYER_REVEAL' && currentPlayer) {
          e.preventDefault();
          setConfirmUnsoldOpen(true);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const canConfirmSale =
    auctionState.stage === 'PLAYER_REVEAL' &&
    Boolean(currentPlayer) &&
    Boolean(selectedTeam) &&
    parsedBid > 0 &&
    (selectedTeam ? parsedBid <= selectedTeam.remainingBudget : false);

  const budgetExceeded =
    Boolean(selectedTeam) && parsedBid > (selectedTeam?.remainingBudget ?? 0);

  return (
    <div className="space-y-6">
      {/* Top Statistics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="border border-slate-800 bg-[#0D131D] p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Registered</div>
          <div className="font-broadcast text-2xl font-bold tabular-nums">{stats.totalPlayers}</div>
        </div>
        <div className="border border-slate-800 bg-[#0D131D] p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Sold</div>
          <div className="font-broadcast text-2xl font-bold tabular-nums text-emerald-400">
            {stats.soldCount}
          </div>
        </div>
        <div className="border border-slate-800 bg-[#0D131D] p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Unsold</div>
          <div className="font-broadcast text-2xl font-bold tabular-nums text-rose-400">
            {stats.unsoldCount}
          </div>
        </div>
        <div className="border border-slate-800 bg-[#0D131D] p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Remaining Pool</div>
          <div className="font-broadcast text-2xl font-bold tabular-nums text-[#F3D578]">
            {stats.eligibleInRoundCount}
          </div>
        </div>
        <div className="border border-slate-800 bg-[#0D131D] p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Total Spent</div>
          <div className="font-broadcast text-2xl font-bold tabular-nums">
            {formatPoints(stats.totalAuctionAmount)}
          </div>
        </div>
        <div className="border border-slate-800 bg-[#0D131D] p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Progress</div>
          <div className="font-broadcast text-2xl font-bold tabular-nums text-sky-400">
            {stats.progressPercent}%
          </div>
        </div>
        <div className="border border-slate-800 bg-[#0D131D] p-3 col-span-2 sm:col-span-4 lg:col-span-1">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Award className="h-3 w-3 text-[#D4AF37]" /> Highest Sold
          </div>
          <div className="truncate font-broadcast text-lg font-bold text-[#F3D578]">
            {stats.highestSoldPlayer
              ? `${stats.highestSoldPlayer.name} (${formatPoints(stats.highestSoldPlayer.soldPrice)})`
              : '—'}
          </div>
        </div>
      </div>

      {/* Display Screen Mode + Pause + Round Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-slate-800 bg-[#0D131D] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-bold uppercase tracking-wider text-slate-400">
            Public Screen:
          </span>
          {PHASES.map((p) => (
            <button
              key={p.value}
              type="button"
              disabled={busyAction !== null}
              onClick={() => handlePhaseChange(p.value)}
              className={`border px-3 py-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                auctionState.phase === p.value
                  ? 'border-[#D4AF37] bg-[#D4AF37] text-black'
                  : 'border-slate-700 bg-[#121926] text-slate-300 hover:border-[#D4AF37]/50'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleTogglePause}
            className={`inline-flex items-center gap-1.5 border px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer ${
              auctionState.isPaused
                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                : 'border-amber-500/50 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            {auctionState.isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {auctionState.isPaused ? 'Resume Auction' : 'Pause Auction'}
          </button>

          {stats.unsoldCount > 0 && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleStartReauction}
              className="inline-flex items-center gap-1.5 border border-sky-500/50 bg-sky-500/15 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-sky-300 hover:bg-sky-500/25 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Start Re-Auction ({stats.unsoldCount} Unsold)
            </button>
          )}

          {latestActiveSale && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setConfirmUndoOpen(true)}
              className="inline-flex items-center gap-1.5 border border-rose-500/40 bg-rose-500/10 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Undo Last Sale
            </button>
          )}
        </div>
      </div>

      {/* Main Two-Column Control Room */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* LEFT 7 COLS: Active Podium & Bidding Controls */}
        <div className="xl:col-span-7 space-y-5">
          {/* Draw / Selection Controls */}
          <div className="border border-[#D4AF37]/30 bg-[#0D131D] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#D4AF37]">
                  {auctionState.isReauction
                    ? `Re-Auction Round ${auctionState.roundNumber}`
                    : `Main Round ${auctionState.roundNumber}`}{' '}
                  • Stage: {auctionState.stage}
                </div>
                <h2 className="font-broadcast text-2xl font-bold uppercase tracking-wide">
                  Player Selection & Draw
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(auctionState.stage === 'SOLD' || auctionState.stage === 'UNSOLD') && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleNextPlayer}
                    className="inline-flex items-center gap-2 bg-emerald-500 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black hover:bg-emerald-400 cursor-pointer"
                  >
                    <SkipForward className="h-4 w-4" />
                    Proceed to Next Player
                  </button>
                )}

                <button
                  type="button"
                  disabled={
                    busyAction !== null ||
                    auctionState.isPaused ||
                    auctionState.stage === 'RANDOMIZING' ||
                    stats.eligibleInRoundCount === 0
                  }
                  onClick={handleStartRandomizer}
                  className="inline-flex items-center gap-2 bg-[#D4AF37] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-black hover:bg-[#F3D578] disabled:opacity-40 cursor-pointer"
                >
                  <Dices className="h-4 w-4" />
                  {auctionState.stage === 'RANDOMIZING'
                    ? 'Drawing Serial...'
                    : `Start Randomizer (${stats.eligibleInRoundCount} Left)`}
                </button>
              </div>
            </div>

            {/* Manual Override Select */}
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-4">
              <select
                value={manualPlayerId}
                onChange={(e) => setManualPlayerId(e.target.value)}
                className="flex-1 min-w-[220px] border border-slate-700 bg-[#080B10] px-3 py-2 text-xs text-slate-200 focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="">-- Manually select an Available / Unsold player --</option>
                {selectablePlayers.map((p) => (
                  <option key={p.id} value={p.id}>
                    #{p.serialNumber} ({p.formNumber}) — {p.name} [{p.role}] ({p.status})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!manualPlayerId || busyAction !== null || auctionState.isPaused}
                onClick={handleManualSelect}
                className="inline-flex items-center gap-1.5 border border-slate-600 bg-[#141B27] px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#D4AF37] disabled:opacity-40 cursor-pointer"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Select Manually
              </button>
            </div>
          </div>

          {/* Active Player & Live Bid Controller */}
          {currentPlayer ? (
            <div className="border border-[#D4AF37]/30 bg-[#0D131D] p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div className="flex items-center gap-4">
                  <PlayerAvatar photoUrl={currentPlayer.photoUrl} name={currentPlayer.name} size="lg" />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-2 py-0.5 font-mono text-xs font-bold text-[#F3D578]">
                        #{currentPlayer.serialNumber}
                      </span>
                      <span className="font-mono text-xs text-slate-400">
                        {currentPlayer.formNumber}
                      </span>
                      <span className="border border-slate-700 px-2 py-0.5 text-[11px] uppercase text-slate-300">
                        {currentPlayer.role}
                      </span>
                    </div>
                    <h3 className="mt-1 font-broadcast text-3xl font-bold uppercase tracking-wide">
                      {currentPlayer.name}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Fitness: <span className="text-slate-200">{currentPlayer.fitness}</span>
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Current Bid
                  </div>
                  <div className="font-broadcast text-4xl font-bold tabular-nums text-[#F3D578]">
                    {formatPoints(auctionState.currentBid)} pts
                  </div>
                  <div className="text-xs text-slate-300">
                    {selectedTeam ? `Team: ${selectedTeam.name}` : 'No team selected'}
                  </div>
                </div>
              </div>

              {auctionState.stage === 'PLAYER_REVEAL' && (
                <>
                  {/* Bid Input & Quick Increments */}
                  <div className="space-y-3">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Live Bid Amount (Points)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step={10}
                        value={manualBidInput}
                        onChange={(e) => setManualBidInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            void adjustBid(parsedBid);
                          }
                        }}
                        className="w-40 border border-slate-700 bg-[#080B10] px-3 py-2 font-broadcast text-2xl font-bold tabular-nums text-[#F3D578] focus:border-[#D4AF37] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => adjustBid(parsedBid)}
                        className="border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#F3D578] hover:bg-[#D4AF37] hover:text-black cursor-pointer"
                      >
                        Set Bid
                      </button>

                      {/* Decrement buttons */}
                      <button
                        type="button"
                        onClick={() => incrementBid(-50)}
                        className="border border-slate-700 bg-[#121926] px-3 py-2.5 text-xs font-bold text-slate-300 hover:border-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        -50
                      </button>
                      <button
                        type="button"
                        onClick={() => incrementBid(-100)}
                        className="border border-slate-700 bg-[#121926] px-3 py-2.5 text-xs font-bold text-slate-300 hover:border-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        -100
                      </button>
                    </div>

                    {/* Customizable Quick Bid Increments */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 mr-1">
                        Quick Bid:
                      </span>
                      {settings.quickBidIncrements.map((inc) => (
                        <button
                          key={inc}
                          type="button"
                          onClick={() => incrementBid(inc)}
                          className="border border-[#D4AF37]/40 bg-[#141B27] px-3.5 py-2 font-broadcast text-base font-bold text-[#F3D578] hover:bg-[#D4AF37] hover:text-black cursor-pointer"
                        >
                          +{inc}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Select Current Bidding / Purchasing Team */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Select Bidding / Purchasing Team (Keys 1–6)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {teams.map((t, index) => {
                        const isSelected = auctionState.currentBiddingTeamId === t.id;
                        const overBudget = parsedBid > t.remainingBudget;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => adjustBid(parsedBid, t.id)}
                            className={`flex items-center justify-between gap-2 border p-2.5 text-left transition-all cursor-pointer ${
                              isSelected
                                ? 'border-[#D4AF37] bg-[#1A2232] ring-1 ring-[#D4AF37]'
                                : 'border-slate-800 bg-[#090D14] hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <TeamBadge team={t} size="sm" />
                              <div className="min-w-0">
                                <div className="truncate font-broadcast text-sm font-bold uppercase">
                                  {index + 1}. {t.name}
                                </div>
                                <div
                                  className={`text-[11px] font-semibold tabular-nums ${
                                    overBudget ? 'text-rose-400' : 'text-emerald-400'
                                  }`}
                                >
                                  Purse: {formatPoints(t.remainingBudget)}
                                </div>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {budgetExceeded && selectedTeam && (
                    <div className="flex items-center gap-2 border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>
                        Bid ({formatPoints(parsedBid)}) exceeds {selectedTeam.name}&apos;s remaining budget (
                        {formatPoints(selectedTeam.remainingBudget)}). Lower the bid or choose another team.
                      </span>
                    </div>
                  )}

                  {/* Final Sale / Unsold Actions */}
                  <div className="flex flex-wrap items-center gap-3 border-t border-slate-800 pt-4">
                    <button
                      type="button"
                      disabled={!canConfirmSale || busyAction !== null}
                      onClick={() => setConfirmSoldOpen(true)}
                      className="flex-1 inline-flex items-center justify-center gap-2 bg-emerald-500 px-6 py-3 font-broadcast text-xl font-bold uppercase tracking-wider text-black hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      Mark Player SOLD
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setConfirmUnsoldOpen(true)}
                      className="inline-flex items-center justify-center gap-2 border border-rose-500/50 bg-rose-500/15 px-6 py-3 font-broadcast text-xl font-bold uppercase tracking-wider text-rose-300 hover:bg-rose-500/25 disabled:opacity-40 cursor-pointer"
                    >
                      <XCircle className="h-5 w-5" />
                      Mark UNSOLD
                    </button>
                  </div>
                </>
              )}

              {(auctionState.stage === 'SOLD' || auctionState.stage === 'UNSOLD') && (
                <div className="flex flex-wrap items-center justify-between gap-4 border border-slate-800 bg-[#090D14] p-4">
                  <div className="text-sm text-slate-300">
                    {auctionState.stage === 'SOLD'
                      ? `Sale finalized! The SOLD graphic is live on the public display.`
                      : `Player marked UNSOLD and moved to the re-auction pool.`}
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleNextPlayer}
                    className="inline-flex items-center gap-2 bg-[#D4AF37] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-black hover:bg-[#F3D578] cursor-pointer"
                  >
                    Proceed to Next Player
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="border border-slate-800 bg-[#0D131D] p-10 text-center space-y-3">
              <Dices className="mx-auto h-10 w-10 text-[#D4AF37]" />
              <h3 className="font-broadcast text-2xl font-bold uppercase tracking-wide">
                Stage Ready for Next Draw
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Click <strong>Start Randomizer</strong> above (or press <kbd className="border border-slate-700 px-1.5 py-0.5 text-slate-200">R</kbd>) to randomly select the next eligible player, or pick a player manually.
              </p>
            </div>
          )}

          {/* Keyboard Shortcuts Reference */}
          <div className="flex flex-wrap items-center gap-3 border border-slate-800/80 bg-[#0B1018] px-4 py-2.5 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-300">
              <Keyboard className="h-3.5 w-3.5 text-[#D4AF37]" /> Shortcuts:
            </span>
            <span><kbd className="border border-slate-700 px-1 text-slate-200">R</kbd> Draw</span>
            <span><kbd className="border border-slate-700 px-1 text-slate-200">1-6</kbd> Team</span>
            <span><kbd className="border border-slate-700 px-1 text-slate-200">S</kbd> Sold</span>
            <span><kbd className="border border-slate-700 px-1 text-slate-200">U</kbd> Unsold</span>
            <span><kbd className="border border-slate-700 px-1 text-slate-200">N</kbd> Next</span>
            <span><kbd className="border border-slate-700 px-1 text-slate-200">P</kbd> Pause</span>
          </div>
        </div>

        {/* RIGHT 5 COLS: Live Team Budget Panel */}
        <div className="xl:col-span-5 space-y-4">
          <div className="border border-[#D4AF37]/25 bg-[#0D131D] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-broadcast text-xl font-bold uppercase tracking-wider">
                  Live 6-Team Budgets
                </h3>
                <p className="text-xs text-slate-400">
                  Combined Remaining: {formatPoints(stats.totalRemainingBudget)} /{' '}
                  {formatPoints(stats.totalInitialBudget)} pts
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {teams.map((team) => {
                const health = getBudgetHealth(team.remainingBudget, team.startingBudget);
                const isSelected = auctionState.currentBiddingTeamId === team.id;

                return (
                  <div
                    key={team.id}
                    className={`border p-3.5 transition-colors ${
                      isSelected
                        ? 'border-[#D4AF37] bg-[#151D2B]'
                        : 'border-slate-800 bg-[#090D14]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <TeamBadge team={team} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate font-broadcast text-lg font-bold uppercase">
                            {team.name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Squad: <span className="text-white font-semibold">{team.players.length}</span>{' '}
                            • Initial: {formatPoints(team.startingBudget)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`font-broadcast text-xl font-bold tabular-nums ${health.textClass}`}>
                          {formatPoints(team.remainingBudget)}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          Spent: {formatPoints(team.amountSpent)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal: SOLD */}
      {confirmSoldOpen && currentPlayer && selectedTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md border border-emerald-500/40 bg-[#0D131D] p-6 space-y-5 shadow-2xl">
            <h3 className="font-broadcast text-2xl font-bold uppercase tracking-wide text-emerald-400">
              Confirm Player Sale
            </h3>
            <div className="space-y-2 border border-slate-800 bg-[#080B10] p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-400">Player:</span>
                <span className="font-bold">
                  #{currentPlayer.serialNumber} {currentPlayer.name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Purchasing Team:</span>
                <span className="font-bold" style={{ color: selectedTeam.color }}>
                  {selectedTeam.name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Final Sold Price:</span>
                <span className="font-broadcast text-xl font-bold text-[#F3D578] tabular-nums">
                  {formatPoints(parsedBid)} pts
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-2">
                <span className="text-slate-400">Team Budget After Sale:</span>
                <span className="font-bold text-emerald-400 tabular-nums">
                  {formatPoints(selectedTeam.remainingBudget - parsedBid)} pts
                </span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={busyAction === 'sold'}
                onClick={() => setConfirmSoldOpen(false)}
                className="border border-slate-700 px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction === 'sold'}
                onClick={handleConfirmSold}
                className="bg-emerald-500 px-5 py-2 text-xs font-bold uppercase tracking-wider text-black hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'sold' ? 'Finalizing...' : 'Confirm SOLD'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: UNSOLD */}
      {confirmUnsoldOpen && currentPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md border border-rose-500/40 bg-[#0D131D] p-6 space-y-5 shadow-2xl">
            <h3 className="font-broadcast text-2xl font-bold uppercase tracking-wide text-rose-400">
              Confirm Mark UNSOLD
            </h3>
            <p className="text-sm text-slate-300">
              Mark <strong>#{currentPlayer.serialNumber} {currentPlayer.name}</strong> as UNSOLD? They will be placed in the re-auction pool.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmUnsoldOpen(false)}
                className="border border-slate-700 px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction === 'unsold'}
                onClick={handleConfirmUnsold}
                className="bg-rose-500 px-5 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-rose-400 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'unsold' ? 'Updating...' : 'Confirm UNSOLD'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: UNDO */}
      {confirmUndoOpen && latestActiveSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md border border-amber-500/40 bg-[#0D131D] p-6 space-y-5 shadow-2xl">
            <h3 className="font-broadcast text-2xl font-bold uppercase tracking-wide text-amber-300">
              Undo Last Sale
            </h3>
            <p className="text-sm text-slate-300">
              Undo sale of <strong>{latestActiveSale.player.name}</strong> to{' '}
              <strong>{latestActiveSale.team?.name}</strong> for{' '}
              <strong>{formatPoints(latestActiveSale.amount)} pts</strong>? The budget will be refunded automatically.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmUndoOpen(false)}
                className="border border-slate-700 px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction === 'undo'}
                onClick={handleUndoLastSale}
                className="bg-amber-400 px-5 py-2 text-xs font-bold uppercase tracking-wider text-black hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'undo' ? 'Undoing...' : 'Undo Sale'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
