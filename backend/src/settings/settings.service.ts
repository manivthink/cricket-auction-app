import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import {
  CATEGORY_DEFAULTS,
  LEGACY_CATEGORY_REMAP,
  PLAYER_CATEGORIES,
} from '../common/constants';

@Injectable()
export class SettingsService {
  private migratePromise: Promise<boolean> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  parseCategoryQuotas(composition: {
    categoryQuotasJson?: string | null;
    mentorCount: number;
    goldCount: number;
    silverCount: number;
    bronzeCount: number;
  }): Record<string, number> {
    if (composition.categoryQuotasJson) {
      try {
        const parsed = JSON.parse(composition.categoryQuotasJson);
        if (parsed && typeof parsed === 'object') {
          return parsed as Record<string, number>;
        }
      } catch {
        // fall through to legacy fields
      }
    }
    return {
      RED: composition.goldCount,
      WHITE: composition.silverCount,
      YELLOW: composition.bronzeCount,
      BLUE: composition.mentorCount,
      GREEN: 0,
    };
  }

  private replaceCategoryCode(list: string[], from: string, to: string) {
    return list.map((code) => (code === from ? to : code));
  }

  private async ensureCategoryConfig(
    code: keyof typeof CATEGORY_DEFAULTS,
    fallbackPrice?: number,
  ) {
    const existing = await this.prisma.playerCategoryConfig.findUnique({
      where: { code },
    });
    const def = CATEGORY_DEFAULTS[code];
    if (existing) {
      return this.prisma.playerCategoryConfig.update({
        where: { code },
        data: {
          name: def.name,
          description: def.description,
          colorHex: def.colorHex,
          sortOrder: def.sortOrder,
        },
      });
    }
    return this.prisma.playerCategoryConfig.create({
      data: {
        code,
        name: def.name,
        description: def.description,
        defaultBasePrice: fallbackPrice ?? def.defaultBasePrice,
        colorHex: def.colorHex,
        sortOrder: def.sortOrder,
      },
    });
  }

  private async renameCategoryCode(from: string, to: string) {
    if (from === to) return;
    const source = await this.prisma.playerCategoryConfig.findUnique({
      where: { code: from },
    });
    const target = await this.prisma.playerCategoryConfig.findUnique({
      where: { code: to },
    });

    await this.prisma.$transaction(async (tx) => {
      if (source && !target) {
        await tx.playerCategoryConfig.create({
          data: {
            code: to,
            name: source.name,
            description: source.description,
            defaultBasePrice: source.defaultBasePrice,
            colorHex: source.colorHex,
            sortOrder: source.sortOrder,
          },
        });
      }

      await tx.player.updateMany({
        where: { category: from },
        data: { category: to },
      });
      await tx.teamMember.updateMany({
        where: { category: from },
        data: { category: to },
      });

      if (source) {
        await tx.playerCategoryConfig.delete({ where: { code: from } });
      }
    });
  }

  private async migrateLegacyColorCategories() {
    if (this.migratePromise) return this.migratePromise;
    this.migratePromise = this.runLegacyColorMigration().finally(() => {
      this.migratePromise = null;
    });
    return this.migratePromise;
  }

