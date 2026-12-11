import { describe, it, expect } from 'vitest';
import { validateEnv } from '../src/config/env.schema.js';

describe('Environment Configuration Schema Validation (env.schema.ts)', () => {
  const baseValidDevConfig = {
    NODE_ENV: 'development',
    PORT: '3000',
    FRONTEND_URL: 'http://localhost:5173',
    SUPABASE_URL: 'https://dev-project.supabase.co',
    SUPABASE_PROJECT_ID: 'dev-project',
    DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/postgres',
    DATABASE_APP_ROLE_URL: 'postgresql://faydarent_app:password@localhost:5432/postgres',
    JWT_SIGNING_ALGORITHM: 'ES256',
  };

  describe('Non-test environment credential requirements', () => {
    it('should fail when DATABASE_APP_ROLE_URL is missing in development', () => {
      const { DATABASE_APP_ROLE_URL, ...invalidConfig } = baseValidDevConfig;
      expect(() => validateEnv(invalidConfig)).toThrow(/DATABASE_APP_ROLE_URL is required/);
    });

    it('should succeed when DATABASE_URL is omitted (runtime does not require migration credentials)', () => {
      const { DATABASE_URL, ...runtimeOnlyConfig } = baseValidDevConfig;
      const config = validateEnv(runtimeOnlyConfig);
      expect(config.DATABASE_APP_ROLE_URL).toBeDefined();
      expect(config.DATABASE_URL).toBeUndefined();
    });

    it('should fail when SUPABASE_URL is missing in development', () => {
      const { SUPABASE_URL, ...invalidConfig } = baseValidDevConfig;
      expect(() => validateEnv(invalidConfig)).toThrow(/SUPABASE_URL is required/);
    });

    it('should fail when SUPABASE_PROJECT_ID is missing in development', () => {
      const { SUPABASE_PROJECT_ID, ...invalidConfig } = baseValidDevConfig;
      expect(() => validateEnv(invalidConfig)).toThrow(/SUPABASE_PROJECT_ID is required/);
    });

    it('should allow test environment to boot cleanly with defaults', () => {
      const testConfig = validateEnv({ NODE_ENV: 'test' });
      expect(testConfig.NODE_ENV).toBe('test');
      expect(testConfig.SUPABASE_URL).toBe('https://dev-project.supabase.co');
      expect(testConfig.DATABASE_APP_ROLE_URL).toBeDefined();
    });
  });

  describe('Production environment hardening gates', () => {
    const validProdConfig = {
      NODE_ENV: 'production',
      PORT: '3000',
      FRONTEND_URL: 'https://faydarent.com',
      SUPABASE_URL: 'https://prod-project-ref.supabase.co',
      SUPABASE_PROJECT_ID: 'prod-project-ref',
      DATABASE_URL: 'postgresql://postgres.prod-ref:secure_pass@aws-0-eu-central-1.pooler.supabase.com:5432/postgres',
      DATABASE_APP_ROLE_URL: 'postgresql://faydarent_app.prod-ref:secure_pass@aws-0-eu-central-1.pooler.supabase.com:5432/postgres',
      JWT_SIGNING_ALGORITHM: 'RS256',
    };

    it('should pass validation for a hardened production configuration', () => {
      const config = validateEnv(validProdConfig);
      expect(config.NODE_ENV).toBe('production');
      expect(config.JWT_SIGNING_ALGORITHM).toBe('RS256');
    });

    it('should reject production config using localhost in DATABASE_APP_ROLE_URL', () => {
      expect(() =>
        validateEnv({
          ...validProdConfig,
          DATABASE_APP_ROLE_URL: 'postgresql://faydarent_app:pass@localhost:5432/postgres',
        }),
      ).toThrow(/Production DATABASE_APP_ROLE_URL cannot point to localhost/);
    });

    it('should reject production config using localhost in DATABASE_URL', () => {
      expect(() =>
        validateEnv({
          ...validProdConfig,
          DATABASE_URL: 'postgresql://postgres:pass@localhost:5432/postgres',
        }),
      ).toThrow(/Production DATABASE_URL cannot point to localhost/);
    });

    it('should reject production config using DEV project reference vxuyvctvgaqxmtrmldeq', () => {
      expect(() =>
        validateEnv({
          ...validProdConfig,
          SUPABASE_PROJECT_ID: 'vxuyvctvgaqxmtrmldeq',
        }),
      ).toThrow(/Production SUPABASE_PROJECT_ID cannot use development placeholders/);
    });

    it('should reject production config using DEV URL with dev-project placeholder', () => {
      expect(() =>
        validateEnv({
          ...validProdConfig,
          SUPABASE_URL: 'https://dev-project.supabase.co',
        }),
      ).toThrow(/Production SUPABASE_URL cannot use development or localhost placeholders/);
    });
  });

  describe('ENABLE_LEGACY_HS256_FALLBACK parsing and security gates', () => {
    it('should parse string "false" as boolean false', () => {
      const config = validateEnv({
        ...baseValidDevConfig,
        ENABLE_LEGACY_HS256_FALLBACK: 'false',
      });
      expect(config.ENABLE_LEGACY_HS256_FALLBACK).toBe(false);
    });

    it('should parse boolean false as boolean false', () => {
      const config = validateEnv({
        ...baseValidDevConfig,
        ENABLE_LEGACY_HS256_FALLBACK: false,
      });
      expect(config.ENABLE_LEGACY_HS256_FALLBACK).toBe(false);
    });

    it('should parse string "true" as boolean true', () => {
      const config = validateEnv({
        ...baseValidDevConfig,
        ENABLE_LEGACY_HS256_FALLBACK: 'true',
      });
      expect(config.ENABLE_LEGACY_HS256_FALLBACK).toBe(true);
    });

    it('should parse boolean true as boolean true', () => {
      const config = validateEnv({
        ...baseValidDevConfig,
        ENABLE_LEGACY_HS256_FALLBACK: true,
      });
      expect(config.ENABLE_LEGACY_HS256_FALLBACK).toBe(true);
    });

    it('should default to boolean false when undefined', () => {
      const config = validateEnv({
        ...baseValidDevConfig,
      });
      expect(config.ENABLE_LEGACY_HS256_FALLBACK).toBe(false);
    });

    it('should default to boolean false when empty string', () => {
      const config = validateEnv({
        ...baseValidDevConfig,
        ENABLE_LEGACY_HS256_FALLBACK: '',
      });
      expect(config.ENABLE_LEGACY_HS256_FALLBACK).toBe(false);
    });

    it('should fail validation when given invalid string "invalid"', () => {
      expect(() =>
        validateEnv({
          ...baseValidDevConfig,
          ENABLE_LEGACY_HS256_FALLBACK: 'invalid',
        }),
      ).toThrow(/ENABLE_LEGACY_HS256_FALLBACK/);
    });

    it('should fail validation when given string "yes"', () => {
      expect(() =>
        validateEnv({
          ...baseValidDevConfig,
          ENABLE_LEGACY_HS256_FALLBACK: 'yes',
        }),
      ).toThrow(/ENABLE_LEGACY_HS256_FALLBACK/);
    });

    it('should fail validation when given numeric 1', () => {
      expect(() =>
        validateEnv({
          ...baseValidDevConfig,
          ENABLE_LEGACY_HS256_FALLBACK: 1,
        }),
      ).toThrow(/ENABLE_LEGACY_HS256_FALLBACK/);
    });

    it('should fail validation when given numeric 0', () => {
      expect(() =>
        validateEnv({
          ...baseValidDevConfig,
          ENABLE_LEGACY_HS256_FALLBACK: 0,
        }),
      ).toThrow(/ENABLE_LEGACY_HS256_FALLBACK/);
    });
  });

  describe('JWT_SIGNING_ALGORITHM validation', () => {
    it('should accept ES256', () => {
      const config = validateEnv({
        ...baseValidDevConfig,
        JWT_SIGNING_ALGORITHM: 'ES256',
      });
      expect(config.JWT_SIGNING_ALGORITHM).toBe('ES256');
    });

    it('should accept RS256 for production configuration', () => {
      const config = validateEnv({
        ...baseValidDevConfig,
        JWT_SIGNING_ALGORITHM: 'RS256',
      });
      expect(config.JWT_SIGNING_ALGORITHM).toBe('RS256');
    });

    it('should reject unapproved algorithms like HS256 as primary algorithm', () => {
      expect(() =>
        validateEnv({
          ...baseValidDevConfig,
          JWT_SIGNING_ALGORITHM: 'HS256',
        }),
      ).toThrow(/JWT_SIGNING_ALGORITHM/);
    });

    it('should reject algorithm "none"', () => {
      expect(() =>
        validateEnv({
          ...baseValidDevConfig,
          JWT_SIGNING_ALGORITHM: 'none',
        }),
      ).toThrow(/JWT_SIGNING_ALGORITHM/);
    });
  });
});
