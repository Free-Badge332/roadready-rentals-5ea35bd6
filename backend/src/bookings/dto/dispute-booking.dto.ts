import { IsNotEmpty, IsString, IsOptional, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class DisputeBookingDto {
  @ApiProperty({ description: 'Primary reason for raising a rental dispute' })
  @IsNotEmpty()
  @IsString()
  reason!: string;

  @ApiProperty({ description: 'Detailed explanation of the dispute' })
  @IsNotEmpty()
  @IsString()
  details!: string;

  @ApiPropertyOptional({ description: 'Photo or document evidence URLs' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  evidenceUrls?: string[];
}
