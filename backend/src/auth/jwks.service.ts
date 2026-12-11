import {
  Injectable,
  UnauthorizedException,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import jwt from 'jsonwebtoken';
import { JwksClient } from 'jwks-rsa';
import { JwtPayload } from './interfaces/user-context.interface.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class JwksService {
  private readonly logger = new Logger(JwksService.name);
  protected jwksClient: JwksClient;
  private readonly supabaseUrl: string;
  private readonly expectedIssuer: string;
  private readonly configuredAlgorithm: string;
  private readonly clockToleranceSeconds: number;
  private readonly enableLegacyHs256Fallback: boolean;
  private readonly legacyAuthTimeoutMs: number;
  private readonly publishableKey?: string;

  constructor(private readonly configService: ConfigService) {
    this.supabaseUrl = this.configService.get<string>(
      'SUPABASE_URL',
      'https://dev-project.supabase.co',
    );
    this.expectedIssuer = `${this.supabaseUrl.replace(/\/+$/, '')}/auth/v1`;
    this.configuredAlgorithm = this.configService.get<string>(
      'JWT_SIGNING_ALGORITHM',
      'ES256',
    );
    this.clockToleranceSeconds = Number(
      this.configService.get<number>('JWT_CLOCK_TOLERANCE_SECONDS', 60),
    );
    const rawFallback = this.configService.get<boolean | string>(
      'ENABLE_LEGACY_HS256_FALLBACK',
      false,
    );
    this.enableLegacyHs256Fallback = rawFallback === true || rawFallback === 'true';
    this.legacyAuthTimeoutMs = Number(
      this.configService.get<number>('LEGACY_AUTH_TIMEOUT_MS', 5000),
    );
    this.publishableKey =
      this.configService.get<string>('SUPABASE_PUBLISHABLE_KEY') ||
      this.configService.get<string>('SUPABASE_ANON_KEY');

    const jwksUri = `${this.expectedIssuer}/.well-known/jwks.json`;
    this.logger.log(
      `Initializing remote JWKS client at ${jwksUri} (algorithm: ${this.configuredAlgorithm})`,
    );
    this.jwksClient = new JwksClient({
      jwksUri,
      cache: true,
      cacheMaxEntries: 10,
      cacheMaxAge: 10 * 60 * 1000, // 10 minutes
      rateLimit: true,
      jwksRequestsPerMinute: 20,
    });
  }

  /**
   * Cryptographically verifies Supabase JWT token with fail-closed guarantees.
   * Primary: ES256 (or configured RS256) via JWKS.
   * Legacy Fallback: HS256 verified via Supabase Auth /user endpoint (default disabled).
   */
  async verifyToken(token: string): Promise<JwtPayload> {
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedException('Missing bearer authorization token');
    }

    const decoded = jwt.decode(token, { complete: true });
    if (
      !decoded ||
      typeof decoded !== 'object' ||
      typeof decoded.payload !== 'object' ||
      !decoded.payload
    ) {
      throw new UnauthorizedException('Malformed authorization token');
    }

    const header = decoded.header;
    if (!header || !header.alg) {
      throw new UnauthorizedException('Token header missing signing algorithm');
    }

    // Explicit rejection of algorithm "none"
    if (header.alg === 'none') {
      throw new UnauthorizedException('Tokens with algorithm "none" are strictly rejected');
    }

    // 1. Primary path: Configured asymmetric algorithm (ES256 / RS256) via JWKS
    if (header.alg === this.configuredAlgorithm) {
      return await this.verifyAsymmetricWithJwks(token, header);
    }

    // 2. Legacy fallback path: HS256 tokens verified via Supabase Auth /user endpoint
    if (header.alg === 'HS256') {
      if (!this.enableLegacyHs256Fallback) {
        throw new UnauthorizedException(
          'Legacy HS256 token verification is disabled. Please re-authenticate.',
        );
      }
      return await this.verifyLegacyHs256WithAuthEndpoint(
        token,
        decoded.payload as Record<string, unknown>,
      );
    }

    // 3. Reject any unsupported or unapproved algorithm
    throw new UnauthorizedException(
      `Unsupported or unapproved signing algorithm: '${header.alg}'. Expected '${this.configuredAlgorithm}'`,
    );
  }

  /**
   * Verifies ES256 (or RS256) token against Supabase JWKS.
   */
  private async verifyAsymmetricWithJwks(
    token: string,
    header: jwt.JwtHeader,
  ): Promise<JwtPayload> {
    if (!header.kid || typeof header.kid !== 'string') {
      throw new UnauthorizedException('Token header missing or invalid key ID (kid)');
    }

    let signingKey: string;
    try {
      const key = await this.jwksClient.getSigningKey(header.kid);
      signingKey = key.getPublicKey();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`JWKS key resolution failed for kid "${header.kid}": ${message}`);
      throw new UnauthorizedException(`Invalid or unknown token key ID (kid): ${message}`);
    }

    try {
      const verified = await new Promise<JwtPayload>((resolve, reject) => {
        jwt.verify(
          token,
          signingKey,
          {
            algorithms: [this.configuredAlgorithm as jwt.Algorithm],
            audience: 'authenticated',
            issuer: this.expectedIssuer,
            clockTolerance: this.clockToleranceSeconds,
          },
          (err, verifiedPayload) => {
            if (err) {
              return reject(new UnauthorizedException(`Token verification failed: ${err.message}`));
            }
            resolve(verifiedPayload as JwtPayload);
          },
        );
      });

      // Strict validation of subject UUID and authenticated role
      if (!verified.sub || !UUID_REGEX.test(verified.sub)) {
        throw new UnauthorizedException('Token subject must be a valid UUID');
      }

      if (verified.role && verified.role !== 'authenticated') {
        throw new UnauthorizedException(
          `Token role must be "authenticated", received: "${verified.role}"`,
        );
      }

      return verified;
    } catch (err: unknown) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Asymmetric token verification rejected: ${message}`);
      throw new UnauthorizedException(`Fail-closed authentication: ${message}`);
    }
  }

  /**
   * Verifies legacy HS256 token by calling the Supabase Auth /user endpoint.
   * Never trusts decoded token claims before verification.
   * Distinguishes 401 (invalid/expired token) from 503 (Auth service outage/timeout).
   */
  private async verifyLegacyHs256WithAuthEndpoint(
    token: string,
    untrustedPayload: Record<string, unknown>,
  ): Promise<JwtPayload> {
    if (!this.publishableKey) {
      this.logger.error('Supabase publishable key is not configured for legacy token verification');
      throw new UnauthorizedException(
        'Supabase publishable key is not configured for legacy verification',
      );
    }

    // Syntactic pre-validation without trusting claims as authentic
    const sub = untrustedPayload.sub;
    if (typeof sub !== 'string' || !UUID_REGEX.test(sub)) {
      throw new UnauthorizedException('Legacy token subject must be a valid UUID');
    }

    if (untrustedPayload.iss !== this.expectedIssuer) {
      throw new UnauthorizedException(
        `Legacy token issuer mismatch: expected '${this.expectedIssuer}', received '${untrustedPayload.iss}'`,
      );
    }

    if (untrustedPayload.aud !== 'authenticated') {
      throw new UnauthorizedException(
        `Legacy token audience mismatch: expected 'authenticated', received '${untrustedPayload.aud}'`,
      );
    }

    const now = Math.floor(Date.now() / 1000);
    if (typeof untrustedPayload.exp === 'number') {
      if (untrustedPayload.exp + this.clockToleranceSeconds < now) {
        throw new UnauthorizedException('Legacy token has expired');
      }
    }

    if (typeof untrustedPayload.nbf === 'number') {
      if (untrustedPayload.nbf - this.clockToleranceSeconds > now) {
        throw new UnauthorizedException('Legacy token is not yet active (nbf)');
      }
    }

    // Call Supabase Auth endpoint with bounded timeout
    const authEndpoint = `${this.supabaseUrl.replace(/\/+$/, '')}/auth/v1/user`;
    let response: Response;

    try {
      response = await fetch(authEndpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: this.publishableKey,
        },
        signal: AbortSignal.timeout(this.legacyAuthTimeoutMs),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (
        err instanceof Error &&
        (err.name === 'TimeoutError' || err.name === 'AbortError')
      ) {
        this.logger.error(
          `Supabase Auth endpoint timed out after ${this.legacyAuthTimeoutMs}ms: ${message}`,
        );
        throw new ServiceUnavailableException(
          'Supabase Auth service timed out during legacy token verification',
        );
      }
      this.logger.error(`Network error reaching Supabase Auth endpoint: ${message}`);
      throw new ServiceUnavailableException('Supabase Auth service is currently unreachable');
    }

    // Distinguish 401/403 (invalid token) from 5xx (Auth outage)
    if (response.status === 401 || response.status === 403) {
      throw new UnauthorizedException('Invalid or expired legacy authorization token');
    }

    if (response.status >= 500) {
      this.logger.error(`Supabase Auth returned server error ${response.status}`);
      throw new ServiceUnavailableException(`Supabase Auth service error (${response.status})`);
    }

    if (!response.ok) {
      this.logger.warn(`Supabase Auth returned unexpected status ${response.status}`);
      throw new UnauthorizedException(
        `Legacy token verification rejected with status ${response.status}`,
      );
    }

    let userData: any;
    try {
      userData = await response.json();
    } catch {
      this.logger.error('Failed to parse Supabase Auth JSON response');
      throw new ServiceUnavailableException('Invalid response received from Supabase Auth service');
    }

    // Require successful Auth response and verify returned user ID matches token subject
    if (!userData || typeof userData !== 'object' || userData.id !== sub) {
      this.logger.warn(
        `Legacy token subject mismatch: token subject '${sub}' != Auth user id '${userData?.id}'`,
      );
      throw new UnauthorizedException('Token subject does not match authenticated Supabase user');
    }

    if (userData.aud && userData.aud !== 'authenticated') {
      throw new UnauthorizedException('Authenticated user audience is not authenticated');
    }

    if (userData.role && userData.role !== 'authenticated') {
      throw new UnauthorizedException('Authenticated user role is not authenticated');
    }

    return {
      sub: userData.id,
      email: userData.email || (untrustedPayload.email as string) || '',
      aud: userData.aud || 'authenticated',
      role: userData.role || 'authenticated',
      iss: this.expectedIssuer,
      exp:
        typeof untrustedPayload.exp === 'number'
          ? untrustedPayload.exp
          : Math.floor(Date.now() / 1000) + 3600,
      iat:
        typeof untrustedPayload.iat === 'number'
          ? untrustedPayload.iat
          : Math.floor(Date.now() / 1000),
      user_metadata:
        userData.user_metadata ||
        (untrustedPayload.user_metadata as Record<string, unknown>),
      app_metadata:
        userData.app_metadata ||
        (untrustedPayload.app_metadata as Record<string, unknown>),
    };
  }
}
