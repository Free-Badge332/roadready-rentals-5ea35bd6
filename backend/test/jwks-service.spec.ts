import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateKeyPairSync } from 'crypto';
import jwt from 'jsonwebtoken';
import { UnauthorizedException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwksService } from '../src/auth/jwks.service.js';

// Generate genuine ECC P-256 key pair for realistic cryptographic ES256 tests
const { privateKey: ecPrivateKey, publicKey: ecPublicKey } = generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
});
const ecPrivateKeyPem = ecPrivateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const ecPublicKeyPem = ecPublicKey.export({ type: 'spki', format: 'pem' }).toString();

// Generate a second key pair to test invalid signatures
const { privateKey: wrongPrivateKey } = generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
});
const wrongPrivateKeyPem = wrongPrivateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

describe('JwksService (ES256 JWKS & Secure Legacy HS256 Verification)', () => {
  let jwksService: JwksService;
  let mockConfigService: Partial<ConfigService>;
  let mockJwksClient: any;
  const originalFetch = global.fetch;

  const TEST_SUPABASE_URL = 'https://dev-project.supabase.co';
  const EXPECTED_ISSUER = `${TEST_SUPABASE_URL}/auth/v1`;
  const TEST_USER_ID = '00000000-0000-4000-8000-000000000001';
  const VALID_KID = 'dev-es256-kid-01';

  const createService = (configOverrides: Record<string, any> = {}) => {
    const configMap: Record<string, any> = {
      SUPABASE_URL: TEST_SUPABASE_URL,
      JWT_SIGNING_ALGORITHM: 'ES256',
      JWT_CLOCK_TOLERANCE_SECONDS: 60,
      ENABLE_LEGACY_HS256_FALLBACK: false,
      LEGACY_AUTH_TIMEOUT_MS: 500,
      SUPABASE_PUBLISHABLE_KEY: 'test-publishable-anon-key',
      SUPABASE_ANON_KEY: 'test-publishable-anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-secret-DO-NOT-USE',
      ...configOverrides,
    };

    mockConfigService = {
      get: vi.fn((key: string, defaultValue?: any) => {
        return configMap[key] !== undefined ? configMap[key] : defaultValue;
      }),
    };

    const service = new JwksService(mockConfigService as ConfigService);

    // Mock JwksClient to intercept getSigningKey without outbound network calls
    mockJwksClient = {
      getSigningKey: vi.fn(async (kid: string) => {
        if (kid === VALID_KID) {
          return {
            getPublicKey: () => ecPublicKeyPem,
          };
        }
        throw new Error(`Signing key not found for kid: ${kid}`);
      }),
    };

    (service as any).jwksClient = mockJwksClient;
    return service;
  };

  beforeEach(() => {
    jwksService = createService();
    global.fetch = vi.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  // Helper to sign standard ES256 token
  const signEs256Token = (
    payload: Record<string, any> = {},
    options: { kid?: string; key?: string } = {},
  ) => {
    const defaultPayload = {
      sub: TEST_USER_ID,
      aud: 'authenticated',
      iss: EXPECTED_ISSUER,
      role: 'authenticated',
      email: 'test@example.com',
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
      ...payload,
    };

    return jwt.sign(defaultPayload, options.key || ecPrivateKeyPem, {
      algorithm: 'ES256',
      keyid: options.kid !== undefined ? options.kid : VALID_KID,
    });
  };

  // Helper to sign legacy HS256 token
  const signHs256Token = (payload: Record<string, any> = {}) => {
    const defaultPayload = {
      sub: TEST_USER_ID,
      aud: 'authenticated',
      iss: EXPECTED_ISSUER,
      role: 'authenticated',
      email: 'legacy@example.com',
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
      ...payload,
    };

    return jwt.sign(defaultPayload, 'dummy-symmetric-key', {
      algorithm: 'HS256',
    });
  };

  // --------------------------------------------------------------------------
  // ES256 JWKS Tests
  // --------------------------------------------------------------------------

  it('1. should successfully verify a valid ES256 token via JWKS', async () => {
    const token = signEs256Token();
    const result = await jwksService.verifyToken(token);

    expect(result).toBeDefined();
    expect(result.sub).toBe(TEST_USER_ID);
    expect(result.aud).toBe('authenticated');
    expect(result.iss).toBe(EXPECTED_ISSUER);
    expect(result.role).toBe('authenticated');
    expect(result.email).toBe('test@example.com');
    expect(mockJwksClient.getSigningKey).toHaveBeenCalledWith(VALID_KID);
  });

  it('2. should reject ES256 token with invalid signature', async () => {
    // Signed with wrong private key, but claims dev-es256-kid-01
    const token = signEs256Token({}, { key: wrongPrivateKeyPem });
    await expect(jwksService.verifyToken(token)).rejects.toThrow(UnauthorizedException);
    await expect(jwksService.verifyToken(token)).rejects.toThrow(/invalid signature|Fail-closed/);
  });

  it('3. should reject ES256 token with unknown kid', async () => {
    const token = signEs256Token({}, { kid: 'non-existent-kid' });
    await expect(jwksService.verifyToken(token)).rejects.toThrow(UnauthorizedException);
    await expect(jwksService.verifyToken(token)).rejects.toThrow(/Invalid or unknown token key ID/);
  });

  it('4. should reject ES256 token with invalid issuer', async () => {
    const token = signEs256Token({ iss: 'https://attacker.supabase.co/auth/v1' });
    await expect(jwksService.verifyToken(token)).rejects.toThrow(UnauthorizedException);
    await expect(jwksService.verifyToken(token)).rejects.toThrow(/jwt issuer invalid/);
  });

  it('5. should reject ES256 token with invalid audience', async () => {
    const token = signEs256Token({ aud: 'wrong-audience' });
    await expect(jwksService.verifyToken(token)).rejects.toThrow(UnauthorizedException);
    await expect(jwksService.verifyToken(token)).rejects.toThrow(/jwt audience invalid/);
  });

  it('6. should reject expired ES256 token beyond clock tolerance', async () => {
    const expiredExp = Math.floor(Date.now() / 1000) - 120; // 2 minutes ago (tolerance is 60s)
    const token = signEs256Token({ exp: expiredExp });
    await expect(jwksService.verifyToken(token)).rejects.toThrow(UnauthorizedException);
    await expect(jwksService.verifyToken(token)).rejects.toThrow(/jwt expired/);
  });

  it('7. should reject ES256 token with invalid subject format (not a UUID)', async () => {
    const token = signEs256Token({ sub: 'user-not-a-uuid-1234' });
    await expect(jwksService.verifyToken(token)).rejects.toThrow(UnauthorizedException);
    await expect(jwksService.verifyToken(token)).rejects.toThrow(/valid UUID/);
  });

  it('8. should reject unsupported algorithm and algorithm "none"', async () => {
    // Test algorithm "none"
    const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const nonePayload = Buffer.from(
      JSON.stringify({ sub: TEST_USER_ID, aud: 'authenticated', iss: EXPECTED_ISSUER }),
    ).toString('base64url');
    const noneToken = `${noneHeader}.${nonePayload}.`;

    await expect(jwksService.verifyToken(noneToken)).rejects.toThrow(UnauthorizedException);
    await expect(jwksService.verifyToken(noneToken)).rejects.toThrow(/Tokens with algorithm "none" are strictly rejected/);

    // Test RS512 / unsupported algorithm
    const rsToken = jwt.sign({ sub: TEST_USER_ID }, 'secret', { algorithm: 'HS512' });
    await expect(jwksService.verifyToken(rsToken)).rejects.toThrow(UnauthorizedException);
    await expect(jwksService.verifyToken(rsToken)).rejects.toThrow(/Unsupported or unapproved signing algorithm/);
  });

  // --------------------------------------------------------------------------
  // Legacy HS256 Fallback Tests
  // --------------------------------------------------------------------------

  it('9. should reject legacy HS256 token when fallback is disabled', async () => {
    const hsToken = signHs256Token();
    const serviceWithFallbackDisabled = createService({ ENABLE_LEGACY_HS256_FALLBACK: false });

    await expect(serviceWithFallbackDisabled.verifyToken(hsToken)).rejects.toThrow(UnauthorizedException);
    await expect(serviceWithFallbackDisabled.verifyToken(hsToken)).rejects.toThrow(
      /Legacy HS256 token verification is disabled/,
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('10. should verify legacy HS256 token when fallback is enabled and Auth endpoint returns matching user', async () => {
    const serviceWithFallbackEnabled = createService({ ENABLE_LEGACY_HS256_FALLBACK: true });
    const hsToken = signHs256Token({ email: 'legacy@example.com' });

    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        id: TEST_USER_ID,
        aud: 'authenticated',
        role: 'authenticated',
        email: 'legacy@example.com',
        user_metadata: { full_name: 'Legacy User' },
        app_metadata: { provider: 'email' },
      }),
    } as Response);

    const result = await serviceWithFallbackEnabled.verifyToken(hsToken);

    expect(result).toBeDefined();
    expect(result.sub).toBe(TEST_USER_ID);
    expect(result.email).toBe('legacy@example.com');
    expect(result.aud).toBe('authenticated');
    expect(result.role).toBe('authenticated');

    // Verify fetch was called with publishable key and user bearer token
    expect(global.fetch).toHaveBeenCalledWith(
      `${TEST_SUPABASE_URL}/auth/v1/user`,
      expect.objectContaining({
        method: 'GET',
        headers: {
          Authorization: `Bearer ${hsToken}`,
          apikey: 'test-publishable-anon-key',
        },
      }),
    );
  });

  it('11. should reject legacy HS256 token with 401 when Auth endpoint returns 401 Unauthorized', async () => {
    const serviceWithFallbackEnabled = createService({ ENABLE_LEGACY_HS256_FALLBACK: true });
    const hsToken = signHs256Token();

    vi.mocked(global.fetch).mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ code: 401, msg: 'Invalid token' }),
    } as Response);

    await expect(serviceWithFallbackEnabled.verifyToken(hsToken)).rejects.toThrow(UnauthorizedException);
    await expect(serviceWithFallbackEnabled.verifyToken(hsToken)).rejects.toThrow(
      /Invalid or expired legacy authorization token/,
    );
  });

  it('12. should reject legacy HS256 token when Auth endpoint returns a different user ID', async () => {
    const serviceWithFallbackEnabled = createService({ ENABLE_LEGACY_HS256_FALLBACK: true });
    const hsToken = signHs256Token({ sub: TEST_USER_ID });

    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        id: '99999999-9999-4000-8000-000000000099', // Different UUID
        aud: 'authenticated',
        role: 'authenticated',
      }),
    } as Response);

    await expect(serviceWithFallbackEnabled.verifyToken(hsToken)).rejects.toThrow(UnauthorizedException);
    await expect(serviceWithFallbackEnabled.verifyToken(hsToken)).rejects.toThrow(
      /Token subject does not match authenticated Supabase user/,
    );
  });

  it('13. should throw ServiceUnavailableException (503) when legacy Auth endpoint times out', async () => {
    const serviceWithFallbackEnabled = createService({ ENABLE_LEGACY_HS256_FALLBACK: true });
    const hsToken = signHs256Token();

    const timeoutError = new Error('The operation was aborted due to timeout');
    timeoutError.name = 'TimeoutError';
    vi.mocked(global.fetch).mockRejectedValue(timeoutError);

    await expect(serviceWithFallbackEnabled.verifyToken(hsToken)).rejects.toThrow(ServiceUnavailableException);
    await expect(serviceWithFallbackEnabled.verifyToken(hsToken)).rejects.toThrow(
      /Supabase Auth service timed out/,
    );
  });

  it('14. should throw ServiceUnavailableException (503) when legacy Auth endpoint returns 5xx error', async () => {
    const serviceWithFallbackEnabled = createService({ ENABLE_LEGACY_HS256_FALLBACK: true });
    const hsToken = signHs256Token();

    vi.mocked(global.fetch).mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: 'Service Unavailable' }),
    } as Response);

    await expect(serviceWithFallbackEnabled.verifyToken(hsToken)).rejects.toThrow(ServiceUnavailableException);
    await expect(serviceWithFallbackEnabled.verifyToken(hsToken)).rejects.toThrow(
      /Supabase Auth service error \(503\)/,
    );
  });

  it('15. should never use service-role or secret keys as HMAC verification secrets', async () => {
    const serviceWithFallbackEnabled = createService({
      ENABLE_LEGACY_HS256_FALLBACK: true,
      SUPABASE_SERVICE_ROLE_KEY: 'CRITICAL-SERVICE-ROLE-KEY-THAT-MUST-NEVER-BE-USED',
    });

    const hsToken = signHs256Token();

    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        id: TEST_USER_ID,
        aud: 'authenticated',
        role: 'authenticated',
        email: 'legacy@example.com',
      }),
    } as Response);

    await serviceWithFallbackEnabled.verifyToken(hsToken);

    // Confirm that fetch was invoked with the publishable key, NOT the service role key
    const fetchCall = vi.mocked(global.fetch).mock.calls[0];
    expect(fetchCall).toBeDefined();
    const headers = fetchCall[1]?.headers as Record<string, string>;
    expect(headers['apikey']).toBe('test-publishable-anon-key');
    expect(headers['apikey']).not.toBe('CRITICAL-SERVICE-ROLE-KEY-THAT-MUST-NEVER-BE-USED');

    // Confirm JwksService does not expose or call any local secret-based verification
    expect((serviceWithFallbackEnabled as any).verifyWithSecret).toBeUndefined();
  });
});
