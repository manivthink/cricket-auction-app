import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';

export interface CreateTeamInput {
  teamCode?: string;
  name: string;
  logoUrl?: string;
  primaryColor?: string;
  captainName?: string;
  captainEmployeeId?: string;
  captainPhotoUrl?: string;
  captainPlayerId?: string;
  initialBudget?: number;
}

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  private async generateNextTeamCode(): Promise<string> {
    const count = await this.prisma.team.count();
    let num = count + 1;
    while (true) {
      const candidate = `TM-${String(num).padStart(2, '0')}`;
      const exists = await this.prisma.team.findUnique({
        where: { teamCode: candidate },
      });
      if (!exists) return candidate;
      num++;
    }
  }

  async findAllWithSquads() {
    const [teams, composition, activeCategories] = await Promise.all([
      this.prisma.team.findMany({
        include: {
          members: {
            include: {
              player: true,
            },
            orderBy: [{ memberType: 'asc' }, { acquiredAt: 'asc' }],
          },
        },
        orderBy: { teamCode: 'asc' },
      }),
      this.prisma.teamComposition.findUnique({ where: { id: 'default' } }),
      this.prisma.playerCategoryConfig.findMany({
        orderBy: { sortOrder: 'asc' },
      }),
    ]);

    const comp = composition ?? {
      totalTeamSize: 8,
      captainCount: 1,
      mentorCount: 1,
      goldCount: 2,
      silverCount: 2,
      bronzeCount: 2,
      categoryQuotasJson: '{"RED":2,"WHITE":2,"YELLOW":2,"BLUE":1,"GREEN":0}',
    };

    let parsedQuotas: Record<string, number> = {
      RED: comp.goldCount,
      WHITE: comp.silverCount,
      YELLOW: comp.bronzeCount,
      BLUE: comp.mentorCount,
      GREEN: 0,
    };
    if (comp.categoryQuotasJson) {
      try {
        parsedQuotas = JSON.parse(comp.categoryQuotasJson);
      } catch {
        // fallback
      }
    }

    const requiredMap: Record<string, number> = {
      CAPTAIN: comp.captainCount,
    };
    for (const c of activeCategories) {
      requiredMap[c.code] = parsedQuotas[c.code] ?? 0;
    }

    return teams.map((team) => {
      const counts: Record<string, number> = { CAPTAIN: 0 };
      for (const c of activeCategories) {
        counts[c.code] = 0;
      }
      for (const m of team.members) {
        counts[m.category] = (counts[m.category] ?? 0) + 1;
      }
      const totalMembers = team.members.length;
      const purchasedCount = team.members.filter(
        (m) => m.memberType === 'PLAYER',
      ).length;
      const totalSpent = team.initialBudget - team.remainingBudget;
      const completionPercent =
        comp.totalTeamSize > 0
          ? Math.round((totalMembers / comp.totalTeamSize) * 100)
          : 0;

      return {
        ...team,
        totalSpent,
        totalMembers,
        purchasedCount,
        requiredSize: comp.totalTeamSize,
        completionPercent,
        categoryCounts: counts,
        categoryRequired: requiredMap,
        isSquadComplete: totalMembers >= comp.totalTeamSize,
      };
    });
  }

  async findOne(id: string) {
    const all = await this.findAllWithSquads();
    const team = all.find((t) => t.id === id);
    if (!team) throw new NotFoundException('Team not found');
    return team;
  }

  async create(
    input: CreateTeamInput,
    actor: { id: string; displayName: string },
  ) {
    const name = input.name?.trim();
    let captainName = input.captainName?.trim() || '';
    let captainEmployeeId = input.captainEmployeeId?.trim() || null;
    let captainPhotoUrl = input.captainPhotoUrl || null;

    let promotedPlayer: any = null;
    if (input.captainPlayerId) {
      promotedPlayer = await this.prisma.player.findUnique({
        where: { id: input.captainPlayerId },
      });
      if (!promotedPlayer) {
        throw new NotFoundException('Selected captain player not found.');
      }
      if (
        promotedPlayer.status === 'SOLD' ||
        promotedPlayer.status === 'IN_AUCTION'
      ) {
        throw new BadRequestException(
          'Cannot assign a player who is already sold or in auction as captain.',
        );
      }
      captainName = promotedPlayer.name;
      captainEmployeeId = promotedPlayer.employeeId;
      captainPhotoUrl = promotedPlayer.photoUrl;
    }

    if (!name || !captainName) {
      throw new BadRequestException('Team Name and Captain Name are required.');
    }

    const dupName = await this.prisma.team.findUnique({ where: { name } });
    if (dupName) {
      throw new ConflictException(`Team "${name}" already exists.`);
    }

    const teamCode = input.teamCode?.trim()
      ? input.teamCode.trim().toUpperCase()
      : await this.generateNextTeamCode();

    const dupCode = await this.prisma.team.findUnique({ where: { teamCode } });
    if (dupCode) {
      throw new ConflictException(`Team Code "${teamCode}" already exists.`);
    }

    const settings = await this.prisma.auctionSetting.findUnique({
      where: { id: 'default' },
    });
    const initialBudget =
      input.initialBudget ?? settings?.defaultBudget ?? 1000;

    if (initialBudget <= 0) {
      throw new BadRequestException('Initial budget must be positive.');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const team = await tx.team.create({
        data: {
          teamCode,
          name,
          logoUrl: input.logoUrl || null,
          primaryColor: input.primaryColor || '#06b6d4',
          captainName,
          captainEmployeeId,
          captainPhotoUrl,
          initialBudget,
          remainingBudget: initialBudget,
        },
      });

      await tx.teamMember.create({
        data: {
          teamId: team.id,
          memberName: captainName,
          employeeId: captainEmployeeId,
          photoUrl: captainPhotoUrl,
          memberType: 'CAPTAIN',
          category: 'CAPTAIN',
          cricketRole: 'CAPTAIN',
          purchasePrice: 0,
        },
      });

      if (promotedPlayer) {
        await tx.player.delete({ where: { id: promotedPlayer.id } });
      }

      return team;
    });

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'CREATE_TEAM',
      entityType: 'TEAM',
      entityId: created.id,
      details: {
        name,
        captainName,
        initialBudget,
        promotedFromPlayerId: promotedPlayer?.id || null,
      },
    });

    return this.findOne(created.id);
  }

  async update(
    id: string,
    input: Partial<CreateTeamInput>,
    actor: { id: string; displayName: string },
  ) {
    const existing = await this.prisma.team.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Team not found');

    const session = await this.prisma.auctionSession.findUnique({
      where: { id: 'active' },
    });

    if (
      input.initialBudget !== undefined &&
      input.initialBudget !== existing.initialBudget &&
      session &&
      session.status !== 'NOT_STARTED'
    ) {
      throw new BadRequestException(
        'Cannot modify team initial budget after auction has started.',
      );
    }

    if (input.name && input.name.trim() !== existing.name) {
      const dup = await this.prisma.team.findUnique({
        where: { name: input.name.trim() },
      });
      if (dup) throw new ConflictException(`Team "${input.name}" already exists.`);
    }

    let promotedPlayer: any = null;
    if (input.captainPlayerId) {
      promotedPlayer = await this.prisma.player.findUnique({
        where: { id: input.captainPlayerId },
      });
      if (!promotedPlayer) {
        throw new NotFoundException('Selected captain player not found.');
      }
      if (
        promotedPlayer.status === 'SOLD' ||
        promotedPlayer.status === 'IN_AUCTION'
      ) {
        throw new BadRequestException(
          'Cannot assign a player who is already sold or in auction as captain.',
        );
      }
      input.captainName = promotedPlayer.name;
      input.captainEmployeeId = promotedPlayer.employeeId;
      input.captainPhotoUrl = promotedPlayer.photoUrl || undefined;
    }

    await this.prisma.$transaction(async (tx) => {
      const data: any = {};
      if (input.name !== undefined) data.name = input.name.trim();
      if (input.teamCode !== undefined)
        data.teamCode = input.teamCode.trim().toUpperCase();
      if (input.logoUrl !== undefined) data.logoUrl = input.logoUrl || null;
      if (input.primaryColor !== undefined)
        data.primaryColor = input.primaryColor;
      if (input.captainName !== undefined)
        data.captainName = input.captainName.trim();
      if (input.captainEmployeeId !== undefined)
        data.captainEmployeeId = input.captainEmployeeId?.trim() || null;
      if (input.captainPhotoUrl !== undefined)
        data.captainPhotoUrl = input.captainPhotoUrl || null;
      if (input.initialBudget !== undefined) {
        if (input.initialBudget <= 0) {
          throw new BadRequestException('Initial budget must be positive.');
        }
        data.initialBudget = input.initialBudget;
        data.remainingBudget = input.initialBudget;
      }

      await tx.team.update({ where: { id }, data });

      if (
        input.captainName !== undefined ||
        input.captainEmployeeId !== undefined ||
        input.captainPhotoUrl !== undefined
      ) {
        await tx.teamMember.updateMany({
          where: { teamId: id, memberType: 'CAPTAIN' },
          data: {
            ...(input.captainName !== undefined
              ? { memberName: input.captainName.trim() }
              : {}),
            ...(input.captainEmployeeId !== undefined
              ? { employeeId: input.captainEmployeeId?.trim() || null }
              : {}),
            ...(input.captainPhotoUrl !== undefined
              ? { photoUrl: input.captainPhotoUrl || null }
              : {}),
          },
        });
      }

      if (promotedPlayer) {
        await tx.player.delete({ where: { id: promotedPlayer.id } });
      }
    });

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'UPDATE_TEAM',
      entityType: 'TEAM',
      entityId: id,
      details: input as any,
    });

    return this.findOne(id);
  }

  async updateLogo(
    id: string,
    logoUrl: string,
    actor: { id: string; displayName: string },
  ) {
    const existing = await this.prisma.team.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Team not found');

    await this.prisma.team.update({ where: { id }, data: { logoUrl } });

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'UPLOAD_TEAM_LOGO',
      entityType: 'TEAM',
      entityId: id,
      details: { logoUrl },
    });

    return this.findOne(id);
  }

  async remove(id: string, actor: { id: string; displayName: string }) {
    const session = await this.prisma.auctionSession.findUnique({
      where: { id: 'active' },
    });
    if (session && session.status !== 'NOT_STARTED') {
      throw new BadRequestException(
        'Cannot delete teams after the auction has begun.',
      );
    }

    const existing = await this.prisma.team.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Team not found');

    await this.prisma.team.delete({ where: { id } });

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'DELETE_TEAM',
      entityType: 'TEAM',
      entityId: id,
      details: { name: existing.name },
    });

    return { deleted: true, id };
  }
}