  private async runLegacyColorMigration() {
    const categories = await this.prisma.playerCategoryConfig.findMany();
    const codes = new Set(categories.map((c) => c.code));
    const leftoverPlayers = await this.prisma.player.count({
      where: { category: { in: Object.keys(LEGACY_CATEGORY_REMAP) } },
    });
    const leftoverMembers = await this.prisma.teamMember.count({
      where: { category: { in: Object.keys(LEGACY_CATEGORY_REMAP) } },
    });
    const hasLegacyConfig = Object.keys(LEGACY_CATEGORY_REMAP).some((code) =>
      codes.has(code),
    );
    const missingRed = !codes.has('RED') && (codes.has('GOLD') || leftoverPlayers > 0);
    if (!hasLegacyConfig && leftoverPlayers === 0 && leftoverMembers === 0 && !missingRed) {
      return false;
    }

    const settings = await this.prisma.auctionSetting.findUnique({
      where: { id: 'default' },
    });
    const composition = await this.prisma.teamComposition.findUnique({
      where: { id: 'default' },
    });
    if (!settings || !composition) return false;

    let seq = JSON.parse(settings.categorySequenceJson) as string[];
    const quotas = this.parseCategoryQuotas(composition);

    if (codes.has('GOLD') && codes.has('RED')) {
      await this.renameCategoryCode('RED', 'GOLD');
      quotas['GOLD'] = (quotas['GOLD'] ?? 0) + (quotas['RED'] ?? 0);
      delete quotas['RED'];
      seq = seq.filter((code) => code !== 'RED');
      codes.delete('RED');
    }

    for (const [from, to] of Object.entries(LEGACY_CATEGORY_REMAP)) {
      await this.renameCategoryCode(from, to);
      const source = categories.find((c) => c.code === from);
      await this.ensureCategoryConfig(
        to as keyof typeof CATEGORY_DEFAULTS,
        source?.defaultBasePrice,
      );
      quotas[to] = (quotas[to] ?? 0) + (quotas[from] ?? 0);
      delete quotas[from];
      seq = this.replaceCategoryCode(seq, from, to);
      codes.delete(from);
      codes.add(to);
    }

    if (!quotas['RED']) {
      quotas['RED'] = composition.goldCount || 2;
    }

    if (!codes.has('GREEN')) {
      await this.ensureCategoryConfig('GREEN');
      quotas['GREEN'] = quotas['GREEN'] ?? 0;
      if (!seq.includes('GREEN')) seq.push('GREEN');
    }

    const uniqueSeq = [
      ...new Set(
        seq.filter((code) => !(code in LEGACY_CATEGORY_REMAP)),
      ),
    ];
    for (const code of PLAYER_CATEGORIES) {
      if (!uniqueSeq.includes(code)) uniqueSeq.push(code);
    }
    await this.prisma.auctionSetting.update({
      where: { id: 'default' },
      data: { categorySequenceJson: JSON.stringify(uniqueSeq) },
    });
    await this.prisma.teamComposition.update({
      where: { id: 'default' },
      data: {
        goldCount: quotas['RED'] ?? 0,
        silverCount: quotas['WHITE'] ?? 0,
        bronzeCount: quotas['YELLOW'] ?? 0,
        mentorCount: quotas['BLUE'] ?? 0,
        categoryQuotasJson: JSON.stringify(quotas),
      },
    });

    return true;
  }

  async ensureDefaults() {
    let settings = await this.prisma.auctionSetting.findUnique({
      where: { id: 'default' },
    });
    if (!settings) {
      settings = await this.prisma.auctionSetting.create({
        data: { id: 'default' },
      });
    }

    let composition = await this.prisma.teamComposition.findUnique({
      where: { id: 'default' },
    });
    if (!composition) {
      composition = await this.prisma.teamComposition.create({
        data: { id: 'default' },
      });
    }

    await this.migrateLegacyColorCategories();

    const categoryCount = await this.prisma.playerCategoryConfig.count();
    if (categoryCount === 0) {
      for (const code of PLAYER_CATEGORIES) {
        const def = CATEGORY_DEFAULTS[code];
        await this.prisma.playerCategoryConfig.create({
          data: {
            code,
            name: def.name,
            description: def.description,
            defaultBasePrice: def.defaultBasePrice,
            colorHex: def.colorHex,
            sortOrder: def.sortOrder,
          },
        });
      }
    }

    settings =
      (await this.prisma.auctionSetting.findUnique({
        where: { id: 'default' },
      })) ?? settings;
    composition =
      (await this.prisma.teamComposition.findUnique({
        where: { id: 'default' },
      })) ?? composition;

    let session = await this.prisma.auctionSession.findUnique({
      where: { id: 'active' },
    });
    if (!session) {
      session = await this.prisma.auctionSession.create({
        data: {
          id: 'active',
          tournamentName: settings.tournamentName,
          status: 'NOT_STARTED',
        },
      });
    }

    return { settings, composition, session };
  }

  async getAllConfig() {
    const { settings, composition, session } = await this.ensureDefaults();
    const categories = await this.prisma.playerCategoryConfig.findMany({
      orderBy: { sortOrder: 'asc' },
    });

    const quotas = this.parseCategoryQuotas(composition);
    const alignedQuotas: Record<string, number> = {};
    for (const c of categories) {
      alignedQuotas[c.code] = quotas[c.code] ?? 0;
    }

    return {
      settings: {
        ...settings,
        quickIncrements: JSON.parse(settings.quickIncrementsJson) as number[],
        categorySequence: JSON.parse(settings.categorySequenceJson) as string[],
      },
      composition: {
        ...composition,
        categoryQuotas: alignedQuotas,
      },
      categories,
      auctionStatus: session.status,
    };
  }

