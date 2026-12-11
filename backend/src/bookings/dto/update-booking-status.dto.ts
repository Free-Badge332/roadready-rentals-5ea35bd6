import { IsNotEmpty, IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateBookingStatusDto {
  @ApiProperty({
    enum: [
      'pending',
      'pending_admin_review',
      'rejected_by_admin',
      'pending_owner_approval',
      'declined',
      'declined_by_owner',
      'accepted',
      'accepted_awaiting_payment',
      'payment_submitted',
      'payment_rejected',
      'confirmed',
      'approved',
      'active',
      'completed',
      'cancelled',
      'disputed',
    ],
  })
  @IsNotEmpty()
  @IsIn([
    'pending',
    'pending_admin_review',
    'rejected_by_admin',
    'pending_owner_approval',
    'declined',
    'declined_by_owner',
    'accepted',
    'accepted_awaiting_payment',
    'payment_submitted',
    'payment_rejected',
    'confirmed',
    'approved',
    'active',
    'completed',
    'cancelled',
    'disputed',
  ])
  status!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ownerNote?: string;

  @ApiPropertyOptional({ description: 'Owner note (snake_case alias)' })
  @IsOptional()
  @IsString()
  owner_note?: string;
}
