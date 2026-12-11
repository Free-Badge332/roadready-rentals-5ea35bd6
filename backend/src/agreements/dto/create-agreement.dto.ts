import { IsOptional, IsUUID, IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateAgreementDto {
  @ApiPropertyOptional({ description: 'Booking UUID' })
  @IsOptional()
  @IsUUID()
  bookingId?: string;

  @ApiPropertyOptional({ description: 'Booking UUID (snake_case alias)' })
  @IsOptional()
  @IsUUID()
  booking_id?: string;

  @ApiPropertyOptional({ description: 'Listing UUID' })
  @IsOptional()
  @IsUUID()
  listingId?: string;

  @ApiPropertyOptional({ description: 'Listing UUID (snake_case alias)' })
  @IsOptional()
  @IsUUID()
  listing_id?: string;

  @ApiPropertyOptional({ description: 'Renter user UUID' })
  @IsOptional()
  @IsUUID()
  renterId?: string;

  @ApiPropertyOptional({ description: 'Renter user UUID (snake_case alias)' })
  @IsOptional()
  @IsUUID()
  renter_id?: string;

  @ApiProperty({ description: 'Legal rental contract terms' })
  @IsNotEmpty()
  @IsString()
  terms!: string;
}
