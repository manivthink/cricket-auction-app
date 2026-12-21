export type PlayerCategory = string;
export type CricketRole = 'BATSMAN' | 'BOWLER' | 'ALL_ROUNDER' | 'WICKETKEEPER';
export type PlayerStatus = 'AVAILABLE' | 'IN_AUCTION' | 'SOLD' | 'UNSOLD';
export type AuctionStatus = 'NOT_STARTED' | 'LIVE' | 'PAUSED' | 'COMPLETED';

export interface PlayerCategoryConfig {
  id: string;
  code: string;
  name: string;
  description: string | null;
  defaultBasePrice: number;
  colorHex: string;
  sortOrder: number;
}

export interface Player {
  id: string;
  playerCode: string;
  employeeId: string;
  name: string;
  photoUrl: string | null;
  category: PlayerCategory;
  role: CricketRole;
  battingStyle: string | null;
  bowlingStyle: string | null;
  basePrice: number;
  status: PlayerStatus;
  soldPrice: number | null;
  teamId: string | null;
  team?: {
    id: string;
    name: string;
    teamCode: string;
    primaryColor: string;
  } | null;
}

export interface TeamMember {
  id: string;
  teamId: string;
  playerId: string | null;
  memberName: string;
  employeeId: string | null;
  photoUrl: string | null;
  memberType: 'CAPTAIN' | 'PLAYER';
  category: 'CAPTAIN' | PlayerCategory;
  cricketRole: string | null;
  purchasePrice: number;
}

export interface Team {
  id: string;
  teamCode: string;
  name: string;
  logoUrl: string | null;
  primaryColor: string;
  captainName: string;
  captainEmployeeId: string | null;
  captainPhotoUrl: string | null;
  initialBudget: number;
  remainingBudget: number;
  totalSpent: number;
  totalMembers: number;
  purchasedCount: number;
  requiredSize: number;
  completionPercent: number;
  categoryCounts: Record<string, number>;
  categoryRequired: Record<string, number>;
  isSquadComplete: boolean;
  reserveRequired?: number;
  maxAllowedBid?: number;
  canBid?: boolean;
  ineligibleReason?: string | null;
  members: TeamMember[];
}

export interface AuctionBid {
  id: string;
  bidAmount: number;
  sequenceNo: number;
  isUndone?: boolean;
  createdAt: string;
  team: {
    id: string;
    name: string;
    teamCode: string;
    logoUrl: string | null;
    primaryColor: string;
  };
  player?: {
    id: string;
    name: string;
    playerCode: string;
    category: PlayerCategory;
  };
}

export interface AuctionResult {
  id: string;
  playerId: string;
  winningTeamId: string | null;
  basePrice: number;
  finalPrice: number | null;
  status: 'SOLD' | 'UNSOLD' | 'REVERTED';
  operatorName: string;
  auctionedAt: string;
  player: Player;
  winningTeam: {
    id: string;
    name: string;
    teamCode: string;
    logoUrl: string | null;
    primaryColor: string;
  } | null;
  bids?: AuctionBid[];
}

export interface TeamComposition {
  id: string;
  totalTeamSize: number;
  captainCount: number;
  mentorCount: number;
  goldCount: number;
  silverCount: number;
  bronzeCount: number;
  categoryQuotas?: Record<string, number>;
  isLocked: boolean;
}

export interface AuctionSettings {
  id: string;
  tournamentName: string;
  defaultBudget: number;
  minBidIncrement: number;
  maxBudget: number;
  quickIncrements: number[];
  categorySequence: PlayerCategory[];
  allowUnsoldReauction: boolean;
}

export interface CategoryProgress {
  category: PlayerCategory;
  total: number;
  available: number;
  sold: number;
  unsold: number;
  inAuction: number;
}

export interface AuctionMetrics {
  totalPlayers: number;
  totalTeams: number;
  totalCaptains: number;
  playersSold: number;
  playersAvailable: number;
  playersUnsold: number;
  totalAuctionBudget: number;
  totalSpentBudget: number;
  auctionProgressPercent: number;
}

export interface AuctionState {
  session: {
    id: string;
    tournamentName: string;
    status: AuctionStatus;
    biddingActive: boolean;
    currentHighestBid: number | null;
    currentHighestTeamId: string | null;
    currentHighestTeam: {
      id: string;
      teamCode: string;
      name: string;
      logoUrl: string | null;
      primaryColor: string;
      captainName: string;
      remainingBudget: number;
    } | null;
    lastEventType: string | null;
    lastEventPayload: any;
    startedAt: string | null;
    completedAt: string | null;
  };
  currentPlayer: Player | null;
  currentBids: AuctionBid[];
  teams: Team[];
  recentResults: AuctionResult[];
  upcomingPlayers: Player[];
  categories?: PlayerCategoryConfig[];
  categoryProgress: CategoryProgress[];
  settings?: AuctionSettings;
  composition: TeamComposition;
  metrics: AuctionMetrics;
}
