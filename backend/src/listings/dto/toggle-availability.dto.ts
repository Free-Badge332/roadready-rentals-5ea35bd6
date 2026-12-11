import { IsBoolean, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ToggleAvailabilityDto {
  @ApiProperty({ description: 'Availability status for rentals' })
  @IsNotEmpty()
  @IsBoolean()
  available!: boolean;
}
