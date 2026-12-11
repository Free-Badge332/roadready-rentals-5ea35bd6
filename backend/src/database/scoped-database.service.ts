import { Injectable, Inject, BadRequestException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from './schema/index.js';
import { DRIZZLE_DB } from './database.constants.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class ScopedDatabaseService {
  constructor(
    @Inject(DRIZZLE_DB)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  /**
   * Executes a database query callback strictly within the authenticated user's RLS session context.
   * Enforces:
   * 1. Validates userId is a valid UUID
   * 2. SET LOCAL ROLE authenticated;
   * 3. SET LOCAL "request.jwt.claims" = JSON with sub & role consumed by auth.uid()
   * 4. Connection pool safety: Transaction boundaries guarantee LOCAL settings automatically revert upon COMMIT or ROLLBACK.
   */
  async withUserContext<T>(
    userId: string,
    callback: (tx: PostgresJsDatabase<typeof schema>) => Promise<T>,
  ): Promise<T> {
    if (!userId || !UUID_REGEX.test(userId)) {
      throw new BadRequestException(`Invalid user ID format: must be a valid UUID`);
    }

    return await this.db.transaction(async (tx) => {
      // Switch role to authenticated for RLS enforcement
      await tx.execute(sql`SET LOCAL ROLE authenticated`);

      // Inject validated claims into PostgreSQL transaction-local configuration
      const claims = JSON.stringify({ sub: userId, role: 'authenticated' });
      await tx.execute(
        sql`SELECT set_config('request.jwt.claims', ${claims}, true)`,
      );

      return await callback(tx as unknown as PostgresJsDatabase<typeof schema>);
    });
  }

  /**
   * Executes a database query callback under the anonymous role context for public operations.
   */
  async withAnonContext<T>(
    callback: (tx: PostgresJsDatabase<typeof schema>) => Promise<T>,
  ): Promise<T> {
    return await this.db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL ROLE anon`);
      await tx.execute(
        sql`SELECT set_config('request.jwt.claims', '{"role":"anon"}', true)`,
      );
      return await callback(tx as unknown as PostgresJsDatabase<typeof schema>);
    });
  }

  /**
   * Unscoped database handle for internal backend operations and health queries.
   */
  getRawDb(): PostgresJsDatabase<typeof schema> {
    return this.db;
  }
}
