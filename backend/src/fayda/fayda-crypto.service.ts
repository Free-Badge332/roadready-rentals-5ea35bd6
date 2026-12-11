import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { importJWK, SignJWT } from 'jose';
import { FAYDA_CONSTANTS } from './fayda.constants.js';

export interface PkcePair {
  codeVerifier: string;
  codeChallenge: string;
}

export interface StateNoncePair {
  state: string;
  nonce: string;
}

@Injectable()
export class FaydaCryptoService {
  private readonly logger = new Logger(FaydaCryptoService.name);
  private readonly hmacSalt: string;

  constructor(private readonly configService: ConfigService) {
    this.hmacSalt =
      this.configService.get<string>('FAYDA_HMAC_SALT') ||
      'faydarent-development-hmac-salt-change-in-production';
  }

  /**
   * Generates a cryptographically secure random PKCE code_verifier and derived S256 code_challenge.
   * RFC 7636 compliant: verifier is 64 random bytes encoded as base64url (86 chars, between 43 and 128).
   */
  generatePkce(): PkcePair {
    const codeVerifier = crypto
      .randomBytes(64)
      .toString('base64url');

    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    return { codeVerifier, codeChallenge };
  }

  /**
   * Generates high-entropy random state and nonce tokens (32 bytes hex each).
   */
  generateStateAndNonce(): StateNoncePair {
    const state = crypto.randomBytes(32).toString('hex');
    const nonce = crypto.randomBytes(32).toString('hex');
    return { state, nonce };
  }

  /**
   * Generates a signed client assertion JWT with RS256 using the pre-registered RSA Private JWK.
   * RFC 7523 compliant client assertion for token endpoint authentication.
   */
  async generateClientAssertion(
    clientId: string,
    tokenEndpoint: string,
    privateKeyBase64?: string,
  ): Promise<string> {
    const keyBase64 =
      privateKeyBase64 ||
      this.configService.get<string>('FAYDA_PRIVATE_KEY_BASE64') ||
      this.configService.get<string>('PRIVATE_KEY');

    if (!keyBase64) {
      throw new InternalServerErrorException(
        'Fayda private key is not configured in FAYDA_PRIVATE_KEY_BASE64',
      );
    }

    try {
      const jwkJson = Buffer.from(keyBase64, 'base64').toString('utf-8');
      const jwk = JSON.parse(jwkJson);
      const privateKey = await importJWK(jwk, 'RS256');

      const header = { alg: 'RS256', typ: 'JWT' };
      const payload = {
        iss: clientId,
        sub: clientId,
        aud: tokenEndpoint,
      };

      return await new SignJWT(payload)
        .setProtectedHeader(header)
        .setIssuedAt()
        .setExpirationTime(FAYDA_CONSTANTS.DEFAULT_ASSERTION_EXPIRY)
        .sign(privateKey);
    } catch (err) {
      this.logger.error('Failed to generate RS256 client assertion', err);
      throw new InternalServerErrorException(
        'Cryptographic error generating client assertion',
      );
    }
  }

  /**
   * Computes a privacy-preserving keyed HMAC-SHA256 hash of the Fayda subject ID.
   * Prevents storing raw subject identifiers or National IDs in the database.
   */
  hashFaydaSubject(sub: string, version: number = 1): string {
    return crypto
      .createHmac('sha256', `${this.hmacSalt}_v${version}`)
      .update(sub)
      .digest('hex');
  }
}
