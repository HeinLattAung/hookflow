import { resolve } from 'node:path';
import { parseWorkerEnv } from '@hookflow/config';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RedisService } from './redis/redis.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolve(import.meta.dirname, '../../../.env'),
      validate: parseWorkerEnv,
    }),
  ],
  providers: [RedisService],
})
export class AppModule {}
