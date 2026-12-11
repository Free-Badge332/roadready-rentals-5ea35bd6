import { Controller, Get, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import { ScopedDatabaseService } from '../database/scoped-database.service.js';

@ApiTags('Health')
@Controller()
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly scopedDbService: ScopedDatabaseService,
  ) {}

  @Get(['health', 'api/v1/health'])
  @ApiOperation({ summary: 'Backend service and database health check' })
  @ApiResponse({ status: 200, description: 'Service is healthy and database is connected' })
  async getHealth() {
    let databaseStatus = 'unknown';

    try {
      const db = this.scopedDbService.getRawDb();
      const res = await db.execute(sql`SELECT 1 as alive`);
      if (res && res.length > 0) {
        databaseStatus = 'connected';
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Health check database probe error: ${msg}`);
      databaseStatus = 'degraded_or_unreachable';
    }

    return {
      status: databaseStatus === 'connected' ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: this.configService.get<string>('NODE_ENV', 'development'),
      version: '1.0.0',
      database: databaseStatus,
    };
  }
}
