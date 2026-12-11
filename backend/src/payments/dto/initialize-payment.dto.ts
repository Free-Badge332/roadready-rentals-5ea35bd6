import { IsNotEmpty, IsUUID, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class InitializeChapaPaymentDto {
  @ApiProperty({ description: 'Booking ID being paid for' })
  @IsNotEmpty()
  @IsUUID()
  bookingId!: string;

  @ApiPropertyOptional({ description: 'Optional payment return URL override' })
  @IsOptional()
  @IsString()
  returnUrl?: string;
}
