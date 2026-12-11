import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq, and, gt } from 'drizzle-orm';
import { ScopedDatabaseService } from '../database/scoped-database.service.js';
import {
  profiles,
  faydaIdentities,
  faydaVerificationTransactions,
} from '../database/schema/index.js';
import { FaydaCryptoService } from './fayda-crypto.service.js';
import { FaydaOidcClient } from './fayda-oidc.client.js';
import { FAYDA_CONSTANTS } from './fayda.constants.js';
import {
  InitiateVerificationResponseDto,
  FaydaStatusResponseDto,
} from './dto/fayda-response.dto.js';

@Injectable()
export class FaydaService {
  private readonly logger = new Logger(FaydaService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly scopedDbService: ScopedDatabaseService,
    private readonly cryptoService: FaydaCryptoService,
    private readonly oidcClient: FaydaOidcClient,
  ) {}

  /**
   * Initiates a verification transaction for an authenticated user.
   * Generates PKCE challenge, state, nonce, records transaction in DB, and returns OIDC authorization URL.
   */
  async initiateVerification(profileId: string): Promise<InitiateVerificationResponseDto> {
    const clientId =
      this.configService.get<string>('FAYDA_CLIENT_ID') ||
      this.configService.get<string>('CLIENT_ID') ||
      'test-client-1';
    const authEndpoint =
      this.configService.get<string>('FAYDA_AUTHORIZATION_ENDPOINT') ||
      'https://esignet.ida.fayda.et/authorize';
    const redirectUri =
      this.configService.get<string>('FAYDA_REDIRECT_URI') ||
      this.configService.get<string>('REDIRECT_URI') ||
      (process.env.RENDER_EXTERNAL_URL
        ? `${process.env.RENDER_EXTERNAL_URL}/callback`
        : 'http://localhost:3000/callback');

    // Verify profile exists
    const db = this.scopedDbService.getRawDb();
    const [profile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, profileId))
      .limit(1);

    if (!profile) {
      throw new NotFoundException(`Profile ${profileId} not found`);
    }

    // Generate cryptographic tokens
    const { codeVerifier, codeChallenge } = this.cryptoService.generatePkce();
    const { state, nonce } = this.cryptoService.generateStateAndNonce();

    const expiresAt = new Date(
      Date.now() + FAYDA_CONSTANTS.TRANSACTION_TTL_MINUTES * 60 * 1000,
    );

    // Save transaction to DB
    await db.insert(faydaVerificationTransactions).values({
      profileId,
      state,
      nonce,
      codeVerifier,
      status: 'pending',
      expiresAt,
    });

    // Update profile verification status to pending if not verified
    if (profile.verificationStatus !== 'verified') {
      await db
        .update(profiles)
        .set({ verificationStatus: 'pending' })
        .where(eq(profiles.id, profileId));
    }

