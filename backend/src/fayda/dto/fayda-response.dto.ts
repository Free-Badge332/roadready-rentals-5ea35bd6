import { ApiProperty } from '@nestjs/swagger';

export class InitiateVerificationResponseDto {
  @ApiProperty({ description: 'Full authorization URL for Fayda eSignet redirect' })
  authorizationUrl!: string;

  @ApiProperty({ description: 'Timestamp when this verification transaction expires' })
  expiresAt!: string;
}

export class FaydaStatusResponseDto {
  @ApiProperty({
    description: 'Current verification status',
    enum: ['not_verified', 'pending', 'verified', 'failed', 'revoked'],
  })
  verificationStatus!: string;

  @ApiProperty({ description: 'Boolean flag indicating verified status' })
  verified!: boolean;

  @ApiProperty({ description: 'Verified legal name from Fayda (if verified)' })
  legalName?: string;

  @ApiProperty({ description: 'Timestamp when identity was verified' })
  verifiedAt?: string;
}
