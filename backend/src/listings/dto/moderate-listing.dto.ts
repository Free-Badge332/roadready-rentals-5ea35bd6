import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ModerateListingDto {
  @ApiProperty({ enum: ['approved', 'rejected'], description: 'Moderation status decision' })
  @IsNotEmpty()
  @IsIn(['approved', 'rejected'])
  status!: 'approved' | 'rejected';

  @ApiPropertyOptional({ description: 'Rejection reason if status is rejected' })
  @IsOptional()
  @IsString()
  rejectionReason?: string;
}
