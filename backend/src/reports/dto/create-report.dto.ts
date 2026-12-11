import { IsNotEmpty, IsString, IsOptional, IsUUID, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateReportDto {
  @ApiPropertyOptional({ enum: ['listing', 'rental', 'dispute', 'support'], default: 'listing' })
  @IsOptional()
  @IsIn(['listing', 'rental', 'dispute', 'support'])
  kind?: string;

  @ApiPropertyOptional({ description: 'Listing UUID' })
  @IsOptional()
  @IsUUID()
  listingId?: string;

  @ApiPropertyOptional({ description: 'Listing UUID (snake_case alias)' })
  @IsOptional()
  @IsUUID()
  listing_id?: string;

  @ApiPropertyOptional({ description: 'Booking UUID' })
  @IsOptional()
  @IsUUID()
  bookingId?: string;

  @ApiPropertyOptional({ description: 'Booking UUID (snake_case alias)' })
  @IsOptional()
  @IsUUID()
  booking_id?: string;

  @ApiProperty({ description: 'Reason for report' })
  @IsNotEmpty()
  @IsString()
  reason!: string;

  @ApiPropertyOptional({ description: 'Additional details' })
  @IsOptional()
  @IsString()
  details?: string;

  @ApiPropertyOptional({ description: 'Reporter ID (optional, derived from JWT)' })
  @IsOptional()
  @IsString()
  reporter_id?: string;
}
