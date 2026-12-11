import { IsNotEmpty, IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SubmitPaymentDto {
  @ApiProperty({
    enum: ['chapa', 'telebirr', 'cbe_birr', 'bank_transfer', 'other'],
    description: 'Payment method chosen by the renter',
  })
  @IsNotEmpty()
  @IsIn(['chapa', 'telebirr', 'cbe_birr', 'bank_transfer', 'other'])
  method!: string;

  @ApiPropertyOptional({ description: 'Transaction reference code or bank receipt number' })
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional({ description: 'Transaction reference (snake_case alias)' })
  @IsOptional()
  @IsString()
  tx_ref?: string;

  @ApiPropertyOptional({ description: 'URL to uploaded receipt or proof of payment' })
  @IsOptional()
  @IsString()
  proofUrl?: string;

  @ApiPropertyOptional({ description: 'Proof URL (snake_case alias)' })
  @IsOptional()
  @IsString()
  proof_url?: string;
}
