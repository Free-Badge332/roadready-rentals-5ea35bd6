import { IsNotEmpty, IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AdminReviewBookingDto {
  @ApiProperty({
    enum: ['approve', 'reject'],
    description: 'Admin review decision for the rental request',
  })
  @IsNotEmpty()
  @IsIn(['approve', 'reject'])
  action!: 'approve' | 'reject';

  @ApiPropertyOptional({ description: 'Rejection reason (required if action is reject)' })
  @IsOptional()
  @IsString()
  rejectionReason?: string;

  @ApiPropertyOptional({ description: 'Rejection reason (snake_case alias)' })
  @IsOptional()
  @IsString()
  rejection_reason?: string;
}
