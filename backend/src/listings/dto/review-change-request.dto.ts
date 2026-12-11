import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ReviewChangeRequestDto {
  @ApiProperty({ enum: ['approve', 'reject'], description: 'Moderation decision' })
  @IsNotEmpty()
  @IsIn(['approve', 'reject'])
  action!: 'approve' | 'reject';

  @ApiPropertyOptional({ description: 'Feedback or explanation for the owner' })
  @IsOptional()
  @IsString()
  feedback?: string;
}
