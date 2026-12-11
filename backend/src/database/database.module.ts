import { Module, Global, OnModuleDestroy, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import type { Sql } from 'postgres';
import * as schema from './schema/index.js';
import { DRIZZLE_DB, POSTGRES_CLIENT } from './database.constants.js';
import { ScopedDatabaseService } from './scoped-database.service.js';

@Global()
@Module({
  providers: [
    {
      provide: POSTGRES_CLIENT,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): Sql => {
        const isTest = configService.get<string>('NODE_ENV') === 'test';
        const connectionString = configService.get<string>('DATABASE_APP_ROLE_URL');

        if (!connectionString) {
          if (isTest) {
            return postgres('postgresql://faydarent_app:test@localhost:5432/test_db', {
              max: 2,
              idle_timeout: 20,
              connect_timeout: 10,
            });
          }
          throw new Error(
            'DATABASE_APP_ROLE_URL is required for runtime database operations. Administrative DATABASE_URL cannot be used as a runtime fallback.',
          );
        }

        return postgres(connectionString, {
          max: 15,
          idle_timeout: 20,
          connect_timeout: 10,
        });
      },
    },
    {
      provide: DRIZZLE_DB,
      inject: [POSTGRES_CLIENT],
      useFactory: (client: Sql): PostgresJsDatabase<typeof schema> => {
        return drizzle(client, { schema });
      },
    },
    ScopedDatabaseService,
  ],
  exports: [DRIZZLE_DB, POSTGRES_CLIENT, ScopedDatabaseService],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor(@Inject(POSTGRES_CLIENT) private readonly client: Sql) {}

  async onModuleDestroy() {
    await this.client.end({ timeout: 5 });
  }
}
