import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TeamsService } from './teams.service';

class CreateTeamDto {
  @IsOptional()
  @IsString()
  teamCode?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  primaryColor?: string;

  @IsOptional()
  @IsString()
  captainName?: string;

  @IsOptional()
  @IsString()
  captainEmployeeId?: string;

  @IsOptional()
  @IsString()
  captainPhotoUrl?: string;

  @IsOptional()
  @IsString()
  captainPlayerId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(100)
  initialBudget?: number;
}

class UpdateTeamDto {
  @IsOptional()
  @IsString()
  teamCode?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  primaryColor?: string;

  @IsOptional()
  @IsString()
  captainName?: string;

  @IsOptional()
  @IsString()
  captainEmployeeId?: string;

  @IsOptional()
  @IsString()
  captainPhotoUrl?: string;

  @IsOptional()
  @IsString()
  captainPlayerId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(100)
  initialBudget?: number;
}

const teamLogoStorage = diskStorage({
  destination: join(process.cwd(), 'uploads', 'teams'),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `team-${unique}${extname(file.originalname) || '.png'}`);
  },
});

@Controller('teams')
@UseGuards(JwtAuthGuard)
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Get()
  findAll() {
    return this.teamsService.findAllWithSquads();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.teamsService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateTeamDto, @Req() req: any) {
    return this.teamsService.create(dto, req.user);
  }

  @Post(':id/logo')
  @UseInterceptors(
    FileInterceptor('logo', {
      storage: teamLogoStorage,
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadLogo(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: any,
  ) {
    if (!file) throw new BadRequestException('Logo image file is required.');
    return this.teamsService.updateLogo(
      id,
      `/uploads/teams/${file.filename}`,
      req.user,
    );
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTeamDto,
    @Req() req: any,
  ) {
    return this.teamsService.update(id, dto, req.user);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    return this.teamsService.remove(id, req.user);
  }
}
