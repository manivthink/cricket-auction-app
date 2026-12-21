import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as XLSX from 'xlsx';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import {
  CATEGORY_DEFAULTS,
  CRICKET_ROLES,
  PLAYER_CATEGORIES,
  PLAYER_STATUSES,
} from '../common/constants';

export interface CreatePlayerInput {
  playerCode?: string;
  employeeId: string;
  name: string;
  photoUrl?: string;
  category: string;
  role: string;
  battingStyle?: string;
  bowlingStyle?: string;
  basePrice?: number;
}

@Injectable()
export class PlayersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  private async normalizeCategory(cat: string): Promise<string> {
    const cleaned = (cat || '').trim().toUpperCase();
    const activeCats = await this.prisma.playerCategoryConfig.findMany({
      orderBy: { sortOrder: 'asc' },
    });
    const matched = activeCats.find(
      (c) => c.code.toUpperCase() === cleaned || c.name.toUpperCase() === cleaned,
    );
    if (!matched) {
      const allowed = activeCats.map((c) => c.code).join(', ');
      throw new BadRequestException(
        `Invalid category "${cat}". Active categories: ${allowed}.`,
      );
    }
    return matched.code;
  }

  private normalizeRole(role: string): string {
    const cleaned = (role || '')
      .trim()
      .toUpperCase()
      .replace(/[\s-]+/g, '_');
    const aliases: Record<string, string> = {
      BATTER: 'BATSMAN',
      BATSMAN: 'BATSMAN',
      BOWLER: 'BOWLER',
      ALLROUNDER: 'ALL_ROUNDER',
      ALL_ROUNDER: 'ALL_ROUNDER',
      WK: 'WICKETKEEPER',
      WICKET_KEEPER: 'WICKETKEEPER',
      WICKETKEEPER: 'WICKETKEEPER',
    };
    const mapped = aliases[cleaned] || cleaned;
    if (!(CRICKET_ROLES as readonly string[]).includes(mapped)) {
      throw new BadRequestException(
        `Invalid cricket role "${role}". Must be BATSMAN, BOWLER, ALL_ROUNDER, or WICKETKEEPER.`,
      );
    }
    return mapped;
  }

  private async generateNextPlayerCode(): Promise<string> {
    const count = await this.prisma.player.count();
    let num = count + 1;
    while (true) {
      const candidate = `CPL-${String(num).padStart(3, '0')}`;
      const existing = await this.prisma.player.findUnique({
        where: { playerCode: candidate },
      });
      if (!existing) return candidate;
      num++;
    }
  }

  async findAll(filters: {
    search?: string;
    category?: string;
    status?: string;
  }) {
    const where: any = {};
    if (filters.category && filters.category !== 'ALL') {
      where.category = filters.category.toUpperCase();
    }
    if (filters.status && filters.status !== 'ALL') {
      where.status = filters.status.toUpperCase();
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { name: { contains: q } },
        { employeeId: { contains: q } },
        { playerCode: { contains: q } },
      ];
    }

    return this.prisma.player.findMany({
      where,
      include: {
        team: {
          select: { id: true, name: true, teamCode: true, primaryColor: true },
        },
      },
      orderBy: [{ auctionOrder: 'asc' }, { playerCode: 'asc' }],
    });
  }

  async findOne(id: string) {
    const player = await this.prisma.player.findUnique({
      where: { id },
      include: {
        team: true,
        bids: {
          include: { team: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!player) throw new NotFoundException('Player not found');
    return player;
  }

  async create(
    input: CreatePlayerInput,
    actor: { id: string; displayName: string },
  ) {
    const category = await this.normalizeCategory(input.category);
    const role = this.normalizeRole(input.role);
    const employeeId = input.employeeId?.trim();
    const name = input.name?.trim();
    if (!employeeId || !name) {
      throw new BadRequestException('Employee ID and Player Name are required.');
    }

    const dupEmp = await this.prisma.player.findUnique({
      where: { employeeId },
    });
    if (dupEmp) {
      throw new ConflictException(
        `Player with Employee ID ${employeeId} already exists.`,
      );
    }

    const playerCode = input.playerCode?.trim()
      ? input.playerCode.trim().toUpperCase()
      : await this.generateNextPlayerCode();

    const dupCode = await this.prisma.player.findUnique({
      where: { playerCode },
    });
    if (dupCode) {
      throw new ConflictException(
        `Player with Player ID ${playerCode} already exists.`,
      );
    }

    let basePrice = input.basePrice;
    if (basePrice === undefined || basePrice === null) {
      const catConfig = await this.prisma.playerCategoryConfig.findUnique({
        where: { code: category },
      });
      basePrice =
        catConfig?.defaultBasePrice ??
        CATEGORY_DEFAULTS[category as keyof typeof CATEGORY_DEFAULTS]
          ?.defaultBasePrice ??
        50;
    }

    if (basePrice < 0) {
      throw new BadRequestException('Base price cannot be negative.');
    }

    const created = await this.prisma.player.create({
      data: {
        playerCode,
        employeeId,
        name,
        photoUrl: input.photoUrl || null,
        category,
        role,
        battingStyle: input.battingStyle?.trim() || null,
        bowlingStyle: input.bowlingStyle?.trim() || null,
        basePrice,
        status: 'AVAILABLE',
      },
    });

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'CREATE_PLAYER',
      entityType: 'PLAYER',
      entityId: created.id,
      details: { playerCode, name, category, basePrice },
    });

    return created;
  }

  async update(
    id: string,
    input: Partial<CreatePlayerInput>,
    actor: { id: string; displayName: string },
  ) {
    const existing = await this.prisma.player.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Player not found');

    if (existing.status === 'SOLD' || existing.status === 'IN_AUCTION') {
      throw new BadRequestException(
        `Cannot edit player while status is ${existing.status}.`,
      );
    }

    const data: any = {};
    if (input.name !== undefined) data.name = input.name.trim();
    if (input.employeeId !== undefined) {
      const empId = input.employeeId.trim();
      if (empId !== existing.employeeId) {
        const dup = await this.prisma.player.findUnique({
          where: { employeeId: empId },
        });
        if (dup) throw new ConflictException(`Employee ID ${empId} already exists.`);
      }
      data.employeeId = empId;
    }
    if (input.playerCode !== undefined) {
      const code = input.playerCode.trim().toUpperCase();
      if (code !== existing.playerCode) {
        const dup = await this.prisma.player.findUnique({
          where: { playerCode: code },
        });
        if (dup) throw new ConflictException(`Player ID ${code} already exists.`);
      }
      data.playerCode = code;
    }
    if (input.category !== undefined) {
      data.category = await this.normalizeCategory(input.category);
    }
    if (input.role !== undefined) {
      data.role = this.normalizeRole(input.role);
    }
    if (input.battingStyle !== undefined) {
      data.battingStyle = input.battingStyle?.trim() || null;
    }
    if (input.bowlingStyle !== undefined) {
      data.bowlingStyle = input.bowlingStyle?.trim() || null;
    }
    if (input.basePrice !== undefined) {
      if (input.basePrice < 0) {
        throw new BadRequestException('Base price cannot be negative.');
      }
      data.basePrice = input.basePrice;
    }
    if (input.photoUrl !== undefined) {
      data.photoUrl = input.photoUrl || null;
    }

    const updated = await this.prisma.player.update({
      where: { id },
      data,
    });

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'UPDATE_PLAYER',
      entityType: 'PLAYER',
      entityId: id,
      details: data,
    });

    return updated;
  }

  async updatePhoto(
    id: string,
    photoUrl: string,
    actor: { id: string; displayName: string },
  ) {
    const existing = await this.prisma.player.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Player not found');

    const updated = await this.prisma.player.update({
      where: { id },
      data: { photoUrl },
    });

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'UPLOAD_PLAYER_PHOTO',
      entityType: 'PLAYER',
      entityId: id,
      details: { photoUrl },
    });

    return updated;
  }

  async remove(id: string, actor: { id: string; displayName: string }) {
    const session = await this.prisma.auctionSession.findUnique({
      where: { id: 'active' },
    });
    if (session && session.status !== 'NOT_STARTED') {
      throw new BadRequestException(
        'Players cannot be deleted after the auction has begun.',
      );
    }

    const existing = await this.prisma.player.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Player not found');

    await this.prisma.$transaction([
      this.prisma.auctionBid.deleteMany({ where: { playerId: id } }),
      this.prisma.auctionResult.deleteMany({ where: { playerId: id } }),
      this.prisma.teamMember.deleteMany({ where: { playerId: id } }),
      this.prisma.auctionSession.updateMany({
        where: { currentPlayerId: id },
        data: {
          currentPlayerId: null,
          currentHighestBid: null,
          currentHighestTeamId: null,
          biddingActive: false,
        },
      }),
      this.prisma.player.delete({ where: { id } }),
    ]);

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'DELETE_PLAYER',
      entityType: 'PLAYER',
      entityId: id,
      details: { playerCode: existing.playerCode, name: existing.name },
    });

    return { deleted: true, id };
  }

  async bulkImport(
    fileBuffer: Buffer,
    actor: { id: string; displayName: string },
  ) {
    const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) {
      throw new BadRequestException('Uploaded spreadsheet has no sheets.');
    }
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(
      workbook.Sheets[firstSheet],
      { defval: '' },
    );
    if (!rows.length) {
      throw new BadRequestException('Uploaded file contains no player rows.');
    }

    const categoryConfigs = await this.prisma.playerCategoryConfig.findMany();
    const defaultPriceMap = new Map(
      categoryConfigs.map((c) => [c.code, c.defaultBasePrice]),
    );

    const created: any[] = [];
    const errors: Array<{ row: number; reason: string; raw: any }> = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const rowNum = i + 2;
      try {
        const name = String(
          r['Player Name'] ?? r['name'] ?? r['Name'] ?? '',
        ).trim();
        const employeeId = String(
          r['Employee ID'] ?? r['employeeId'] ?? r['EmployeeId'] ?? '',
        ).trim();
        const playerCodeRaw = String(
          r['Player ID'] ?? r['playerCode'] ?? r['PlayerId'] ?? '',
        ).trim();
        const categoryRaw = String(
          r['Category'] ?? r['Player Category'] ?? r['category'] ?? '',
        ).trim();
        const roleRaw = String(
          r['Cricket Role'] ?? r['Role'] ?? r['role'] ?? 'ALL_ROUNDER',
        ).trim();
        const battingStyle = String(
          r['Batting Style'] ?? r['battingStyle'] ?? '',
        ).trim();
        const bowlingStyle = String(
          r['Bowling Style'] ?? r['bowlingStyle'] ?? '',
        ).trim();
        const basePriceRaw =
          r['Base Price'] ?? r['basePrice'] ?? r['BasePrice'] ?? '';

        if (!name || !employeeId || !categoryRaw) {
          throw new Error(
            'Missing required fields (Player Name, Employee ID, Category).',
          );
        }

        const category = await this.normalizeCategory(categoryRaw);
        const role = this.normalizeRole(roleRaw);
        const dupEmp = await this.prisma.player.findUnique({
          where: { employeeId },
        });
        if (dupEmp) {
          throw new Error(`Duplicate Employee ID "${employeeId}".`);
        }

        const playerCode = playerCodeRaw
          ? playerCodeRaw.toUpperCase()
          : await this.generateNextPlayerCode();

        const dupCode = await this.prisma.player.findUnique({
          where: { playerCode },
        });
        if (dupCode) {
          throw new Error(`Duplicate Player ID "${playerCode}".`);
        }

        const parsedPrice = Number(basePriceRaw);
        const basePrice =
          basePriceRaw !== '' && !Number.isNaN(parsedPrice) && parsedPrice >= 0
            ? Math.round(parsedPrice)
            : (defaultPriceMap.get(category) ??
              CATEGORY_DEFAULTS[category as keyof typeof CATEGORY_DEFAULTS]
                ?.defaultBasePrice ??
              50);

        const player = await this.prisma.player.create({
          data: {
            playerCode,
            employeeId,
            name,
            category,
            role,
            battingStyle: battingStyle || null,
            bowlingStyle: bowlingStyle || null,
            basePrice,
            status: 'AVAILABLE',
          },
        });
        created.push(player);
      } catch (err: any) {
        errors.push({
          row: rowNum,
          reason: err?.message || 'Invalid row',
          raw: r,
        });
      }
    }

    await this.activity.log({
      userId: actor.id,
      actorName: actor.displayName,
      action: 'BULK_IMPORT_PLAYERS',
      entityType: 'PLAYER',
      details: { importedCount: created.length, errorCount: errors.length },
    });

    return {
      totalRows: rows.length,
      importedCount: created.length,
      errorCount: errors.length,
      errors,
      imported: created,
    };
  }

  getImportTemplateBuffer(): Buffer {
    const sampleRows = [
      {
        'Player ID': 'CPL-101',
        'Employee ID': 'EMP1001',
        'Player Name': 'Arun Kumar',
        Category: 'GOLD',
        'Cricket Role': 'ALL_ROUNDER',
        'Batting Style': 'Right-hand bat',
        'Bowling Style': 'Right-arm medium',
        'Base Price': 150,
      },
      {
        'Player ID': 'CPL-102',
        'Employee ID': 'EMP1002',
        'Player Name': 'Vikram Nair',
        Category: 'SILVER',
        'Cricket Role': 'BATSMAN',
        'Batting Style': 'Left-hand bat',
        'Bowling Style': '',
        'Base Price': 100,
      },
      {
        'Player ID': 'CPL-103',
        'Employee ID': 'EMP1003',
        'Player Name': 'Rajesh Menon',
        Category: 'MENTOR',
        'Cricket Role': 'BOWLER',
        'Batting Style': 'Right-hand bat',
        'Bowling Style': 'Right-arm offbreak',
        'Base Price': 100,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Players');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  }

  async exportPlayers(format: 'xlsx' | 'csv' = 'xlsx'): Promise<{
    buffer: Buffer;
    contentType: string;
    filename: string;
  }> {
    const players = await this.findAll({});
    const rows = players.map((p) => ({
      'Player ID': p.playerCode,
      'Employee ID': p.employeeId,
      'Player Name': p.name,
      Category: p.category,
      'Cricket Role': p.role,
      'Batting Style': p.battingStyle || '',
      'Bowling Style': p.bowlingStyle || '',
      'Base Price': p.basePrice,
      Status: p.status,
      'Sold Price': p.soldPrice ?? '',
      Team: p.team?.name ?? '',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Players');

    if (format === 'csv') {
      const csv = XLSX.utils.sheet_to_csv(ws);
      return {
        buffer: Buffer.from(csv, 'utf-8'),
        contentType: 'text/csv; charset=utf-8',
        filename: 'cpl-players.csv',
      };
    }

    return {
      buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }),
      contentType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: 'cpl-players.xlsx',
    };
  }
}
