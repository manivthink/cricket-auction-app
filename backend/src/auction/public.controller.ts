import { Controller, Get } from '@nestjs/common';
import { AuctionService } from './auction.service';

@Controller('public')
export class PublicController {
  constructor(private readonly auctionService: AuctionService) {}

  @Get('state')
  async getPublicState() {
    const state = await this.auctionService.getFullState();
    return {
      session: state.session,
      currentPlayer: state.currentPlayer,
      currentBids: state.currentBids.map((b) => ({
        id: b.id,
        bidAmount: b.bidAmount,
        sequenceNo: b.sequenceNo,
        createdAt: b.createdAt,
        team: b.team,
      })),
      teams: state.teams.map((t) => ({
        id: t.id,
        teamCode: t.teamCode,
        name: t.name,
        logoUrl: t.logoUrl,
        primaryColor: t.primaryColor,
        captainName: t.captainName,
        initialBudget: t.initialBudget,
        remainingBudget: t.remainingBudget,
        totalSpent: t.totalSpent,
        totalMembers: t.totalMembers,
        purchasedCount: t.purchasedCount,
        requiredSize: t.requiredSize,
        completionPercent: t.completionPercent,
        categoryCounts: t.categoryCounts,
        categoryRequired: t.categoryRequired,
        members: t.members.map((m: any) => ({
          id: m.id,
          memberName: m.memberName,
          memberType: m.memberType,
          category: m.category,
          cricketRole: m.cricketRole,
          purchasePrice: m.purchasePrice,
          photoUrl: m.photoUrl,
        })),
      })),
      recentResults: state.recentResults,
      upcomingPlayers: state.upcomingPlayers,
      categories: state.categories,
      categoryProgress: state.categoryProgress,
      composition: state.composition,
      metrics: state.metrics,
    };
  }
}
