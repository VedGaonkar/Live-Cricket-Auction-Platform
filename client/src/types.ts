export type AuctionPhase = 'WELCOME' | 'STARTING' | 'LIVE' | 'BREAK' | 'COMPLETED';
export type AuctionStage = 'IDLE' | 'RANDOMIZING' | 'PLAYER_REVEAL' | 'SOLD' | 'UNSOLD';
export type PlayerStatus = 'AVAILABLE' | 'SOLD' | 'UNSOLD';

export interface TournamentSettings {
  id: number;
  name: string;
  subtitle: string;
  logoUrl: string | null;
  rngDurationMs: number;
  quickBidIncrements: number[];
  soundEnabled: boolean;
  customRoles: string[];
}

export interface TeamSummary {
  id: number;
  slotNumber: number;
  name: string;
  shortCode: string;
  color: string;
  logoUrl: string | null;
}

export interface PlayerRecord {
  id: number;
  serialNumber: number;
  formNumber: string;
  name: string;
  role: string;
  fitness: string;
  photoUrl: string | null;
  status: PlayerStatus;
  soldPrice: number | null;
  teamId: number | null;
  team?: TeamSummary | null;
  wasDrawnInRound: boolean;
  drawOrder: number | null;
}

export interface TeamRecord {
  id: number;
  slotNumber: number;
  name: string;
  shortCode: string;
  logoUrl: string | null;
  color: string;
  ownerName: string;
  coOwnerName: string | null;
  startingBudget: number;
  amountSpent: number;
  remainingBudget: number;
  players: PlayerRecord[];
}

export interface AuctionTransactionRecord {
  id: number;
  type: 'SALE' | 'UNSOLD' | 'UNDO' | 'CORRECTION';
  playerId: number;
  player: {
    id: number;
    serialNumber: number;
    formNumber: string;
    name: string;
    role: string;
    photoUrl: string | null;
  };
  teamId: number | null;
  team: TeamSummary | null;
  amount: number;
  previousTeamId: number | null;
  previousAmount: number | null;
  roundNumber: number;
  note: string | null;
  isUndone: boolean;
  createdAt: string;
}

export interface DrawHistoryRecord {
  id: number;
  playerId: number;
  serialNumber: number;
  roundNumber: number;
  drawnAt: string;
  player: {
    id: number;
    serialNumber: number;
    formNumber: string;
    name: string;
    role: string;
    status: PlayerStatus;
    photoUrl: string | null;
  };
}

export interface AuctionStateRecord {
  id: number;
  phase: AuctionPhase;
  stage: AuctionStage;
  currentPlayerId: number | null;
  currentBid: number;
  currentBiddingTeamId: number | null;
  isPaused: boolean;
  roundNumber: number;
  isReauction: boolean;
  rngTargetSerial: number | null;
  rngStartedAt: string | null;
  rngDurationMs: number;
  lastSaleTeamId: number | null;
  lastSaleAmount: number | null;
  lastSalePlayerId: number | null;
  currentPlayer: PlayerRecord | null;
  currentBiddingTeam: TeamRecord | null;
  lastSaleTeam: TeamRecord | null;
  lastSalePlayer: PlayerRecord | null;
}

export interface AuctionStats {
  totalPlayers: number;
  soldCount: number;
  unsoldCount: number;
  availableCount: number;
  eligibleInRoundCount: number;
  completedInRoundCount: number;
  totalAuctionAmount: number;
  totalInitialBudget: number;
  totalRemainingBudget: number;
  progressPercent: number;
  highestSoldPlayer: PlayerRecord | null;
  highestBidLeaderboard: PlayerRecord[];
  eligibleSerials: number[];
}

export interface AuctionSnapshot {
  serverTime: number;
  settings: TournamentSettings;
  auctionState: AuctionStateRecord;
  teams: TeamRecord[];
  players: PlayerRecord[];
  transactions: AuctionTransactionRecord[];
  drawHistory: DrawHistoryRecord[];
  stats: AuctionStats;
}
