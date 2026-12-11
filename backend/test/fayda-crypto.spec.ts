import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { generateKeyPair, exportJWK, decodeJwt, decodeProtectedHeader } from 'jose';
import * as crypto from 'crypto';
import { FaydaCryptoService } from '../src/fayda/fayda-crypto.service.js';

describe('FaydaCryptoService', () => {
  let cryptoService: FaydaCryptoService;
  let configService: ConfigService;

  beforeEach(() => {
    configService = new ConfigService({
      FAYDA_HMAC_SALT: 'test-hmac-salt-secure-value-for-testing',
    });
    cryptoService = new FaydaCryptoService(configService);
  });

  describe('generatePkce', () => {
    it('should generate a valid RFC 7636 PKCE pair with S256 challenge', () => {
      const { codeVerifier, codeChallenge } = cryptoService.generatePkce();

      expect(codeVerifier).toBeDefined();
      expect(codeChallenge).toBeDefined();

      // RFC 7636: verifier must be between 43 and 128 characters
      expect(codeVerifier.length).toBeGreaterThanOrEqual(43);
      expect(codeVerifier.length).toBeLessThanOrEqual(128);

      // Verify that codeChallenge is precisely base64url(sha256(codeVerifier))
      const expectedChallenge = crypto
        .createHash('sha256')
        .update(codeVerifier)
        .digest('base64url');

      expect(codeChallenge).toBe(expectedChallenge);
    });
  });

  describe('generateStateAndNonce', () => {
    it('should generate distinct 32-byte hex tokens', () => {
      const { state, nonce } = cryptoService.generateStateAndNonce();

      expect(state).toHaveLength(64); // 32 bytes in hex = 64 hex chars
      expect(nonce).toHaveLength(64);
      expect(state).not.toEqual(nonce);

      // Subsequent calls generate unique values
      const second = cryptoService.generateStateAndNonce();
      expect(second.state).not.toEqual(state);
    });
  });

  describe('hashFaydaSubject', () => {
    it('should compute a deterministic, versioned HMAC-SHA256 hash', () => {
      const sub = 'user-unique-fayda-subject-id-12345';
      const hashV1 = cryptoService.hashFaydaSubject(sub, 1);
      const hashV1Repeat = cryptoService.hashFaydaSubject(sub, 1);
      const hashV2 = cryptoService.hashFaydaSubject(sub, 2);

      expect(hashV1).toBe(hashV1Repeat);
      expect(hashV1).not.toBe(hashV2); // Key rotation changes output
      expect(hashV1).toHaveLength(64); // SHA-256 produces 64 hex chars
    });
  });

  describe('generateClientAssertion', () => {
    it('should generate a valid RS256 JWT client assertion using private JWK', async () => {
      // Generate a test RSA key pair
      const { privateKey } = await generateKeyPair('RS256', { extractable: true });
      const privateJwk = await exportJWK(privateKey);
      const keyBase64 = Buffer.from(JSON.stringify(privateJwk)).toString('base64');

      const clientId = 'faydarent-test-client';
      const tokenEndpoint = 'https://esignet.ida.fayda.et/v1/esignet/oauth/v2/token';

      const jwt = await cryptoService.generateClientAssertion(
        clientId,
        tokenEndpoint,
        keyBase64,
      );

      expect(jwt).toBeDefined();

      const header = decodeProtectedHeader(jwt);
      expect(header.alg).toBe('RS256');
      expect(header.typ).toBe('JWT');

      const payload = decodeJwt(jwt);
      expect(payload.iss).toBe(clientId);
      expect(payload.sub).toBe(clientId);
      expect(payload.aud).toBe(tokenEndpoint);
      expect(payload.exp).toBeDefined();
      expect(payload.iat).toBeDefined();
    });
  });
});
