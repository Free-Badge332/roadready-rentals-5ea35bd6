import { IsOptional, IsString, IsIn } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateAgreementDto {
  @ApiPropertyOptional({ description: 'Updated agreement terms' })
  @IsOptional()
  @IsString()
  terms?: string;

  @ApiPropertyOptional({ enum: ['draft', 'shared', 'accepted', 'cancelled'] })
  @IsOptional()
  @IsIn(['draft', 'shared', 'accepted', 'cancelled'])
  status?: string;
}
