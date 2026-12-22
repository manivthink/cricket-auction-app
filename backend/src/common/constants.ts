export const PLAYER_CATEGORIES = [
  'RED',
  'WHITE',
  'YELLOW',
  'BLUE',
  'GREEN',
] as const;
export type PlayerCategory = (typeof PLAYER_CATEGORIES)[number];

export const LEGACY_CATEGORY_REMAP: Record<string, PlayerCategory> = {
  GOLD: 'RED',
  SILVER: 'WHITE',
  BRONZE: 'YELLOW',
  MENTOR: 'BLUE',
};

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
  RED: {
    name: 'Red Players',
    defaultBasePrice: 150,
    colorHex: '#ef4444',
    sortOrder: 1,
    description: 'Premium category marquee players',
  },
  WHITE: {
    name: 'White Players',
    defaultBasePrice: 100,
    colorHex: '#e2e8f0',
    sortOrder: 2,
    description: 'Intermediate category key players',
  },
  YELLOW: {
    name: 'Yellow Players',
    defaultBasePrice: 50,
    colorHex: '#eab308',
    sortOrder: 3,
    description: 'Standard category squad players',
  },
  BLUE: {
    name: 'Blue Players',
    defaultBasePrice: 100,
    colorHex: '#3b82f6',
    sortOrder: 4,
    description: 'One blue player required per team',
  },
  GREEN: {
    name: 'Green Players',
    defaultBasePrice: 75,
    colorHex: '#22c55e',
    sortOrder: 5,
    description: 'Additional green category players',
  },
};
