export const PLAYER_CATEGORIES = ['GOLD', 'SILVER', 'BRONZE', 'MENTOR'] as const;
export type PlayerCategory = (typeof PLAYER_CATEGORIES)[number];

export const CRICKET_ROLES = [
  'BATSMAN',
  'BOWLER',
  'ALL_ROUNDER',
  'WICKETKEEPER',
] as const;
export type CricketRole = (typeof CRICKET_ROLES)[number];

export const PLAYER_STATUSES = [
  'AVAILABLE',
  'IN_AUCTION',
  'SOLD',
  'UNSOLD',
] as const;
export type PlayerStatus = (typeof PLAYER_STATUSES)[number];

export const AUCTION_STATUSES = [
  'NOT_STARTED',
  'LIVE',
  'PAUSED',
  'COMPLETED',
] as const;
export type AuctionStatus = (typeof AUCTION_STATUSES)[number];

export const CATEGORY_DEFAULTS: Record<
  PlayerCategory,
  { name: string; defaultBasePrice: number; colorHex: string; sortOrder: number; description: string }
> = {
  GOLD: {
    name: 'Gold Players',
    defaultBasePrice: 150,
    colorHex: '#f59e0b',
    sortOrder: 1,
    description: 'Premium category marquee players',
  },
  SILVER: {
    name: 'Silver Players',
    defaultBasePrice: 100,
    colorHex: '#94a3b8',
    sortOrder: 2,
    description: 'Intermediate category key players',
  },
  BRONZE: {
    name: 'Bronze Players',
    defaultBasePrice: 50,
    colorHex: '#d97706',
    sortOrder: 3,
    description: 'Standard category squad players',
  },
  MENTOR: {
    name: 'Mentor',
    defaultBasePrice: 100,
    colorHex: '#a855f7',
    sortOrder: 4,
    description: 'One mentor required per team',
  },
};
