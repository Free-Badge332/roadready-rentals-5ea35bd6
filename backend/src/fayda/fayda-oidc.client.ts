import { Injectable, Logger, BadGatewayException } from '@nestjs/common';
import { decodeJwt } from 'jose';
import { FAYDA_CONSTANTS } from './fayda.constants.js';

export interface TokenExchangeParams {
  tokenEndpoint: string;
  code: string;
  redirectUri: string;
  clientId: string;
  clientAssertion: string;
  codeVerifier: string;
}

export interface FaydaUserInfo {
  sub: string;
  name?: string;
  gender?: string;
  birthdate?: string;
  email?: string;
  phoneNumber?: string;
  [key: string]: unknown;
}

@Injectable()
export class FaydaOidcClient {
  private readonly logger = new Logger(FaydaOidcClient.name);

  /**
   * Exchanges an authorization code for an access token via HTTP POST.
   */
  async exchangeCodeForToken(params: TokenExchangeParams): Promise<{ accessToken: string }> {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code,
      redirect_uri: params.redirectUri,
      client_id: params.clientId,
      client_assertion_type: FAYDA_CONSTANTS.CLIENT_ASSERTION_TYPE,
      client_assertion: params.clientAssertion,
      code_verifier: params.codeVerifier,
    });

    try {
      const response = await fetch(params.tokenEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });

      if (!response.ok) {
        const errorText = await response.text();
        this.logger.error(`Token endpoint returned error ${response.status}: ${errorText}`);
        throw new BadGatewayException(`Fayda token exchange failed (HTTP ${response.status})`);
      }

      const data = (await response.json()) as { access_token?: string };

      if (!data.access_token) {
        throw new BadGatewayException('Token endpoint response missing access_token');
      }

      return { accessToken: data.access_token };
    } catch (err: any) {
      if (err instanceof BadGatewayException) throw err;
      this.logger.error(`Network error during token exchange: ${err.message}`);
      throw new BadGatewayException('Network error connecting to Fayda token endpoint');
    }
  }

  /**
   * Fetches and decodes verified user information from the UserInfo endpoint.
   * Note: In VeriFayda 2.0 / MOSIP, the response is returned as a signed JWT string.
   */
  async getUserInfo(userInfoEndpoint: string, accessToken: string): Promise<FaydaUserInfo> {
    try {
      const response = await fetch(userInfoEndpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        this.logger.error(`UserInfo endpoint returned error ${response.status}: ${errorText}`);
        throw new BadGatewayException(`Fayda UserInfo request failed (HTTP ${response.status})`);
      }

      // Check if response is raw text (signed JWT) or json
      const contentType = response.headers.get('content-type') || '';
      let claims: Record<string, any>;

      if (contentType.includes('application/jwt') || contentType.includes('text/plain')) {
        const jwtString = await response.text();
        claims = decodeJwt(jwtString.trim());
      } else {
        const json = await response.json();
        // If the json itself has a jwt or is directly claims
        if (typeof json === 'string') {
          claims = decodeJwt(json);
        } else if (json.userinfo_jwt) {
          claims = decodeJwt(json.userinfo_jwt);
        } else {
          claims = json;
        }
      }

      if (!claims || !claims.sub) {
        throw new BadGatewayException('Fayda UserInfo missing required subject claim (sub)');
      }

      return {
        sub: claims.sub,
        name: claims.name || claims.full_name || '',
        gender: claims.gender || undefined,
        birthdate: claims.birthdate || undefined,
        email: claims.email || undefined,
        phoneNumber: claims.phone || claims.phone_number || undefined,
        ...claims,
      };
    } catch (err: any) {
      if (err instanceof BadGatewayException) throw err;
      this.logger.error(`Error retrieving UserInfo: ${err.message}`);
      throw new BadGatewayException('Failed to retrieve or decode Fayda UserInfo claims');
    }
  }
}
