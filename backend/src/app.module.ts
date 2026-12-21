import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { ActivityModule } from './activity/activity.module';
import { AuthModule } from './auth/auth.module';
import { SettingsModule } from './settings/settings.module';
import { PlayersModule } from './players/players.module';
import { TeamsModule } from './teams/teams.module';
import { AuctionModule } from './auction/auction.module';
import { ReportsModule } from './reports/reports.module';

@Module({
  imports: [
    PrismaModule,
    ActivityModule,
    AuthModule,
    SettingsModule,
    PlayersModule,
    TeamsModule,
    AuctionModule,
    ReportsModule,
  ],
})
export class AppModule {}
