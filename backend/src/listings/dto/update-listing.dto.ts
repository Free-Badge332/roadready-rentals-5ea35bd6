import { IsString, IsNumber, IsOptional, IsArray, IsBoolean, IsIn, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateListingDto {
  @ApiPropertyOptional({ enum: ['property', 'vehicle', 'equipment'] })
  @IsOptional()
  @IsIn(['property', 'vehicle', 'equipment'])
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  neighborhood?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @ApiPropertyOptional({ enum: ['month', 'day', 'hour'] })
  @IsOptional()
  @IsString()
  price_unit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  bedrooms?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  bathrooms?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  size_sqm?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  furnishing?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  amenities?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  min_term?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deposit?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  make?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  model?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  year?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  transmission?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fuel?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  seats?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  condition?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  with_operator?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  instant_booking?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  images?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contact_phone?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  specifications?: Record<string, any>;

  @ApiPropertyOptional({ enum: ['draft', 'pending', 'approved', 'rejected', 'archived'] })
  @IsOptional()
  @IsIn(['draft', 'pending', 'approved', 'rejected', 'archived'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  available?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  change_request_pending?: boolean;
}
