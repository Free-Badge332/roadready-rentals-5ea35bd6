import { IsNotEmpty, IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class VerifyPaymentDto {
  @ApiProperty({
    enum: ['verify', 'reject'],
    description: 'Administrative decision on submitted payment',
  })
  @IsNotEmpty()
  @IsIn(['verify', 'reject'])
  action!: 'verify' | 'reject';

  @ApiPropertyOptional({ description: 'Admin verification notes or rejection explanation' })
  @IsOptional()
  @IsString()
  notes?: string;
}
