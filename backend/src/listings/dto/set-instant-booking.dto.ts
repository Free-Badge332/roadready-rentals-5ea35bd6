import { IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SetInstantBookingDto {
  @ApiProperty({ description: 'Whether renters can book instantly' })
  @IsBoolean()
  enabled!: boolean;
}
