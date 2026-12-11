import { z, ZodIssue } from 'zod';

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().default(3000),
    FRONTEND_URL: z.string().default('http://localhost:8080'),

    // Supabase Configuration
    SUPABASE_URL: z.string().url().optional(),
    SUPABASE_PROJECT_ID: z.string().optional(),
    SUPABASE_ANON_KEY: z.string().optional(),
    SUPABASE_PUBLISHABLE_KEY: z.string().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),

    // Database Connection
    DATABASE_URL: z.string().optional(),
    DATABASE_APP_ROLE_URL: z.string().optional(),

    // Auth / Cryptographic Settings
    JWT_SIGNING_ALGORITHM: z.enum(['ES256', 'RS256']).default('ES256'),
    JWT_CLOCK_TOLERANCE_SECONDS: z.coerce.number().default(60),
    ENABLE_LEGACY_HS256_FALLBACK: z
      .preprocess((val) => {
        if (val === undefined || val === '') return false;
        if (val === true || val === 'true') return true;
        if (val === false || val === 'false') return false;
        return val;
      }, z.boolean({ message: 'ENABLE_LEGACY_HS256_FALLBACK must be boolean or "true"/"false"' }))
      .default(false),
    LEGACY_AUTH_TIMEOUT_MS: z.coerce.number().default(5000),

    // Cloudinary
    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional(),

    // Fayda eSignet Configuration
    FAYDA_CLIENT_ID: z.string().optional(),
    FAYDA_AUTHORIZATION_ENDPOINT: z.string().url().default('https://esignet.ida.fayda.et/authorize'),
    FAYDA_TOKEN_ENDPOINT: z.string().url().default('https://esignet.ida.fayda.et/v1/esignet/oauth/v2/token'),
    FAYDA_USERINFO_ENDPOINT: z.string().url().default('https://esignet.ida.fayda.et/v1/esignet/oidc/userinfo'),
    FAYDA_REDIRECT_URI: z.string().url().default('http://localhost:3000/callback'),
    FAYDA_PRIVATE_KEY_BASE64: z.string().optional(),
    FAYDA_HMAC_SALT: z.string().default('faydarent-development-hmac-salt-change-in-production'),

    // Booking Pricing Configuration
    RENTER_SERVICE_FEE_PERCENT: z.coerce.number().min(0).max(100).default(0),

    // Chapa Payment Gateway (Sandbox / Live)
    CHAPA_SECRET_KEY: z.string().optional(),
    CHAPA_PUBLIC_KEY: z.string().optional(),
    CHAPA_WEBHOOK_SECRET: z.string().optional(),
    CHAPA_API_URL: z.string().url().default('https://api.chapa.co/v1'),

    // Handover & Settlement
    DISPUTE_WINDOW_HOURS: z.coerce.number().min(1).max(720).default(24),
    DATA_ENCRYPTION_KEY: z.string().default('faydarent-development-encryption-key-32b'),
  })
  .superRefine((data, ctx) => {
    // Test mode allows safe test fallbacks so unit tests remain fully usable
    if (data.NODE_ENV === 'test') {
      if (!data.SUPABASE_URL) {
        data.SUPABASE_URL = 'https://dev-project.supabase.co';
      }
      if (!data.SUPABASE_PROJECT_ID) {
        data.SUPABASE_PROJECT_ID = 'dev-project';
      }
      if (!data.DATABASE_APP_ROLE_URL) {
        data.DATABASE_APP_ROLE_URL =
          'postgresql://faydarent_app:test@localhost:5432/test_db';
      }
      if (!data.DATABASE_URL) {
        data.DATABASE_URL = 'postgresql://postgres:test@localhost:5432/test_db';
      }
      return;
    }

    // Non-test environments (development and production):
    if (!data.SUPABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SUPABASE_URL'],
        message: 'SUPABASE_URL is required for non-test environments',
      });
    }

    if (!data.SUPABASE_PROJECT_ID) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SUPABASE_PROJECT_ID'],
        message: 'SUPABASE_PROJECT_ID is required for non-test environments',
      });
    }

    if (!data.DATABASE_APP_ROLE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_APP_ROLE_URL'],
        message:
          'DATABASE_APP_ROLE_URL is required for runtime database operations (least-privilege faydarent_app role)',
      });
    }

    // Production environment hardening:
    if (data.NODE_ENV === 'production') {
      const allowDevInProd = process.env.ALLOW_DEV_SUPABASE_IN_PROD === 'true';
      if (
        !allowDevInProd &&
        data.SUPABASE_URL &&
        (data.SUPABASE_URL.includes('dev-project') ||
          data.SUPABASE_URL.includes('localhost') ||
          data.SUPABASE_URL.includes('127.0.0.1') ||
          data.SUPABASE_URL.includes('vxuyvctvgaqxmtrmldeq'))
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SUPABASE_URL'],
          message:
            'Production SUPABASE_URL cannot use development or localhost placeholders',
        });
      }

      if (
        !allowDevInProd &&
        data.SUPABASE_PROJECT_ID &&
        (data.SUPABASE_PROJECT_ID === 'dev-project' ||
          data.SUPABASE_PROJECT_ID === 'vxuyvctvgaqxmtrmldeq')
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SUPABASE_PROJECT_ID'],
          message: 'Production SUPABASE_PROJECT_ID cannot use development placeholders',
        });
      }

      if (
        data.DATABASE_APP_ROLE_URL &&
        (data.DATABASE_APP_ROLE_URL.includes('localhost') ||
          data.DATABASE_APP_ROLE_URL.includes('127.0.0.1'))
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_APP_ROLE_URL'],
          message: 'Production DATABASE_APP_ROLE_URL cannot point to localhost',
        });
      }

      if (
        data.DATABASE_URL &&
        (data.DATABASE_URL.includes('localhost') ||
          data.DATABASE_URL.includes('127.0.0.1'))
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_URL'],
          message: 'Production DATABASE_URL cannot point to localhost',
        });
      }
    }
  });

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const errorMessages = result.error.issues
      .map((issue: ZodIssue) => `${issue.path.join('.')}: ${issue.message}`)
      .join(', ');
    throw new Error(`Environment validation failed: ${errorMessages}`);
  }
  return result.data;
}
