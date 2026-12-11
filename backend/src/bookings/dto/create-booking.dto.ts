import { IsNotEmpty, IsUUID, IsString, IsOptional, IsNumber, IsIn, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateBookingDto {
  @ApiPropertyOptional({ description: 'Listing UUID' })
  @IsOptional()
  @IsUUID()
  listingId?: string;

  @ApiPropertyOptional({ description: 'Listing UUID (snake_case alias)' })
  @IsOptional()
  @IsUUID()
  listing_id?: string;

  @ApiPropertyOptional({ description: 'Rental start date (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Rental start date (snake_case alias)' })
  @IsOptional()
  @IsString()
  start_date?: string;

  @ApiPropertyOptional({ description: 'Rental end date (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Rental end date (snake_case alias)' })
  @IsOptional()
  @IsString()
  end_date?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  units?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  total?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  message?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  renterName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  renter_name?: string;

  @ApiPropertyOptional({ enum: ['rental', 'viewing'], default: 'rental' })
  @IsOptional()
  @IsIn(['rental', 'viewing'])
  kind?: string;
}