    // Build URLSearchParams
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: FAYDA_CONSTANTS.DEFAULT_SCOPES,
      acr_values: FAYDA_CONSTANTS.DEFAULT_ACR_VALUES,
      claims: FAYDA_CONSTANTS.DEFAULT_CLAIMS_JSON,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      display: 'page',
      nonce,
      state,
      ui_locales: 'en',
    });

    const authorizationUrl = `${authEndpoint}?${params.toString()}`;

    return {
      authorizationUrl,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Handles the OIDC authorization-code callback from Fayda eSignet.
   * Atomically validates state, exchanges code for tokens, retrieves UserInfo,
   * verifies claims, and links verified identity.
   */
  async handleCallback(code: string, state: string): Promise<{ success: boolean; profileId: string }> {
    const db = this.scopedDbService.getRawDb();

    // 1. Look up verification transaction by state
    const [transaction] = await db
      .select()
      .from(faydaVerificationTransactions)
      .where(eq(faydaVerificationTransactions.state, state))
      .limit(1);

    if (!transaction) {
      throw new BadRequestException('Invalid or unknown verification state');
    }

    if (transaction.status !== 'pending') {
      throw new BadRequestException(`Verification transaction already ${transaction.status}`);
    }

    if (new Date() > transaction.expiresAt) {
      await db
        .update(faydaVerificationTransactions)
        .set({ status: 'expired', errorCode: 'TRANSACTION_EXPIRED' })
        .where(eq(faydaVerificationTransactions.id, transaction.id));
      throw new BadRequestException('Verification transaction has expired. Please initiate a new session.');
    }

    // 2. Mark transaction as processing to prevent replay attacks
    await db
      .update(faydaVerificationTransactions)
      .set({ status: 'processing' })
      .where(eq(faydaVerificationTransactions.id, transaction.id));

    const clientId =
      this.configService.get<string>('FAYDA_CLIENT_ID') ||
      this.configService.get<string>('CLIENT_ID') ||
      'test-client-1';
    const tokenEndpoint =
      this.configService.get<string>('FAYDA_TOKEN_ENDPOINT') ||
      'https://esignet.ida.fayda.et/v1/esignet/oauth/v2/token';
    const userInfoEndpoint =
      this.configService.get<string>('FAYDA_USERINFO_ENDPOINT') ||
      'https://esignet.ida.fayda.et/v1/esignet/oidc/userinfo';
    const redirectUri =
      this.configService.get<string>('FAYDA_REDIRECT_URI') ||
      this.configService.get<string>('REDIRECT_URI') ||
      (process.env.RENDER_EXTERNAL_URL
        ? `${process.env.RENDER_EXTERNAL_URL}/callback`
        : 'http://localhost:3000/callback');

    try {
      // 3. Generate client assertion
      const clientAssertion = await this.cryptoService.generateClientAssertion(
        clientId,
        tokenEndpoint,
      );

      // 4. Exchange code for access token
      const { accessToken } = await this.oidcClient.exchangeCodeForToken({
        tokenEndpoint,
        code,
        redirectUri,
        clientId,
        clientAssertion,
        codeVerifier: transaction.codeVerifier,
      });

      // 5. Fetch UserInfo claims
      const userInfo = await this.oidcClient.getUserInfo(userInfoEndpoint, accessToken);

      // 6. Compute privacy-preserving HMAC hash of the subject ID
      const faydaSubHash = this.cryptoService.hashFaydaSubject(userInfo.sub, 1);

      // 7. Check for duplicate Fayda identity mapping
      const [existingIdentity] = await db
        .select()
        .from(faydaIdentities)
        .where(eq(faydaIdentities.faydaSubHash, faydaSubHash))
        .limit(1);

      if (existingIdentity && existingIdentity.profileId !== transaction.profileId) {
        await db
          .update(faydaVerificationTransactions)
          .set({ status: 'failed', errorCode: 'IDENTITY_ALREADY_LINKED' })
          .where(eq(faydaVerificationTransactions.id, transaction.id));

        await db
          .update(profiles)
          .set({ verificationStatus: 'failed' })
          .where(eq(profiles.id, transaction.profileId));

        throw new ConflictException(
          'This Fayda National ID identity is already linked to another FaydaRent account',
        );
      }

      // 8. Upsert identity association
      const legalName = userInfo.name || 'Verified Citizen';
      if (existingIdentity) {
        await db
          .update(faydaIdentities)
          .set({
            faydaLegalName: legalName,
            faydaGender: userInfo.gender || null,
            faydaBirthdate: userInfo.birthdate || null,
            status: 'verified',
            verifiedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(faydaIdentities.id, existingIdentity.id));
      } else {
        await db.insert(faydaIdentities).values({
          profileId: transaction.profileId,
          faydaSubHash,
          hmacVersion: 1,
          faydaLegalName: legalName,
          faydaGender: userInfo.gender || null,
          faydaBirthdate: userInfo.birthdate || null,
          status: 'verified',
        });
      }

      // 9. Update profile to verified status
      await db
        .update(profiles)
        .set({
          verified: true,
          verificationStatus: 'verified',
        })
        .where(eq(profiles.id, transaction.profileId));

      // 10. Mark transaction as completed
      await db
        .update(faydaVerificationTransactions)
        .set({ status: 'completed' })
        .where(eq(faydaVerificationTransactions.id, transaction.id));

      return { success: true, profileId: transaction.profileId };
    } catch (err: any) {
      this.logger.error(`Verification callback processing failed: ${err.message}`);

      // Mark transaction failed
      await db
        .update(faydaVerificationTransactions)
        .set({
          status: 'failed',
          errorCode: err.message || 'UNKNOWN_ERROR',
        })
        .where(eq(faydaVerificationTransactions.id, transaction.id));

      if (err instanceof ConflictException || err instanceof BadRequestException) {
        throw err;
      }

      throw new InternalServerErrorException(
        `Failed to complete Fayda verification: ${err.message}`,
      );
    }
  }

  /**
   * Retrieves authoritative verification status for a profile.
   */
  async getStatus(profileId: string): Promise<FaydaStatusResponseDto> {
    const db = this.scopedDbService.getRawDb();

    const [profile] = await db
      .select({
        verificationStatus: profiles.verificationStatus,
        verified: profiles.verified,
      })
      .from(profiles)
      .where(eq(profiles.id, profileId))
      .limit(1);

    if (!profile) {
      throw new NotFoundException(`Profile ${profileId} not found`);
    }

    const [identity] = await db
      .select({
        faydaLegalName: faydaIdentities.faydaLegalName,
        verifiedAt: faydaIdentities.verifiedAt,
      })
      .from(faydaIdentities)
      .where(eq(faydaIdentities.profileId, profileId))
      .limit(1);

    return {
      verificationStatus: profile.verificationStatus,
      verified: profile.verified,
      legalName: identity?.faydaLegalName,
      verifiedAt: identity?.verifiedAt?.toISOString(),
    };
  }
}
