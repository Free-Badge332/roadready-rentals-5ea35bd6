import { IsNotEmpty, IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ResolveDisputeDto {
  @ApiProperty({ enum: ['resolve', 'dismiss'], description: 'Admin resolution action' })
  @IsNotEmpty()
  @IsIn(['resolve', 'dismiss'])
  action!: 'resolve' | 'dismiss';

  @ApiProperty({ description: 'Resolution explanation and settlement rationale' })
  @IsNotEmpty()
  @IsString()
  notes!: string;

  @ApiPropertyOptional({
    enum: ['release', 'hold'],
    description: 'Owner payout decision: release payout or hold funds',
  })
  @IsOptional()
  @IsIn(['release', 'hold'])
  payoutAction?: 'release' | 'hold';

  @ApiPropertyOptional({
    enum: ['refund', 'retain', 'partial'],
    description: 'Security deposit decision: refund to renter or retain for damages',
  })
  @IsOptional()
  @IsIn(['refund', 'retain', 'partial'])
  depositAction?: 'refund' | 'retain' | 'partial';
}
