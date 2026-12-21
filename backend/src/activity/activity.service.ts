import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    userId?: string | null;
    actorName: string;
    action: string;
    entityType: string;
    entityId?: string | null;
    details?: Record<string, unknown> | string | null;
  }) {
    const detailsText =
      typeof params.details === 'string'
        ? params.details
        : params.details
          ? JSON.stringify(params.details)
          : null;

    return this.prisma.activityLog.create({
      data: {
        userId: params.userId ?? null,
        actorName: params.actorName,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        details: detailsText,
      },
    });
  }

  async list(limit = 100) {
    return this.prisma.activityLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 500),
    });
  }
}
