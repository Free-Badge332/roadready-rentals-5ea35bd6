import { IsNotEmpty, IsString, IsIn, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreatePayoutMethodDto {
  @ApiProperty({ description: 'Bank or financial institution name (e.g. Commercial Bank of Ethiopia, Telebirr)' })
  @IsNotEmpty()
  @IsString()
  bankName!: string;

  @ApiProperty({ description: 'Full legal name on bank or mobile wallet account' })
  @IsNotEmpty()
  @IsString()
  accountHolderName!: string;

  @ApiProperty({ description: 'Account number or mobile money wallet phone number' })
  @IsNotEmpty()
  @IsString()
  accountNumber!: string;

  @ApiPropertyOptional({ enum: ['bank_transfer', 'telebirr', 'cbe_birr'], default: 'bank_transfer' })
  @IsOptional()
  @IsIn(['bank_transfer', 'telebirr', 'cbe_birr'])
  payoutMethod?: 'bank_transfer' | 'telebirr' | 'cbe_birr';

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
