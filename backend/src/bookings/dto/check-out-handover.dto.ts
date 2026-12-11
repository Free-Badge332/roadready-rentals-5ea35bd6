import { IsNotEmpty, IsString, IsOptional, IsNumber, IsArray, IsBoolean, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CheckOutHandoverDto {
  @ApiPropertyOptional({ description: 'Vehicle odometer reading upon return' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  odometerReading?: number;

  @ApiPropertyOptional({ description: 'Vehicle fuel level percent upon return (0-100)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  fuelLevelPercent?: number;

  @ApiProperty({ description: 'Return condition notes and check-out inspection observations' })
  @IsNotEmpty()
  @IsString()
  conditionNotes!: string;

  @ApiProperty({ description: 'Array of return photo evidence URLs' })
  @IsArray()
  @IsString({ each: true })
  photoUrls!: string[];

  @ApiPropertyOptional({ description: 'Whether damage, missing parts, or discrepancies were found' })
  @IsOptional()
  @IsBoolean()
  damageReported?: boolean;

  @ApiPropertyOptional({ description: 'Detailed description of damage or discrepancies if reported' })
  @IsOptional()
  @IsString()
  damageDescription?: string;

  @ApiPropertyOptional({ description: 'Category-specific return checklist answers' })
  @IsOptional()
  checklistAnswers?: Record<string, any>;
}
