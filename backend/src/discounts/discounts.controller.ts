import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiResponse, ApiTags } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { OptionalAuthGuard } from '../auth/guards/optional-auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/auth.guard.js';
import { DiscountsService } from './discounts.service.js';

export class CheckPromoCodeDto {
  @ApiProperty({ description: 'Promotional code', maxLength: 50 })
  @IsString()
  @Length(1, 50)
  code: string;
}

@ApiTags('Discounts')
@Controller('api/v1/discounts')
export class DiscountsController {
  constructor(private readonly discountsService: DiscountsService) {}

  @Post('check')
  @HttpCode(200)
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Validate a promotional code' })
  @ApiResponse({ status: 200, description: 'Valid code and discount percentage' })
  @ApiResponse({ status: 400, description: 'Invalid, inactive, or expired code' })
  async check(@Body() dto: CheckPromoCodeDto, @Req() req: AuthenticatedRequest) {
    void req;
    return this.discountsService.check(dto.code);
  }
}