import { Controller, Get, Post, Delete, Param, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { FavoritesService } from './favorites.service.js';
import { AuthGuard } from '../auth/guards/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/auth.guard.js';

@ApiTags('Favorites')
@ApiBearerAuth('JWT-auth')
@Controller('api/v1/favorites')
@UseGuards(AuthGuard)
export class FavoritesController {
  constructor(private readonly favoritesService: FavoritesService) {}

  @Get()
  @ApiOperation({ summary: 'Retrieve current user favorite listing IDs' })
  @ApiResponse({ status: 200, description: 'List of listing IDs' })
  async getFavorites(@Req() req: AuthenticatedRequest): Promise<string[]> {
    return this.favoritesService.getFavorites(req.user.id);
  }

  @Post(':listingId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Save listing to favorites' })
  @ApiParam({ name: 'listingId', description: 'Listing UUID' })
  @ApiResponse({ status: 204, description: 'Favorite added' })
  async addFavorite(
    @Param('listingId') listingId: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<void> {
    await this.favoritesService.addFavorite(req.user.id, listingId);
  }

  @Delete(':listingId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove listing from favorites' })
  @ApiParam({ name: 'listingId', description: 'Listing UUID' })
  @ApiResponse({ status: 204, description: 'Favorite removed' })
  async removeFavorite(
    @Param('listingId') listingId: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<void> {
    await this.favoritesService.removeFavorite(req.user.id, listingId);
  }
}
