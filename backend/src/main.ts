import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { existsSync, mkdirSync } from 'fs';
import { AppModule } from './app.module';

async function bootstrap() {
  const uploadsPlayers = join(process.cwd(), 'uploads', 'players');
  const uploadsTeams = join(process.cwd(), 'uploads', 'teams');
  if (!existsSync(uploadsPlayers)) mkdirSync(uploadsPlayers, { recursive: true });
  if (!existsSync(uploadsTeams)) mkdirSync(uploadsTeams, { recursive: true });

  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.enableCors({
    origin: true,
    credentials: true,
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/uploads/',
  });

  const port = process.env.PORT || 3001;
  await app.listen(port);
  console.log(`Company Cricket Auction API running on http://localhost:${port}`);
}
bootstrap();
