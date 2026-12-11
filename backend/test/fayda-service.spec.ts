import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FaydaService } from '../src/fayda/fayda.service.js';
import { FaydaCryptoService } from '../src/fayda/fayda-crypto.service.js';
import { FaydaOidcClient } from '../src/fayda/fayda-oidc.client.js';

describe('FaydaService', () => {
  let faydaService: FaydaService;
  let configService: ConfigService;
  let cryptoService: FaydaCryptoService;
  let oidcClient: FaydaOidcClient;
  let mockDb: any;
  let mockScopedDbService: any;

  beforeEach(() => {
    configService = new ConfigService({
      FAYDA_CLIENT_ID: 'test-client-1',
      FAYDA_AUTHORIZATION_ENDPOINT: 'https://esignet.ida.fayda.et/authorize',
      FAYDA_TOKEN_ENDPOINT: 'https://esignet.ida.fayda.et/v1/esignet/oauth/v2/token',
      FAYDA_USERINFO_ENDPOINT: 'https://esignet.ida.fayda.et/v1/esignet/oidc/userinfo',
      FAYDA_REDIRECT_URI: 'http://localhost:3000/callback',
      FAYDA_HMAC_SALT: 'test-salt',
    });

    cryptoService = new FaydaCryptoService(configService);
    oidcClient = new FaydaOidcClient();

    mockDb = {
      select: vi.fn(),
      insert: vi.fn().mockReturnValue({ values: vi.fn().mockResolvedValue({}) }),
      update: vi.fn().mockReturnValue({ set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue({}) }) }),
    };

    mockScopedDbService = {
      getRawDb: vi.fn().mockReturnValue(mockDb),
    };

    faydaService = new FaydaService(
      configService,
      mockScopedDbService,
      cryptoService,
      oidcClient,
    );
  });

  describe('initiateVerification', () => {
    it('should throw NotFoundException if profile does not exist', async () => {
      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      await expect(faydaService.initiateVerification('non-existent-id')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should create an active transaction and return authorization URL with all required OIDC params', async () => {
      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ id: 'profile-1', verificationStatus: 'not_verified' }]),
          }),
        }),
      });

      const result = await faydaService.initiateVerification('profile-1');

      expect(result).toBeDefined();
      expect(result.authorizationUrl).toContain('https://esignet.ida.fayda.et/authorize');
      expect(result.authorizationUrl).toContain('client_id=test-client-1');
      expect(result.authorizationUrl).toContain('redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fcallback');
      expect(result.authorizationUrl).toContain('response_type=code');
      expect(result.authorizationUrl).toContain('code_challenge_method=S256');
      expect(result.authorizationUrl).toContain('state=');
      expect(result.authorizationUrl).toContain('nonce=');
      expect(result.expiresAt).toBeDefined();

      // Check DB insert occurred
      expect(mockDb.insert).toHaveBeenCalled();
    });
  });

  describe('handleCallback', () => {
    it('should throw BadRequestException if state is unknown', async () => {
      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      await expect(faydaService.handleCallback('code-123', 'invalid-state')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException if transaction has already expired', async () => {
      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              {
                id: 'tx-1',
                status: 'pending',
                expiresAt: new Date(Date.now() - 1000), // in the past
              },
            ]),
          }),
        }),
      });

      await expect(faydaService.handleCallback('code-123', 'expired-state')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should reject callback with ConflictException if Fayda ID is already linked to another account', async () => {
      const tx = {
        id: 'tx-1',
        profileId: 'profile-2', // User 2 trying to verify
        codeVerifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
        status: 'pending',
        expiresAt: new Date(Date.now() + 60000),
      };

      // Mock transaction query
      mockDb.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([tx]),
          }),
        }),
      });

      // Mock crypto assertion
      vi.spyOn(cryptoService, 'generateClientAssertion').mockResolvedValue('mock-assertion-jwt');

      // Mock OIDC client token exchange and UserInfo
      vi.spyOn(oidcClient, 'exchangeCodeForToken').mockResolvedValue({
        accessToken: 'mock-access-token',
      });
      vi.spyOn(oidcClient, 'getUserInfo').mockResolvedValue({
        sub: 'fayda-unique-sub-999',
        name: 'Abebe Kebede',
      });

      // Mock duplicate check returning identity already owned by User 1
      mockDb.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              {
                id: 'identity-1',
                profileId: 'profile-1', // Already owned by profile-1!
                faydaSubHash: cryptoService.hashFaydaSubject('fayda-unique-sub-999', 1),
              },
            ]),
          }),
        }),
      });

      await expect(faydaService.handleCallback('code-123', 'valid-state')).rejects.toThrow(
        ConflictException,
      );
    });

    it('should successfully associate identity and update profile when verification succeeds', async () => {
      const tx = {
        id: 'tx-1',
        profileId: 'profile-1',
        codeVerifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
        status: 'pending',
        expiresAt: new Date(Date.now() + 60000),
      };

      // 1. Transaction lookup
      mockDb.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([tx]),
          }),
        }),
      });

      vi.spyOn(cryptoService, 'generateClientAssertion').mockResolvedValue('mock-assertion-jwt');
      vi.spyOn(oidcClient, 'exchangeCodeForToken').mockResolvedValue({
        accessToken: 'mock-access-token',
      });
      vi.spyOn(oidcClient, 'getUserInfo').mockResolvedValue({
        sub: 'fayda-unique-sub-999',
        name: 'Abebe Kebede',
        gender: 'Male',
        birthdate: '1990-01-01',
      });

      // 2. Duplicate check (no duplicate exists)
      mockDb.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await faydaService.handleCallback('code-123', 'valid-state');

      expect(result.success).toBe(true);
      expect(result.profileId).toBe('profile-1');
      expect(mockDb.insert).toHaveBeenCalled();
      expect(mockDb.update).toHaveBeenCalled();
    });
  });

  describe('getStatus', () => {
    it('should return current authoritative verification status and legal name', async () => {
      // Profile lookup
      mockDb.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              { verificationStatus: 'verified', verified: true },
            ]),
          }),
        }),
      });

      // Identity lookup
      mockDb.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              { faydaLegalName: 'Abebe Kebede', verifiedAt: new Date('2026-11-22T08:00:00Z') },
            ]),
          }),
        }),
      });

      const status = await faydaService.getStatus('profile-1');

      expect(status.verificationStatus).toBe('verified');
      expect(status.verified).toBe(true);
      expect(status.legalName).toBe('Abebe Kebede');
      expect(status.verifiedAt).toBe('2026-11-22T08:00:00.000Z');
    });
  });
});
