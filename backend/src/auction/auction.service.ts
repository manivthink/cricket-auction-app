import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { SettingsService } from '../settings/settings.service';
import { AuctionGateway } from './auction.gateway';
import { CATEGORY_DEFAULTS, PLAYER_CATEGORIES } from '../common/constants';

@Injectable()
export class AuctionService {
  private lockPromise: Promise<void> = Promise.resolve();

  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly settingsService: SettingsService,
    private readonly gateway: AuctionGateway,
  ) {}

  /**
   * Serializes auction state mutations to prevent duplicate or simultaneous bid race conditions.
   */
  private withLock<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.lockPromise.then(fn, fn);
    this.lockPromise = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async computeTeamEligibilities(
    teams: any[],
    composition: any,
    currentPlayer: any | null,
    currentHighestBid: number | null,
    currentHighestTeamId: string | null,
    minBidIncrement: number,
  ) {
    const availablePlayers = await this.prisma.player.findMany({
      where: {
        status: { in: ['AVAILABLE', 'UNSOLD'] },
        ...(currentPlayer ? { id: { not: currentPlayer.id } } : {}),
      },
      select: { id: true, category: true, basePrice: true },
      orderBy: { basePrice: 'asc' },
    });

    const catConfigs = await this.prisma.playerCategoryConfig.findMany({
      orderBy: { sortOrder: 'asc' },
    });
    const fallbackPriceByCat = new Map<string, number>(
      catConfigs.map((c) => [c.code, c.defaultBasePrice]),
    );
    const activeCodes = catConfigs.map((c) => c.code);

    const pricesByCategory: Record<string, number[]> = {};
    for (const c of activeCodes) {
      pricesByCategory[c] = [];
    }
    for (const p of availablePlayers) {
      if (!pricesByCategory[p.category]) {
        pricesByCategory[p.category] = [];
      }
      pricesByCategory[p.category].push(p.basePrice);
    }

    const parsedQuotas = this.settingsService.parseCategoryQuotas(composition);
    const requiredMap: Record<string, number> = {
      CAPTAIN: composition.captainCount,
    };
    for (const c of activeCodes) {
      requiredMap[c] = parsedQuotas[c] ?? 0;
    }

    const nextMinBid = currentPlayer
      ? currentHighestBid !== null
        ? currentHighestBid + minBidIncrement
        : currentPlayer.basePrice
      : 0;

    return teams.map((team) => {
      const counts: Record<string, number> = { CAPTAIN: 0 };
      for (const c of activeCodes) {
        counts[c] = 0;
      }
      for (const m of team.members) {
        counts[m.category] = (counts[m.category] ?? 0) + 1;
      }

      const totalMembers = team.members.length;
      const purchasedCount = team.members.filter(
        (m: any) => m.memberType === 'PLAYER',
      ).length;
      const totalSpent = team.initialBudget - team.remainingBudget;
      const completionPercent =
        composition.totalTeamSize > 0
          ? Math.round((totalMembers / composition.totalTeamSize) * 100)
          : 0;

      let canBid = false;
      let ineligibleReason: string | null = null;
      let reserveRequired = 0;
      let maxAllowedBid = team.remainingBudget;

      if (currentPlayer) {
        const cat = currentPlayer.category;
        const catFull = (counts[cat] ?? 0) >= (requiredMap[cat] ?? 0);
        const squadFull = totalMembers >= composition.totalTeamSize;

        // No slot-reserve restriction: teams can bid up to their full remaining budget
        reserveRequired = 0;
        maxAllowedBid = Math.max(0, team.remainingBudget);

        if (currentHighestTeamId === team.id) {
          ineligibleReason = 'Currently leading';
        } else if (squadFull) {
          ineligibleReason = 'Squad full';
        } else if (catFull) {
          ineligibleReason = `${cat} slots full`;
        } else if (maxAllowedBid < nextMinBid) {
          ineligibleReason = `Insufficient budget (${team.remainingBudget} pts left)`;
        } else {
          canBid = true;
        }
      }

      return {
        ...team,
        totalSpent,
        totalMembers,
        purchasedCount,
        requiredSize: composition.totalTeamSize,
        completionPercent,
        categoryCounts: counts,
        categoryRequired: requiredMap,
        isSquadComplete: totalMembers >= composition.totalTeamSize,
        reserveRequired,
        maxAllowedBid,
        canBid,
        ineligibleReason,
      };
    });
  }

  async getFullState() {
    const { settings, composition, session } =
      await this.settingsService.ensureDefaults();

    const parsedSettings = {
      ...settings,
      quickIncrements: JSON.parse(settings.quickIncrementsJson) as number[],
      categorySequence: JSON.parse(settings.categorySequenceJson) as string[],
    };

    const fullSession = await this.prisma.auctionSession.findUnique({
      where: { id: 'active' },
      include: {
        currentPlayer: true,
        currentHighestTeam: {
          select: {
            id: true,
            teamCode: true,
            name: true,
            logoUrl: true,
            primaryColor: true,
            captainName: true,
            remainingBudget: true,
          },
        },
      },
    });

    const [teamsRaw, allPlayers, recentResults, currentBids, categories] =
      await Promise.all([
        this.prisma.team.findMany({
          include: {
            members: {
              include: { player: true },
              orderBy: [{ memberType: 'asc' }, { acquiredAt: 'asc' }],
            },
          },
          orderBy: { teamCode: 'asc' },
        }),
        this.prisma.player.findMany({
          orderBy: [{ auctionOrder: 'asc' }, { playerCode: 'asc' }],
        }),
        this.prisma.auctionResult.findMany({
          where: { auctionId: 'active', status: { in: ['SOLD', 'UNSOLD'] } },
          include: {
            winningTeam: {
              select: {
                id: true,
                name: true,
                teamCode: true,
                logoUrl: true,
                primaryColor: true,
              },
            },
          },
          orderBy: { auctionedAt: 'desc' },
          take: 15,
        }),
        fullSession?.currentPlayerId
          ? this.prisma.auctionBid.findMany({
              where: {
                auctionId: 'active',
                playerId: fullSession.currentPlayerId,
                isUndone: false,
              },
              include: {
                team: {
                  select: {
                    id: true,
                    name: true,
                    teamCode: true,
                    logoUrl: true,
                    primaryColor: true,
                  },
                },
              },
              orderBy: { sequenceNo: 'desc' },
            })
          : Promise.resolve([]),
        this.prisma.playerCategoryConfig.findMany({
          orderBy: { sortOrder: 'asc' },
        }),
      ]);

    const recentResultsWithPlayers = await this.attachExistingPlayers(
      recentResults,
    );

    const teams = await this.computeTeamEligibilities(
      teamsRaw,
      composition,
      fullSession?.currentPlayer ?? null,
      fullSession?.currentHighestBid ?? null,
      fullSession?.currentHighestTeamId ?? null,
      settings.minBidIncrement,
    );

    const categoryProgress = categories.map((catCfg) => {
      const catPlayers = allPlayers.filter((p) => p.category === catCfg.code);
      return {
        category: catCfg.code,
        name: catCfg.name,
        colorHex: catCfg.colorHex,
        total: catPlayers.length,
        available: catPlayers.filter((p) => p.status === 'AVAILABLE').length,
        sold: catPlayers.filter((p) => p.status === 'SOLD').length,
        unsold: catPlayers.filter((p) => p.status === 'UNSOLD').length,
        inAuction: catPlayers.filter((p) => p.status === 'IN_AUCTION').length,
      };
    });

    const seqOrder = new Map(
      parsedSettings.categorySequence.map((c, idx) => [c, idx]),
    );
    const upcomingPlayers = allPlayers
      .filter((p) => p.status === 'AVAILABLE')
      .sort((a, b) => {
        const diff =
          (seqOrder.get(a.category) ?? 99) - (seqOrder.get(b.category) ?? 99);
        if (diff !== 0) return diff;
        return a.playerCode.localeCompare(b.playerCode);
      })
      .slice(0, 12);

    const totalPlayers = allPlayers.length;
    const playersSold = allPlayers.filter((p) => p.status === 'SOLD').length;
    const playersAvailable = allPlayers.filter(
      (p) => p.status === 'AVAILABLE',
    ).length;
    const playersUnsold = allPlayers.filter((p) => p.status === 'UNSOLD').length;
    const totalAuctionBudget = teams.reduce(
      (sum, t) => sum + t.initialBudget,
      0,
    );
    const totalSpentBudget = teams.reduce((sum, t) => sum + t.totalSpent, 0);
    const completedCount = playersSold + playersUnsold;
    const auctionProgressPercent =
      totalPlayers > 0 ? Math.round((completedCount / totalPlayers) * 100) : 0;

    return {
      session: {
        id: fullSession?.id || session.id,
        tournamentName:
          fullSession?.tournamentName || parsedSettings.tournamentName,
        status: fullSession?.status || session.status,
        biddingActive: fullSession?.biddingActive ?? false,
        currentHighestBid: fullSession?.currentHighestBid ?? null,
        currentHighestTeamId: fullSession?.currentHighestTeamId ?? null,
        currentHighestTeam: fullSession?.currentHighestTeam ?? null,
        lastEventType: fullSession?.lastEventType ?? null,
        lastEventPayload: fullSession?.lastEventPayloadJson
          ? JSON.parse(fullSession.lastEventPayloadJson)
          : null,
        startedAt: fullSession?.startedAt ?? null,
        completedAt: fullSession?.completedAt ?? null,
      },
      currentPlayer: fullSession?.currentPlayer ?? null,
      currentBids,
      teams,
      recentResults: recentResultsWithPlayers,
      upcomingPlayers,
      categories,
      categoryProgress,
      settings: parsedSettings,
      composition: {
        ...composition,
        categoryQuotas: this.settingsService.parseCategoryQuotas(composition),
      },
      metrics: {
        totalPlayers,
        totalTeams: teams.length,
        totalCaptains: teams.filter((t) => Boolean(t.captainName)).length,
        playersSold,
        playersAvailable,
        playersUnsold,
        totalAuctionBudget,
        totalSpentBudget,
        auctionProgressPercent,
      },
    };
  }

  private async attachExistingPlayers<T extends { playerId: string }>(rows: T[]) {
    const playerIds = [...new Set(rows.map((row) => row.playerId))];
    if (!playerIds.length) return [];
    const players = await this.prisma.player.findMany({
      where: { id: { in: playerIds } },
    });
    const playersById = new Map(players.map((player) => [player.id, player]));
    return rows.flatMap((row) => {
      const player = playersById.get(row.playerId);
      return player ? [{ ...row, player }] : [];
    });
  }

  private async broadcastState(eventName?: string, eventData?: unknown) {
    const state = await this.getFullState();
    if (eventName) {
      this.gateway.emitEvent(eventName, eventData ?? state);
    }
    this.gateway.emitEvent('auction:state', state);
    return state;
  }

  async startAuction(actor: { id: string; displayName: string }) {
    return this.withLock(async () => {
      const { session, composition } =
        await this.settingsService.ensureDefaults();

      if (session.status !== 'NOT_STARTED') {
        throw new BadRequestException(
          `Auction is already ${session.status}.`,
        );
      }

      const [teamsCount, playersCount] = await Promise.all([
        this.prisma.team.count(),
        this.prisma.player.count({ where: { status: 'AVAILABLE' } }),
      ]);

      if (teamsCount < 2) {
        throw new BadRequestException(
          'At least 2 teams must be registered before starting the auction.',
        );
      }
      if (playersCount < 1) {
        throw new BadRequestException(
          'At least 1 available player must be registered before starting the auction.',
        );
      }

      const activeCats = await this.prisma.playerCategoryConfig.findMany();
      const parsedQuotas = this.settingsService.parseCategoryQuotas(composition);
      const compSum =
        composition.captainCount +
        activeCats.reduce((sum, c) => sum + (parsedQuotas[c.code] ?? 0), 0);
      if (compSum !== composition.totalTeamSize) {
        throw new BadRequestException(
          'Team composition counts do not match total squad size.',
        );
      }

      await this.prisma.$transaction([
        this.prisma.teamComposition.update({
          where: { id: 'default' },
          data: { isLocked: true },
        }),
        this.prisma.auctionSession.update({
          where: { id: 'active' },
          data: {
            status: 'LIVE',
            startedAt: new Date(),
            completedAt: null,
            lastEventType: 'AUCTION_STARTED',
            lastEventPayloadJson: null,
          },
        }),
      ]);

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'START_AUCTION',
        entityType: 'AUCTION',
        entityId: 'active',
      });

      return this.broadcastState('auction:started');
    });
  }

  async pauseAuction(actor: { id: string; displayName: string }) {
    return this.withLock(async () => {
      const session = await this.prisma.auctionSession.findUnique({
        where: { id: 'active' },
      });
      if (!session || session.status !== 'LIVE') {
        throw new BadRequestException('Only a LIVE auction can be paused.');
      }

      await this.prisma.auctionSession.update({
        where: { id: 'active' },
        data: {
          status: 'PAUSED',
          biddingActive: false,
          lastEventType: 'AUCTION_PAUSED',
        },
      });

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'PAUSE_AUCTION',
        entityType: 'AUCTION',
        entityId: 'active',
      });

      return this.broadcastState('auction:paused');
    });
  }

  async resumeAuction(actor: { id: string; displayName: string }) {
    return this.withLock(async () => {
      const session = await this.prisma.auctionSession.findUnique({
        where: { id: 'active' },
      });
      if (!session || session.status !== 'PAUSED') {
        throw new BadRequestException('Only a PAUSED auction can be resumed.');
      }

      await this.prisma.auctionSession.update({
        where: { id: 'active' },
        data: {
          status: 'LIVE',
          biddingActive: Boolean(session.currentPlayerId),
          lastEventType: 'AUCTION_RESUMED',
        },
      });

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'RESUME_AUCTION',
        entityType: 'AUCTION',
        entityId: 'active',
      });

      return this.broadcastState('auction:resumed');
    });
  }

  async selectPlayer(
    playerId: string,
    autoStartBidding: boolean,
    actor: { id: string; displayName: string },
  ) {
    return this.withLock(async () => {
      const session = await this.prisma.auctionSession.findUnique({
        where: { id: 'active' },
      });
      if (!session || session.status !== 'LIVE') {
        throw new BadRequestException(
          'Auction must be LIVE to select a player.',
        );
      }

      if (session.currentPlayerId) {
        throw new BadRequestException(
          'Complete, skip, or cancel the current player before selecting another.',
        );
      }

      const player = await this.prisma.player.findUnique({
        where: { id: playerId },
      });
      if (!player) throw new NotFoundException('Player not found.');

      if (player.status === 'SOLD') {
        throw new BadRequestException(
          `${player.name} has already been SOLD.`,
        );
      }

      if (player.status === 'UNSOLD') {
        const settings = await this.prisma.auctionSetting.findUnique({
          where: { id: 'default' },
        });
        if (!settings?.allowUnsoldReauction) {
          throw new BadRequestException(
            'Re-auctioning unsold players is disabled in Auction Settings.',
          );
        }
      }

      await this.prisma.$transaction([
        this.prisma.player.update({
          where: { id: player.id },
          data: { status: 'IN_AUCTION' },
        }),
        this.prisma.auctionSession.update({
          where: { id: 'active' },
          data: {
            currentPlayerId: player.id,
            currentHighestBid: null,
            currentHighestTeamId: null,
            biddingActive: autoStartBidding,
            lastEventType: autoStartBidding
              ? 'BIDDING_STARTED'
              : 'PLAYER_SELECTED',
            lastEventPayloadJson: JSON.stringify({
              playerId: player.id,
              playerName: player.name,
              category: player.category,
              basePrice: player.basePrice,
            }),
          },
        }),
      ]);

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'SELECT_PLAYER',
        entityType: 'PLAYER',
        entityId: player.id,
        details: {
          playerCode: player.playerCode,
          name: player.name,
          autoStartBidding,
        },
      });

      return this.broadcastState(
        autoStartBidding ? 'bidding:started' : 'player:selected',
      );
    });
  }

  async startBidding(actor: { id: string; displayName: string }) {
    return this.withLock(async () => {
      const session = await this.prisma.auctionSession.findUnique({
        where: { id: 'active' },
        include: { currentPlayer: true },
      });
      if (!session || session.status !== 'LIVE') {
        throw new BadRequestException('Auction must be LIVE.');
      }
      if (!session.currentPlayerId || !session.currentPlayer) {
        throw new BadRequestException('No player is currently selected.');
      }

      await this.prisma.auctionSession.update({
        where: { id: 'active' },
        data: {
          biddingActive: true,
          lastEventType: 'BIDDING_STARTED',
        },
      });

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'START_BIDDING',
        entityType: 'PLAYER',
        entityId: session.currentPlayerId,
      });

      return this.broadcastState('bidding:started');
    });
  }

  async recordBid(
    teamId: string,
    bidAmount: number,
    actor: { id: string; displayName: string },
  ) {
    return this.withLock(async () => {
      const [session, settings, composition] = await Promise.all([
        this.prisma.auctionSession.findUnique({
          where: { id: 'active' },
          include: { currentPlayer: true },
        }),
        this.prisma.auctionSetting.findUnique({ where: { id: 'default' } }),
        this.prisma.teamComposition.findUnique({ where: { id: 'default' } }),
      ]);

      if (!session || session.status !== 'LIVE') {
        throw new BadRequestException(
          'Bids can only be recorded when the auction is LIVE.',
        );
      }
      if (!session.currentPlayerId || !session.currentPlayer) {
        throw new BadRequestException('No player is currently on stage.');
      }
      if (!session.biddingActive) {
        throw new BadRequestException(
          'Click "Start Bidding" before recording bids for this player.',
        );
      }

      const player = session.currentPlayer;
      if (player.status !== 'IN_AUCTION') {
        throw new BadRequestException(
          `Player status is ${player.status}, cannot accept bids.`,
        );
      }

      const minIncrement = settings?.minBidIncrement ?? 10;
      const amount = Math.round(bidAmount);

      if (session.currentHighestBid === null) {
        if (amount < player.basePrice) {
          throw new BadRequestException(
            `Opening bid must be at least the base price of ${player.basePrice} points.`,
          );
        }
      } else {
        const minRequired = session.currentHighestBid + minIncrement;
        if (amount < minRequired) {
          throw new BadRequestException(
            `Bid must be at least ${minRequired} points (current bid ${session.currentHighestBid} + minimum increment ${minIncrement}).`,
          );
        }
      }

      const team = await this.prisma.team.findUnique({
        where: { id: teamId },
        include: { members: true },
      });
      if (!team) throw new NotFoundException('Selected team not found.');

      if (session.currentHighestTeamId === team.id) {
        throw new ConflictException(
          `${team.name} already holds the highest bid of ${session.currentHighestBid} points.`,
        );
      }

      const comp = composition!;
      const [eligibility] = await this.computeTeamEligibilities(
        [team],
        comp,
        player,
        session.currentHighestBid,
        session.currentHighestTeamId,
        minIncrement,
      );

      if (!eligibility.canBid) {
        throw new BadRequestException(
          `${team.name} cannot bid: ${eligibility.ineligibleReason}.`,
        );
      }

      if (amount > eligibility.maxAllowedBid) {
        throw new BadRequestException(
          `Insufficient budget for ${team.name}: maximum allowed bid is ${eligibility.maxAllowedBid} pts.`,
        );
      }

      const existingCount = await this.prisma.auctionBid.count({
        where: { auctionId: 'active', playerId: player.id },
      });

      const createdBid = await this.prisma.$transaction(async (tx) => {
        const bid = await tx.auctionBid.create({
          data: {
            auctionId: 'active',
            playerId: player.id,
            teamId: team.id,
            bidAmount: amount,
            sequenceNo: existingCount + 1,
            recordedById: actor.id,
          },
        });

        await tx.auctionSession.update({
          where: { id: 'active' },
          data: {
            currentHighestBid: amount,
            currentHighestTeamId: team.id,
            lastEventType: 'BID_RECORDED',
            lastEventPayloadJson: JSON.stringify({
              bidId: bid.id,
              teamId: team.id,
              teamName: team.name,
              bidAmount: amount,
              playerName: player.name,
            }),
          },
        });

        return bid;
      });

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'RECORD_BID',
        entityType: 'AUCTION_BID',
        entityId: createdBid.id,
        details: {
          playerName: player.name,
          teamName: team.name,
          bidAmount: amount,
        },
      });

      return this.broadcastState('bid:recorded');
    });
  }

  async undoLastBid(actor: { id: string; displayName: string }) {
    return this.withLock(async () => {
      const session = await this.prisma.auctionSession.findUnique({
        where: { id: 'active' },
        include: { currentPlayer: true },
      });
      if (!session || !session.currentPlayerId) {
        throw new BadRequestException('No active player in auction.');
      }

      const activeBids = await this.prisma.auctionBid.findMany({
        where: {
          auctionId: 'active',
          playerId: session.currentPlayerId,
          isUndone: false,
        },
        include: { team: true },
        orderBy: { sequenceNo: 'desc' },
      });

      if (!activeBids.length) {
        throw new BadRequestException('There are no bids to undo.');
      }

      const latest = activeBids[0];
      const previous = activeBids[1] ?? null;

      await this.prisma.$transaction([
        this.prisma.auctionBid.update({
          where: { id: latest.id },
          data: { isUndone: true },
        }),
        this.prisma.auctionSession.update({
          where: { id: 'active' },
          data: {
            currentHighestBid: previous ? previous.bidAmount : null,
            currentHighestTeamId: previous ? previous.teamId : null,
            lastEventType: 'BID_CORRECTED',
            lastEventPayloadJson: JSON.stringify({
              undoneBidId: latest.id,
              undoneTeam: latest.team.name,
              undoneAmount: latest.bidAmount,
            }),
          },
        }),
      ]);

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'UNDO_BID',
        entityType: 'AUCTION_BID',
        entityId: latest.id,
        details: {
          player: session.currentPlayer?.name,
          undoneTeam: latest.team.name,
          undoneAmount: latest.bidAmount,
        },
      });

      return this.broadcastState('bid:corrected');
    });
  }

  async confirmSold(actor: { id: string; displayName: string }) {
    return this.withLock(async () => {
      const [session, composition] = await Promise.all([
        this.prisma.auctionSession.findUnique({
          where: { id: 'active' },
          include: { currentPlayer: true },
        }),
        this.prisma.teamComposition.findUnique({ where: { id: 'default' } }),
      ]);

      if (!session || session.status !== 'LIVE') {
        throw new BadRequestException('Auction must be LIVE to confirm a sale.');
      }
      if (!session.currentPlayerId || !session.currentPlayer) {
        throw new BadRequestException('No player is currently selected.');
      }
      if (
        !session.currentHighestTeamId ||
        session.currentHighestBid === null
      ) {
        throw new BadRequestException(
          'Cannot mark Sold without an accepted bid. Use "Mark Unsold" if no team bid.',
        );
      }

      const player = session.currentPlayer;
      if (player.status === 'SOLD') {
        throw new ConflictException('This player has already been sold.');
      }

      const winningTeamId = session.currentHighestTeamId;
      const finalPrice = session.currentHighestBid;

      const team = await this.prisma.team.findUnique({
        where: { id: winningTeamId },
        include: { members: true },
      });
      if (!team) throw new NotFoundException('Winning team not found.');

      if (team.remainingBudget < finalPrice) {
        throw new BadRequestException(
          `${team.name} has insufficient remaining budget (${team.remainingBudget}).`,
        );
      }

      if (
        composition &&
        team.members.length >= composition.totalTeamSize
      ) {
        throw new BadRequestException(`${team.name} squad is already full.`);
      }

      const result = await this.prisma.$transaction(async (tx) => {
        await tx.team.update({
          where: { id: team.id },
          data: {
            remainingBudget: { decrement: finalPrice },
          },
        });

        await tx.player.update({
          where: { id: player.id },
          data: {
            status: 'SOLD',
            soldPrice: finalPrice,
            teamId: team.id,
          },
        });

        await tx.teamMember.create({
          data: {
            teamId: team.id,
            playerId: player.id,
            memberName: player.name,
            employeeId: player.employeeId,
            photoUrl: player.photoUrl,
            memberType: 'PLAYER',
            category: player.category,
            cricketRole: player.role,
            purchasePrice: finalPrice,
          },
        });

        const res = await tx.auctionResult.create({
          data: {
            auctionId: 'active',
            playerId: player.id,
            winningTeamId: team.id,
            basePrice: player.basePrice,
            finalPrice,
            status: 'SOLD',
            operatorName: actor.displayName,
          },
        });

        const celebrationPayload = {
          resultId: res.id,
          status: 'SOLD',
          playerId: player.id,
          playerName: player.name,
          playerCode: player.playerCode,
          playerPhotoUrl: player.photoUrl,
          category: player.category,
          role: player.role,
          teamId: team.id,
          teamName: team.name,
          teamCode: team.teamCode,
          teamLogoUrl: team.logoUrl,
          teamColor: team.primaryColor,
          finalPrice,
          timestamp: new Date().toISOString(),
        };

        await tx.auctionSession.update({
          where: { id: 'active' },
          data: {
            currentPlayerId: null,
            currentHighestBid: null,
            currentHighestTeamId: null,
            biddingActive: false,
            lastEventType: 'PLAYER_SOLD',
            lastEventPayloadJson: JSON.stringify(celebrationPayload),
          },
        });

        return celebrationPayload;
      });

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'CONFIRM_SOLD',
        entityType: 'AUCTION_RESULT',
        entityId: result.resultId,
        details: {
          playerName: player.name,
          teamName: team.name,
          finalPrice,
        },
      });

      return this.broadcastState('player:sold', result);
    });
  }

  async markUnsold(actor: { id: string; displayName: string }) {
    return this.withLock(async () => {
      const session = await this.prisma.auctionSession.findUnique({
        where: { id: 'active' },
        include: { currentPlayer: true },
      });
      if (!session || session.status !== 'LIVE') {
        throw new BadRequestException('Auction must be LIVE.');
      }
      if (!session.currentPlayerId || !session.currentPlayer) {
        throw new BadRequestException('No player is currently selected.');
      }
      if (session.currentHighestBid !== null) {
        throw new BadRequestException(
          'Cannot mark Unsold while an active bid exists. Undo active bids first or confirm Sold.',
        );
      }

      const player = session.currentPlayer;
      const payload = await this.prisma.$transaction(async (tx) => {
        await tx.player.update({
          where: { id: player.id },
          data: { status: 'UNSOLD' },
        });

        const res = await tx.auctionResult.create({
          data: {
            auctionId: 'active',
            playerId: player.id,
            winningTeamId: null,
            basePrice: player.basePrice,
            finalPrice: null,
            status: 'UNSOLD',
            operatorName: actor.displayName,
          },
        });

        const eventPayload = {
          resultId: res.id,
          status: 'UNSOLD',
          playerId: player.id,
          playerName: player.name,
          playerCode: player.playerCode,
          playerPhotoUrl: player.photoUrl,
          category: player.category,
          basePrice: player.basePrice,
          timestamp: new Date().toISOString(),
        };

        await tx.auctionSession.update({
          where: { id: 'active' },
          data: {
            currentPlayerId: null,
            currentHighestBid: null,
            currentHighestTeamId: null,
            biddingActive: false,
            lastEventType: 'PLAYER_UNSOLD',
            lastEventPayloadJson: JSON.stringify(eventPayload),
          },
        });

        return eventPayload;
      });

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'MARK_UNSOLD',
        entityType: 'AUCTION_RESULT',
        entityId: payload.resultId,
        details: { playerName: player.name },
      });

      return this.broadcastState('player:unsold', payload);
    });
  }

  async skipOrCancelPlayer(
    mode: 'SKIP' | 'CANCEL',
    actor: { id: string; displayName: string },
  ) {
    return this.withLock(async () => {
      const session = await this.prisma.auctionSession.findUnique({
        where: { id: 'active' },
        include: { currentPlayer: true },
      });
      if (!session || !session.currentPlayerId || !session.currentPlayer) {
        throw new BadRequestException('No player is currently selected.');
      }

      if (mode === 'CANCEL' && session.currentHighestBid !== null) {
        throw new BadRequestException(
          'Cannot cancel player selection after bids have been recorded. Undo bids first or use Skip.',
        );
      }

      const player = session.currentPlayer;

      await this.prisma.$transaction([
        this.prisma.auctionBid.updateMany({
          where: { auctionId: 'active', playerId: player.id, isUndone: false },
          data: { isUndone: true },
        }),
        this.prisma.player.update({
          where: { id: player.id },
          data: { status: 'AVAILABLE' },
        }),
        this.prisma.auctionSession.update({
          where: { id: 'active' },
          data: {
            currentPlayerId: null,
            currentHighestBid: null,
            currentHighestTeamId: null,
            biddingActive: false,
            lastEventType:
              mode === 'CANCEL' ? 'PLAYER_CANCELLED' : 'PLAYER_SKIPPED',
          },
        }),
      ]);

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: mode === 'CANCEL' ? 'CANCEL_PLAYER' : 'SKIP_PLAYER',
        entityType: 'PLAYER',
        entityId: player.id,
        details: { playerName: player.name },
      });

      return this.broadcastState('player:skipped');
    });
  }

  async reauctionPlayer(
    playerId: string,
    actor: { id: string; displayName: string },
  ) {
    return this.withLock(async () => {
      const settings = await this.prisma.auctionSetting.findUnique({
        where: { id: 'default' },
      });
      if (settings && !settings.allowUnsoldReauction) {
        throw new BadRequestException(
          'Re-auctioning unsold players is disabled in settings.',
        );
      }

      const player = await this.prisma.player.findUnique({
        where: { id: playerId },
      });
      if (!player) throw new NotFoundException('Player not found.');
      if (player.status !== 'UNSOLD') {
        throw new BadRequestException('Only UNSOLD players can be re-auctioned.');
      }

      await this.prisma.player.update({
        where: { id: playerId },
        data: { status: 'AVAILABLE' },
      });

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'REAUCTION_PLAYER',
        entityType: 'PLAYER',
        entityId: playerId,
        details: { playerName: player.name },
      });

      return this.broadcastState();
    });
  }

  async reauctionAllUnsold(actor: { id: string; displayName: string }) {
    return this.withLock(async () => {
      const settings = await this.prisma.auctionSetting.findUnique({
        where: { id: 'default' },
      });
      if (settings && !settings.allowUnsoldReauction) {
        throw new BadRequestException(
          'Re-auctioning unsold players is disabled in settings.',
        );
      }

      const res = await this.prisma.player.updateMany({
        where: { status: 'UNSOLD' },
        data: { status: 'AVAILABLE' },
      });

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'REAUCTION_ALL_UNSOLD',
        entityType: 'AUCTION',
        details: { count: res.count },
      });

      return this.broadcastState();
    });
  }

  async revertSale(
    resultId: string,
    reason: string,
    actor: { id: string; displayName: string },
  ) {
    return this.withLock(async () => {
      const result = await this.prisma.auctionResult.findUnique({
        where: { id: resultId },
        include: { winningTeam: true },
      });
      if (!result || result.status !== 'SOLD' || !result.winningTeamId) {
        throw new BadRequestException('Only a SOLD result can be reverted.');
      }
      const player = await this.prisma.player.findUnique({
        where: { id: result.playerId },
      });
      if (!player) {
        throw new BadRequestException(
          'This sale cannot be reverted because the player record is missing.',
        );
      }

      await this.prisma.$transaction([
        this.prisma.team.update({
          where: { id: result.winningTeamId },
          data: {
            remainingBudget: { increment: result.finalPrice || 0 },
          },
        }),
        this.prisma.teamMember.deleteMany({
          where: { playerId: result.playerId },
        }),
        this.prisma.player.update({
          where: { id: result.playerId },
          data: {
            status: 'AVAILABLE',
            soldPrice: null,
            teamId: null,
          },
        }),
        this.prisma.auctionResult.update({
          where: { id: result.id },
          data: { status: 'REVERTED' },
        }),
      ]);

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'REVERT_SALE',
        entityType: 'AUCTION_RESULT',
        entityId: result.id,
        details: {
          playerName: player.name,
          teamName: result.winningTeam?.name,
          refundedPrice: result.finalPrice,
          reason: reason || 'Operator authorized correction',
        },
      });

      return this.broadcastState();
    });
  }

  async completeAuction(actor: { id: string; displayName: string }) {
    return this.withLock(async () => {
      const session = await this.prisma.auctionSession.findUnique({
        where: { id: 'active' },
      });
      if (!session || session.status === 'NOT_STARTED') {
        throw new BadRequestException('Auction has not started yet.');
      }
      if (session.currentPlayerId) {
        throw new BadRequestException(
          'Finish or cancel the current player before completing the auction.',
        );
      }

      await this.prisma.auctionSession.update({
        where: { id: 'active' },
        data: {
          status: 'COMPLETED',
          biddingActive: false,
          completedAt: new Date(),
          lastEventType: 'AUCTION_COMPLETED',
        },
      });

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'COMPLETE_AUCTION',
        entityType: 'AUCTION',
        entityId: 'active',
      });

      return this.broadcastState('auction:completed');
    });
  }

  async resetAuction(actor: { id: string; displayName: string }) {
    return this.withLock(async () => {
      const teams = await this.prisma.team.findMany();

      await this.prisma.$transaction(async (tx) => {
        await tx.auctionBid.deleteMany({});
        await tx.auctionResult.deleteMany({});
        await tx.teamMember.deleteMany({ where: { memberType: 'PLAYER' } });

        await tx.player.updateMany({
          data: {
            status: 'AVAILABLE',
            soldPrice: null,
            teamId: null,
          },
        });

        for (const t of teams) {
          await tx.team.update({
            where: { id: t.id },
            data: { remainingBudget: t.initialBudget },
          });
        }

        await tx.teamComposition.update({
          where: { id: 'default' },
          data: { isLocked: false },
        });

        await tx.auctionSession.update({
          where: { id: 'active' },
          data: {
            status: 'NOT_STARTED',
            currentPlayerId: null,
            currentHighestBid: null,
            currentHighestTeamId: null,
            biddingActive: false,
            lastEventType: 'AUCTION_RESET',
            lastEventPayloadJson: null,
            startedAt: null,
            completedAt: null,
          },
        });
      });

      await this.activity.log({
        userId: actor.id,
        actorName: actor.displayName,
        action: 'RESET_AUCTION',
        entityType: 'AUCTION',
        entityId: 'active',
      });

      return this.broadcastState('auction:reset');
    });
  }

  async updateCategorySequence(
    categorySequence: string[],
    actor: { id: string; displayName: string },
  ) {
    await this.settingsService.updateAuctionSettings(
      { categorySequence },
      actor,
    );
    return this.broadcastState();
  }

  async syncBroadcast() {
    return this.broadcastState();
  }

  async getAuctionHistory() {
    const results = await this.attachExistingPlayers(
      await this.prisma.auctionResult.findMany({
        include: {
          winningTeam: true,
        },
        orderBy: { auctionedAt: 'desc' },
      }),
    );

    const bids = (
      await this.attachExistingPlayers(
        await this.prisma.auctionBid.findMany({
          include: {
            team: {
              select: { id: true, name: true, teamCode: true, primaryColor: true },
            },
          },
          orderBy: [{ createdAt: 'desc' }, { sequenceNo: 'desc' }],
        }),
      )
    ).map((bid) => ({
      ...bid,
      player: {
        id: bid.player.id,
        name: bid.player.name,
        playerCode: bid.player.playerCode,
        category: bid.player.category,
      },
    }));

    const bidsByPlayer = new Map<string, typeof bids>();
    for (const b of bids) {
      const list = bidsByPlayer.get(b.playerId) || [];
      list.push(b);
      bidsByPlayer.set(b.playerId, list);
    }

    return {
      results: results.map((r) => ({
        ...r,
        bids: bidsByPlayer.get(r.playerId) || [],
      })),
      allBids: bids,
    };
  }
}
