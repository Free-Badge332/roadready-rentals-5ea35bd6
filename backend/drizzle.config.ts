import { defineConfig } from 'drizzle-kit';

const databaseUrl =
  process.env.DATABASE_URL ||
  (process.env.NODE_ENV === 'test'
    ? 'postgresql://postgres:test@localhost:5432/test_db'
    : undefined);

if (!databaseUrl) {
  throw new Error(
    'DATABASE_URL environment variable is required to execute Drizzle migrations as the administrative postgres user. It must not silently fall back to a local database.',
  );
}

export default defineConfig({
  schema: './src/database/schema/index.ts',
  out: './drizzle/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: databaseUrl,
  },
});
