import { BadRequestException, Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import * as PDFDocument from 'pdfkit';
import { PrismaService } from '../prisma/prisma.service';
import { PLAYER_CATEGORIES } from '../common/constants';

export type ReportType =
  | 'complete-players'
  | 'team-squads'
  | 'team-budgets'
  | 'category-players'
  | 'sold-unsold'
  | 'highest-priced'
  | 'bidding-history'
  | 'final-composition';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async generateReportData(type: ReportType): Promise<{
    title: string;
    columns: string[];
    rows: Record<string, any>[];
  }> {
    const [players, teams, composition, , bids, settings, categories] =
      await Promise.all([
        this.prisma.player.findMany({
          include: { team: true },
          orderBy: [{ category: 'asc' }, { playerCode: 'asc' }],
        }),
        this.prisma.team.findMany({
          include: {
            members: {
              include: { player: true },
              orderBy: [{ memberType: 'asc' }, { acquiredAt: 'asc' }],
            },
          },
          orderBy: { teamCode: 'asc' },
        }),
        this.prisma.teamComposition.findUnique({ where: { id: 'default' } }),
        this.prisma.auctionResult.findMany({
          include: { winningTeam: true },
          orderBy: { auctionedAt: 'desc' },
        }),
        this.prisma.auctionBid.findMany({
          include: { team: true },
          orderBy: [{ createdAt: 'desc' }, { sequenceNo: 'desc' }],
        }),
        this.prisma.auctionSetting.findUnique({ where: { id: 'default' } }),
        this.prisma.playerCategoryConfig.findMany({
          orderBy: { sortOrder: 'asc' },
        }),
      ]);

    const playersById = new Map(players.map((p) => [p.id, p]));
    const tournament = settings?.tournamentName || 'vThink Premier League';

    switch (type) {
      case 'complete-players': {
        return {
          title: `${tournament} - Complete Player Auction Report`,
          columns: [
            'Player ID',
            'Employee ID',
            'Player Name',
            'Category',
            'Cricket Role',
            'Base Price',
            'Status',
            'Final Price',
            'Winning Team',
          ],
          rows: players.map((p) => ({
            'Player ID': p.playerCode,
            'Employee ID': p.employeeId,
            'Player Name': p.name,
            Category: p.category,
            'Cricket Role': p.role,
            'Base Price': p.basePrice,
            Status: p.status,
            'Final Price': p.soldPrice ?? '-',
            'Winning Team': p.team?.name ?? '-',
          })),
        };
      }

      case 'team-squads': {
        const rows: Record<string, any>[] = [];
        for (const t of teams) {
          for (const m of t.members) {
            rows.push({
              'Team Code': t.teamCode,
              'Team Name': t.name,
              Captain: t.captainName,
              'Member Type': m.memberType,
              'Player Name': m.memberName,
              'Employee ID': m.employeeId || '-',
              Category: m.category,
              Role: m.cricketRole || '-',
              'Purchase Price': m.purchasePrice,
            });
          }
        }
        return {
          title: `${tournament} - Team-wise Squad Report`,
          columns: [
            'Team Code',
            'Team Name',
            'Captain',
            'Member Type',
            'Player Name',
            'Employee ID',
            'Category',
            'Role',
            'Purchase Price',
          ],
          rows,
        };
      }

      case 'team-budgets': {
        return {
          title: `${tournament} - Team-wise Budget Report`,
          columns: [
            'Team Code',
            'Team Name',
            'Captain',
            'Initial Budget',
            'Total Spent',
            'Remaining Budget',
            'Players Bought',
            'Total Squad Size',
          ],
          rows: teams.map((t) => ({
            'Team Code': t.teamCode,
            'Team Name': t.name,
            Captain: t.captainName,
            'Initial Budget': t.initialBudget,
            'Total Spent': t.initialBudget - t.remainingBudget,
            'Remaining Budget': t.remainingBudget,
            'Players Bought': t.members.filter((m) => m.memberType === 'PLAYER')
              .length,
            'Total Squad Size': `${t.members.length} / ${composition?.totalTeamSize ?? 8}`,
          })),
        };
      }

      case 'category-players': {
        const catCodes = categories.length
          ? categories.map((c) => c.code)
          : [...PLAYER_CATEGORIES];
        const rows = catCodes.map((cat) => {
          const list = players.filter((p) => p.category === cat);
          const sold = list.filter((p) => p.status === 'SOLD');
          const totalValue = sold.reduce((s, p) => s + (p.soldPrice || 0), 0);
          return {
            Category: cat,
            'Total Registered': list.length,
            Sold: sold.length,
            Unsold: list.filter((p) => p.status === 'UNSOLD').length,
            Available: list.filter((p) => p.status === 'AVAILABLE').length,
            'Total Spend (Pts)': totalValue,
            'Average Price': sold.length
              ? Math.round(totalValue / sold.length)
              : 0,
          };
        });
        return {
          title: `${tournament} - Category-wise Player Report`,
          columns: [
            'Category',
            'Total Registered',
            'Sold',
            'Unsold',
            'Available',
            'Total Spend (Pts)',
            'Average Price',
          ],
          rows,
        };
      }

      case 'sold-unsold': {
        const filtered = players.filter(
          (p) => p.status === 'SOLD' || p.status === 'UNSOLD',
        );
        return {
          title: `${tournament} - Sold and Unsold Player Report`,
          columns: [
            'Player ID',
            'Player Name',
            'Category',
            'Role',
            'Base Price',
            'Result Status',
            'Sold Price',
            'Team',
          ],
          rows: filtered.map((p) => ({
            'Player ID': p.playerCode,
            'Player Name': p.name,
            Category: p.category,
            Role: p.role,
            'Base Price': p.basePrice,
            'Result Status': p.status,
            'Sold Price': p.soldPrice ?? '-',
            Team: p.team?.name ?? '-',
          })),
        };
      }

      case 'highest-priced': {
        const sold = players
          .filter((p) => p.status === 'SOLD')
          .sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0));
        return {
          title: `${tournament} - Highest-Priced Players Report`,
          columns: [
            'Rank',
            'Player ID',
            'Player Name',
            'Category',
            'Role',
            'Base Price',
            'Sold Price',
            'Winning Team',
          ],
          rows: sold.map((p, idx) => ({
            Rank: idx + 1,
            'Player ID': p.playerCode,
            'Player Name': p.name,
            Category: p.category,
            Role: p.role,
            'Base Price': p.basePrice,
            'Sold Price': p.soldPrice ?? 0,
            'Winning Team': p.team?.name ?? '-',
          })),
        };
      }

      case 'bidding-history': {
        return {
          title: `${tournament} - Complete Bidding History`,
          columns: [
            'Timestamp',
            'Player ID',
            'Player Name',
            'Category',
            'Bidding Team',
            'Bid Amount',
            'Sequence',
            'Status',
          ],
          rows: bids.flatMap((b) => {
            const player = playersById.get(b.playerId);
            if (!player) return [];
            return [
              {
                Timestamp: new Date(b.createdAt).toLocaleString(),
                'Player ID': player.playerCode,
                'Player Name': player.name,
                Category: player.category,
                'Bidding Team': b.team.name,
                'Bid Amount': b.bidAmount,
                Sequence: b.sequenceNo,
                Status: b.isUndone ? 'UNDONE' : 'ACCEPTED',
              },
            ];
          }),
        };
      }

      case 'final-composition': {
        const comp = composition ?? {
          totalTeamSize: 8,
          captainCount: 1,
          mentorCount: 1,
          goldCount: 2,
          silverCount: 2,
          bronzeCount: 2,
          categoryQuotasJson: '{"RED":2,"WHITE":2,"YELLOW":2,"BLUE":1,"GREEN":0}',
        };
        let quotas: Record<string, number> = {
          RED: comp.goldCount,
          WHITE: comp.silverCount,
          YELLOW: comp.bronzeCount,
          BLUE: comp.mentorCount,
          GREEN: 0,
        };
        if (comp.categoryQuotasJson) {
          try {
            quotas = JSON.parse(comp.categoryQuotasJson);
          } catch {
            // fallback
          }
        }
        const catCols = categories.map((c) => `${c.code} Slot`);
        return {
          title: `${tournament} - Final Tournament Team Composition Report`,
          columns: [
            'Team',
            'Captain',
            'Captain Slot',
            ...catCols,
            'Squad Progress',
            'Remaining Budget',
          ],
          rows: teams.map((t) => {
            const count = (cat: string) =>
              t.members.filter((m) => m.category === cat).length;
            const row: Record<string, any> = {
              Team: t.name,
              Captain: t.captainName,
              'Captain Slot': `${count('CAPTAIN')} / ${comp.captainCount}`,
            };
            for (const c of categories) {
              row[`${c.code} Slot`] = `${count(c.code)} / ${quotas[c.code] ?? 0}`;
            }
            row['Squad Progress'] = `${t.members.length} / ${comp.totalTeamSize}`;
            row['Remaining Budget'] = t.remainingBudget;
            return row;
          }),
        };
      }

      default:
        throw new BadRequestException(`Unknown report type: ${type}`);
    }
  }

  async exportReport(
    type: ReportType,
    format: 'xlsx' | 'csv' | 'pdf',
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    const report = await this.generateReportData(type);

    if (format === 'xlsx' || format === 'csv') {
      const ws = XLSX.utils.json_to_sheet(
        report.rows.length
          ? report.rows
          : [
              Object.fromEntries(report.columns.map((c) => [c, 'No data'])),
            ],
      );
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Report');

      if (format === 'csv') {
        const csv = XLSX.utils.sheet_to_csv(ws);
        return {
          buffer: Buffer.from(csv, 'utf-8'),
          contentType: 'text/csv; charset=utf-8',
          filename: `${type}.csv`,
        };
      }

      return {
        buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }),
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `${type}.xlsx`,
      };
    }

    // PDF generation using pdfkit
    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        layout: 'landscape',
        size: 'A4',
        margin: 32,
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(16).fillColor('#0f172a').text(report.title);
      doc
        .fontSize(9)
        .fillColor('#475569')
        .text(`Generated on ${new Date().toLocaleString()}`);
      doc.moveDown(1);

      const pageWidth = doc.page.width - 64;
      const colWidth = pageWidth / Math.max(report.columns.length, 1);

      const drawRow = (values: string[], isHeader = false) => {
        if (doc.y > doc.page.height - 50) {
          doc.addPage({ layout: 'landscape', size: 'A4', margin: 32 });
        }
        const y = doc.y;
        if (isHeader) {
          doc
            .rect(32, y - 3, pageWidth, 18)
            .fill('#0f172a');
          doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8);
        } else {
          doc.fillColor('#1e293b').font('Helvetica').fontSize(8);
        }

        values.forEach((val, idx) => {
          doc.text(String(val ?? ''), 35 + idx * colWidth, y, {
            width: colWidth - 6,
            height: 14,
            ellipsis: true,
          });
        });

        doc.y = y + 18;
        if (!isHeader) {
          doc
            .moveTo(32, doc.y - 3)
            .lineTo(32 + pageWidth, doc.y - 3)
            .strokeColor('#e2e8f0')
            .lineWidth(0.5)
            .stroke();
        }
      };

      drawRow(report.columns, true);
      if (report.rows.length === 0) {
        doc.moveDown(0.5);
        doc.fontSize(10).fillColor('#64748b').text('No records available.');
      } else {
        for (const r of report.rows) {
          drawRow(report.columns.map((c) => String(r[c] ?? '')));
        }
      }

      doc.end();
    });

    return {
      buffer,
      contentType: 'application/pdf',
      filename: `${type}.pdf`,
    };
  }
}
