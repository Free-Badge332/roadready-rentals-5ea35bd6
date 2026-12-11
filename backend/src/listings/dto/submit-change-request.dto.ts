import { IsNotEmpty, IsObject } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SubmitChangeRequestDto {
  @ApiProperty({ description: 'Whitelisted modified fields for the approved listing' })
  @IsNotEmpty()
  @IsObject()
  requestedChanges!: Record<string, any>;
}
