import { IsNotEmpty, IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class OwnerDecisionBookingDto {
  @ApiProperty({
    enum: ['accept', 'decline'],
    description: 'Owner decision for the forwarded rental request',
  })
  @IsNotEmpty()
  @IsIn(['accept', 'decline'])
  action!: 'accept' | 'decline';

  @ApiPropertyOptional({ description: 'Decline reason or owner note' })
  @IsOptional()
  @IsString()
  declineReason?: string;

  @ApiPropertyOptional({ description: 'Decline reason (snake_case alias)' })
  @IsOptional()
  @IsString()
  decline_reason?: string;
}