  async updateAuctionSettings(
    data: {
      tournamentName?: string;
      defaultBudget?: number;
      minBidIncrement?: number;
      maxBudget?: number;
      quickIncrements?: number[];
      categorySequence?: string[];
      allowUnsoldReauction?: boolean;
      applyBudgetToAllTeams?: boolean;
    },
    actor: { id: string; displayName: string },
  ) {
    const { settings } = await this.ensureDefaults();

    const defaultBudget = data.defaultBudget ?? settings.defaultBudget;
    if (defaultBudget <= 0) {
      throw new BadRequestException('Team budget must be positive.');
    }
    const maxBudget = Math.max(
      data.maxBudget ?? settings.maxBudget,
      defaultBudget,
    );

    if (data.minBidIncrement !== undefined && data.minBidIncrement <= 0) {
      throw new BadRequestException('Minimum bid increment must be positive.');
    }

    if (data.categorySequence) {
      const activeCats = await this.prisma.playerCategoryConfig.findMany();
      const validCodes = new Set(activeCats.map((c) => c.code));
      const valid = data.categorySequence.every((c) => validCodes.has(c));
      if (!valid) {
        throw new BadRequestException(
          'Category sequence contains unknown category codes.',
        );
      }
    }

    const updated = await this.prisma.auctionSetting.update({
      where: { id: 'default' },
      data: {
        tournamentName: data.tournamentName?.trim() || settings.tournamentName,
        defaultBudget,
        maxBudget,
        minBidIncrement: data.minBidIncrement ?? settings.minBidIncrement,
        quickIncrementsJson: data.quickIncrements
          ? JSON.stringify(data.quickIncrements.filter((n) => n > 0))
          : settings.quickIncrementsJson,
        categorySequenceJson: data.categorySequence
          ? JSON.stringify(data.categorySequence)
          : settings.categorySequenceJson,
        allowUnsoldReauction:
          data.allowUnsoldReauction ?? settings.allowUnsoldReauction,
      },
    });

    if (data.tournamentName) {
      await this.prisma.auctionSession.update({
        where: { id: 'active' },
        data: { tournamentName: updated.tournamentName },
      });
    }

    if (
      data.defaultBudget !== undefined &&
      (data.applyBudgetToAllTeams ?? true)
    ) {
      const teams = await this.prisma.team.findMany();
      for (const t of teams) {
        const spent = t.initialBudget - t.remainingBudget;
        if (updated.defaultBudget < spent) {
          throw new BadRequestException(
            `Cannot lower budget to ${updated.defaultBudget}: ${t.name} has already spent ${spent} pts.`,
          );
        }
      }
      await this.prisma.$transaction(
        teams.map((t) => {
          const spent = t.initialBudget - t.remainingBudget;
          return this.prisma.team.update({
            where: { id: t.id },
            data: {
              initialBudget: updated.defaultBudget,
              remainingBudget: updated.defaultBudget - spent,
            },
          });
        }),
      );
    }

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'UPDATE_AUCTION_SETTINGS',
      entityType: 'AUCTION_SETTING',
      entityId: updated.id,
      details: data as any,
    });

    return this.getAllConfig();
  }

  async updateTeamComposition(
    data: {
      totalTeamSize: number;
      captainCount: number;
      categoryQuotas?: Record<string, number>;
      mentorCount?: number;
      goldCount?: number;
      silverCount?: number;
      bronzeCount?: number;
    },
    actor: { id: string; displayName: string },
  ) {
    const { composition, session } = await this.ensureDefaults();

    if (composition.isLocked || session.status !== 'NOT_STARTED') {
      throw new BadRequestException(
        'Team composition is locked after auction starts. Reset the auction to reconfigure.',
      );
    }

    const activeCats = await this.prisma.playerCategoryConfig.findMany({
      orderBy: { sortOrder: 'asc' },
    });

    const quotas: Record<string, number> = {};
    if (data.categoryQuotas) {
      for (const c of activeCats) {
        const val = Number(data.categoryQuotas[c.code] ?? 0);
        if (Number.isNaN(val) || val < 0) {
          throw new BadRequestException(`Count for ${c.name} cannot be negative.`);
        }
        quotas[c.code] = Math.round(val);
      }
    } else {
      for (const c of activeCats) {
        if (c.code === 'BLUE' || c.code === 'MENTOR')
          quotas[c.code] = data.mentorCount ?? 0;
        else if (c.code === 'RED' || c.code === 'GOLD')
          quotas[c.code] = data.goldCount ?? 0;
        else if (c.code === 'WHITE' || c.code === 'SILVER')
          quotas[c.code] = data.silverCount ?? 0;
        else if (c.code === 'YELLOW' || c.code === 'BRONZE')
          quotas[c.code] = data.bronzeCount ?? 0;
        else quotas[c.code] = 0;
      }
    }

    const { totalTeamSize, captainCount } = data;
    if (captainCount !== 1) {
      throw new BadRequestException('Each team must have exactly 1 captain.');
    }
    if (totalTeamSize < 2) {
      throw new BadRequestException('Total team size must be at least 2.');
    }

    const quotaSum = Object.values(quotas).reduce((s, n) => s + n, 0);
    const sum = captainCount + quotaSum;
    if (sum !== totalTeamSize) {
      throw new BadRequestException(
        `Category counts (${sum}) must equal total team size (${totalTeamSize}).`,
      );
    }

    const updated = await this.prisma.teamComposition.update({
      where: { id: 'default' },
      data: {
        totalTeamSize,
        captainCount,
        mentorCount: quotas['BLUE'] ?? quotas['MENTOR'] ?? 0,
        goldCount: quotas['RED'] ?? quotas['GOLD'] ?? 0,
        silverCount: quotas['WHITE'] ?? quotas['SILVER'] ?? 0,
        bronzeCount: quotas['YELLOW'] ?? quotas['BRONZE'] ?? 0,
        categoryQuotasJson: JSON.stringify(quotas),
      },
    });

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'UPDATE_TEAM_COMPOSITION',
      entityType: 'TEAM_COMPOSITION',
      entityId: updated.id,
      details: { totalTeamSize, captainCount, quotas } as any,
    });

    return { ...updated, categoryQuotas: quotas };
  }

  async createCategory(
    data: {
      code?: string;
      name: string;
      description?: string;
      defaultBasePrice: number;
      colorHex?: string;
    },
    actor: { id: string; displayName: string },
  ) {
    const { settings, composition } = await this.ensureDefaults();

    const name = data.name?.trim();
    if (!name) {
      throw new BadRequestException('Category name is required.');
    }

    const rawCode = (data.code?.trim() || name)
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!rawCode || rawCode === 'CAPTAIN' || rawCode === 'ALL') {
      throw new BadRequestException(
        `Category code "${rawCode}" is reserved or invalid.`,
      );
    }

    const existing = await this.prisma.playerCategoryConfig.findUnique({
      where: { code: rawCode },
    });
    if (existing) {
      throw new ConflictException(`Category "${rawCode}" already exists.`);
    }

    if (data.defaultBasePrice < 0) {
      throw new BadRequestException('Default base price cannot be negative.');
    }

    const maxSort = await this.prisma.playerCategoryConfig.aggregate({
      _max: { sortOrder: true },
    });
    const sortOrder = (maxSort._max.sortOrder ?? 0) + 1;

    const seq = JSON.parse(settings.categorySequenceJson) as string[];
    if (!seq.includes(rawCode)) seq.push(rawCode);

    const quotas = this.parseCategoryQuotas(composition);
    if (!(rawCode in quotas)) quotas[rawCode] = 0;

    const created = await this.prisma.$transaction(async (tx) => {
      const cat = await tx.playerCategoryConfig.create({
        data: {
          code: rawCode,
          name,
          description: data.description?.trim() || null,
          defaultBasePrice: Math.round(data.defaultBasePrice),
          colorHex: data.colorHex || '#06b6d4',
          sortOrder,
        },
      });

      await tx.auctionSetting.update({
        where: { id: 'default' },
        data: { categorySequenceJson: JSON.stringify(seq) },
      });

      await tx.teamComposition.update({
        where: { id: 'default' },
        data: { categoryQuotasJson: JSON.stringify(quotas) },
      });

      return cat;
    });

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'CREATE_CATEGORY',
      entityType: 'PLAYER_CATEGORY',
      entityId: created.code,
      details: { name, defaultBasePrice: created.defaultBasePrice },
    });

    return created;
  }

  async updateCategoryConfig(
    code: string,
    data: {
      name?: string;
      description?: string;
      defaultBasePrice?: number;
      colorHex?: string;
      sortOrder?: number;
      applyToExistingPlayers?: boolean;
    },
    actor: { id: string; displayName: string },
  ) {
    const normalized = code.trim().toUpperCase();
    const cat = await this.prisma.playerCategoryConfig.findUnique({
      where: { code: normalized },
    });
    if (!cat) {
      throw new NotFoundException(`Category ${normalized} not found`);
    }

    if (data.defaultBasePrice !== undefined && data.defaultBasePrice < 0) {
      throw new BadRequestException('Default base price cannot be negative.');
    }

    let nextName = cat.name;
    if (data.name !== undefined) {
      nextName = data.name.trim();
      if (!nextName) {
        throw new BadRequestException('Category name is required.');
      }
    }

    const updated = await this.prisma.playerCategoryConfig.update({
      where: { code: normalized },
      data: {
        name: nextName,
        description:
          data.description !== undefined
            ? data.description.trim() || null
            : cat.description,
        defaultBasePrice: data.defaultBasePrice ?? cat.defaultBasePrice,
        colorHex: data.colorHex ?? cat.colorHex,
        sortOrder: data.sortOrder ?? cat.sortOrder,
      },
    });

    if (data.applyToExistingPlayers && data.defaultBasePrice !== undefined) {
      await this.prisma.player.updateMany({
        where: { category: normalized, status: 'AVAILABLE' },
        data: { basePrice: data.defaultBasePrice },
      });
    }

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'UPDATE_CATEGORY_CONFIG',
      entityType: 'PLAYER_CATEGORY',
      entityId: normalized,
      details: data as any,
    });

    return updated;
  }

  async deleteCategory(
    code: string,
    actor: { id: string; displayName: string },
    options?: { reassignTo?: string; deletePlayers?: boolean },
  ) {
    const { settings, composition, session } = await this.ensureDefaults();
    const normalized = code.trim().toUpperCase();

    if (session.status !== 'NOT_STARTED') {
      throw new BadRequestException(
        'Categories cannot be deleted after the auction has started. Reset the auction first.',
      );
    }

    const cat = await this.prisma.playerCategoryConfig.findUnique({
      where: { code: normalized },
    });
    if (!cat) {
      throw new NotFoundException(`Category ${normalized} not found.`);
    }

    const totalCats = await this.prisma.playerCategoryConfig.count();
    if (totalCats <= 1) {
      throw new BadRequestException(
        'At least one player category must remain.',
      );
    }

    const playersInCat = await this.prisma.player.count({
      where: { category: normalized },
    });

    const reassignTarget = options?.reassignTo?.trim().toUpperCase();
    if (playersInCat > 0) {
      if (reassignTarget) {
        if (reassignTarget === normalized) {
          throw new BadRequestException(
            'Reassignment target category must be different.',
          );
        }
        const targetExists = await this.prisma.playerCategoryConfig.findUnique({
          where: { code: reassignTarget },
        });
        if (!targetExists) {
          throw new NotFoundException(
            `Target category ${reassignTarget} not found.`,
          );
        }
      } else if (!options?.deletePlayers) {
        throw new BadRequestException(
          `Cannot delete ${cat.name}: ${playersInCat} player(s) are currently assigned to it. Choose a category to move them to or delete them.`,
        );
      }
    }

    const seq = (JSON.parse(settings.categorySequenceJson) as string[]).filter(
      (c) => c !== normalized,
    );
    const quotas = this.parseCategoryQuotas(composition);
    delete quotas[normalized];

    const quotaSum = Object.values(quotas).reduce((s, n) => s + n, 0);
    const nextTotalSize = Math.max(2, composition.captainCount + quotaSum);

    await this.prisma.$transaction(async (tx) => {
      if (playersInCat > 0) {
        if (reassignTarget) {
          await tx.player.updateMany({
            where: { category: normalized },
            data: { category: reassignTarget },
          });
        } else if (options?.deletePlayers) {
          await tx.player.deleteMany({
            where: { category: normalized },
          });
        }
      }

      await tx.playerCategoryConfig.delete({
        where: { code: normalized },
      });
      await tx.auctionSetting.update({
        where: { id: 'default' },
        data: { categorySequenceJson: JSON.stringify(seq) },
      });
      await tx.teamComposition.update({
        where: { id: 'default' },
        data: {
          totalTeamSize: nextTotalSize,
          mentorCount: quotas['BLUE'] ?? quotas['MENTOR'] ?? 0,
          goldCount: quotas['RED'] ?? quotas['GOLD'] ?? 0,
          silverCount: quotas['WHITE'] ?? quotas['SILVER'] ?? 0,
          bronzeCount: quotas['YELLOW'] ?? quotas['BRONZE'] ?? 0,
          categoryQuotasJson: JSON.stringify(quotas),
        },
      });
    });

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'DELETE_CATEGORY',
      entityType: 'PLAYER_CATEGORY',
      entityId: normalized,
      details: {
        name: cat.name,
        playersHandled: playersInCat,
        reassignTo: reassignTarget || null,
        deletePlayers: Boolean(options?.deletePlayers),
      },
    });

    return { deleted: true, code: normalized };
  }
}
