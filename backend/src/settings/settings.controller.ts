import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SettingsService } from './settings.service';

class UpdateSettingsDto {
  @IsOptional()
  @IsString()
  tournamentName?: string;

  @IsOptional()
  @IsInt()
  @Min(100)
  defaultBudget?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  minBidIncrement?: number;

  @IsOptional()
  @IsInt()
  @Min(100)
  maxBudget?: number;

  @IsOptional()
  @IsArray()
  quickIncrements?: number[];

  @IsOptional()
  @IsArray()
  categorySequence?: string[];

  @IsOptional()
  @IsBoolean()
  allowUnsoldReauction?: boolean;

  @IsOptional()
  @IsBoolean()
  applyBudgetToAllTeams?: boolean;
}

class UpdateCompositionDto {
  @IsInt()
  @Min(2)
  totalTeamSize: number;

  @IsInt()
  @Min(1)
  captainCount: number;

  @IsOptional()
  @IsObject()
  categoryQuotas?: Record<string, number>;

  @IsOptional()
  @IsInt()
  @Min(0)
  mentorCount?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  goldCount?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  silverCount?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  bronzeCount?: number;
}

class CreateCategoryDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  defaultBasePrice: number;

  @IsOptional()
  @IsString()
  colorHex?: string;
}

class UpdateCategoryDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  defaultBasePrice?: number;

  @IsOptional()
  @IsString()
  colorHex?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  applyToExistingPlayers?: boolean;
}

@Controller('settings')
@UseGuards(JwtAuthGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  getAllConfig() {
    return this.settingsService.getAllConfig();
  }

  @Patch('auction')
  updateAuctionSettings(@Body() dto: UpdateSettingsDto, @Req() req: any) {
    return this.settingsService.updateAuctionSettings(dto, req.user);
  }

  @Patch('composition')
  updateTeamComposition(@Body() dto: UpdateCompositionDto, @Req() req: any) {
    return this.settingsService.updateTeamComposition(dto, req.user);
  }

  @Post('categories')
  createCategory(@Body() dto: CreateCategoryDto, @Req() req: any) {
    return this.settingsService.createCategory(dto, req.user);
  }

  @Patch('categories/:code')
  updateCategory(
    @Param('code') code: string,
    @Body() dto: UpdateCategoryDto,
    @Req() req: any,
  ) {
    return this.settingsService.updateCategoryConfig(code, dto, req.user);
  }

  @Delete('categories/:code')
  deleteCategory(
    @Param('code') code: string,
    @Req() req: any,
    @Query('reassignTo') reassignTo?: string,
    @Query('deletePlayers') deletePlayers?: string,
  ) {
    return this.settingsService.deleteCategory(code, req.user, {
      reassignTo,
      deletePlayers: deletePlayers === 'true',
    });
  }
}
