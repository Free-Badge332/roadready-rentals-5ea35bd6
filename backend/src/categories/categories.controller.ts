import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { CategoriesService, CategoryResponse } from './categories.service.js';
import { OptionalAuthGuard } from '../auth/guards/optional-auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/auth.guard.js';

@ApiTags('Categories')
@Controller('api/v1/categories')
@UseGuards(OptionalAuthGuard)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'Retrieve rental categories' })
  @ApiResponse({ status: 200, description: 'List of rental categories' })
  async getCategories(@Req() req: AuthenticatedRequest): Promise<CategoryResponse[]> {
    return this.categoriesService.findAll(req.user?.id);
  }
}
