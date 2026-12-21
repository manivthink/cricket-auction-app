import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ActivityService } from '../activity/activity.service';
import { AuctionService } from './auction.service';

class SelectPlayerDto {
  @IsString()
  playerId: string;

  @IsOptional()
  @IsBoolean()
  autoStartBidding?: boolean;
}

class RecordBidDto {
  @IsString()
  teamId: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  bidAmount: number;
}

class RevertSaleDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

class UpdateCategorySequenceDto {
  @IsArray()
  @IsString({ each: true })
  categorySequence: string[];
}

@Controller('auction')
@UseGuards(JwtAuthGuard)
export class AuctionController {
  constructor(
    private readonly auctionService: AuctionService,
    private readonly activityService: ActivityService,
  ) {}

  @Get('state')
  getState() {
    return this.auctionService.getFullState();
  }

  @Get('history')
  getHistory() {
    return this.auctionService.getAuctionHistory();
  }

  @Get('activity')
  getActivity(@Query('limit') limit?: string) {
    return this.activityService.list(limit ? Number(limit) : 100);
  }

  @Post('start')
  startAuction(@Req() req: any) {
    return this.auctionService.startAuction(req.user);
  }

  @Post('pause')
  pauseAuction(@Req() req: any) {
    return this.auctionService.pauseAuction(req.user);
  }

  @Post('resume')
  resumeAuction(@Req() req: any) {
    return this.auctionService.resumeAuction(req.user);
  }

  @Post('select-player')
  selectPlayer(@Body() dto: SelectPlayerDto, @Req() req: any) {
    return this.auctionService.selectPlayer(
      dto.playerId,
      dto.autoStartBidding ?? false,
      req.user,
    );
  }

  @Post('start-bidding')
  startBidding(@Req() req: any) {
    return this.auctionService.startBidding(req.user);
  }

  @Post('bid')
  recordBid(@Body() dto: RecordBidDto, @Req() req: any) {
    return this.auctionService.recordBid(dto.teamId, dto.bidAmount, req.user);
  }

  @Post('undo-bid')
  undoBid(@Req() req: any) {
    return this.auctionService.undoLastBid(req.user);
  }

  @Post('sold')
  confirmSold(@Req() req: any) {
    return this.auctionService.confirmSold(req.user);
  }

  @Post('unsold')
  markUnsold(@Req() req: any) {
    return this.auctionService.markUnsold(req.user);
  }

  @Post('skip')
  skipPlayer(@Req() req: any) {
    return this.auctionService.skipOrCancelPlayer('SKIP', req.user);
  }

  @Post('cancel-player')
  cancelPlayer(@Req() req: any) {
    return this.auctionService.skipOrCancelPlayer('CANCEL', req.user);
  }

  @Post('reauction/:playerId')
  reauctionPlayer(@Param('playerId') playerId: string, @Req() req: any) {
    return this.auctionService.reauctionPlayer(playerId, req.user);
  }

  @Post('reauction-all')
  reauctionAll(@Req() req: any) {
    return this.auctionService.reauctionAllUnsold(req.user);
  }

  @Post('revert-sale/:resultId')
  revertSale(
    @Param('resultId') resultId: string,
    @Body() dto: RevertSaleDto,
    @Req() req: any,
  ) {
    return this.auctionService.revertSale(
      resultId,
      dto.reason || '',
      req.user,
    );
  }

  @Post('complete')
  completeAuction(@Req() req: any) {
    return this.auctionService.completeAuction(req.user);
  }

  @Post('reset')
  resetAuction(@Req() req: any) {
    return this.auctionService.resetAuction(req.user);
  }

  @Post('category-sequence')
  updateCategorySequence(
    @Body() dto: UpdateCategorySequenceDto,
    @Req() req: any,
  ) {
    return this.auctionService.updateCategorySequence(
      dto.categorySequence,
      req.user,
    );
  }

  @Post('broadcast')
  syncBroadcast() {
    return this.auctionService.syncBroadcast();
  }
}
