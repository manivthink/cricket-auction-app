import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { AuctionController } from './auction.controller';
import { AuctionGateway } from './auction.gateway';
import { AuctionService } from './auction.service';
import { PublicController } from './public.controller';

@Module({
  imports: [SettingsModule],
  controllers: [AuctionController, PublicController],
  providers: [AuctionService, AuctionGateway],
  exports: [AuctionService, AuctionGateway],
})
export class AuctionModule {}
