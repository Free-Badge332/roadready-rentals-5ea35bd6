import { IsNotEmpty, IsString, IsOptional, IsNumber, IsArray, IsBoolean, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CheckInHandoverDto {
  @ApiProperty({ description: '6-digit check-in passcode provided by the renter at physical meetup' })
  @IsNotEmpty()
  @IsString()
  passcode!: string;

  @ApiPropertyOptional({ description: 'Vehicle odometer reading in kilometers (for vehicle categories)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  odometerReading?: number;

  @ApiPropertyOptional({ description: 'Vehicle fuel level percent (0-100)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  fuelLevelPercent?: number;

  @ApiProperty({ description: 'Condition observations and inspection notes at handover' })
  @IsNotEmpty()
  @IsString()
  conditionNotes!: string;

  @ApiProperty({ description: 'Array of photo evidence URLs (e.g., front, rear, sides, interior)' })
  @IsArray()
  @IsString({ each: true })
  photoUrls!: string[];

  @ApiPropertyOptional({ description: 'Category-specific checklist answers' })
  @IsOptional()
  checklistAnswers?: Record<string, any>;
}
