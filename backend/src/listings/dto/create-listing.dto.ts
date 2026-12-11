import { IsNotEmpty, IsString, IsNumber, IsOptional, IsArray, IsBoolean, IsIn, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateListingDto {
  @ApiProperty({ enum: ['property', 'vehicle', 'equipment'] })
  @IsNotEmpty()
  @IsIn(['property', 'vehicle', 'equipment'])
  kind!: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  category!: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  neighborhood!: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  price!: number;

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

  @ApiPropertyOptional({ enum: ['draft', 'pending'] })
  @IsOptional()
  @IsIn(['draft', 'pending'])
  status?: string;
}
