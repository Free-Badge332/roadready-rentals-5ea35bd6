import { Injectable, BadRequestException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { ScopedDatabaseService } from '../database/scoped-database.service.js';
import { favorites } from '../database/schema/index.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class FavoritesService {
  constructor(private readonly scopedDbService: ScopedDatabaseService) {}

  async getFavorites(userId: string): Promise<string[]> {
    return this.scopedDbService.withUserContext(userId, async (tx) => {
      const rows = await tx
        .select({ listingId: favorites.listingId })
        .from(favorites);

      return rows.map((r) => r.listingId);
    });
  }

  async addFavorite(userId: string, listingId: string): Promise<void> {
    if (!listingId || !UUID_REGEX.test(listingId)) {
      throw new BadRequestException(`Invalid listing ID: must be a valid UUID`);
    }

    await this.scopedDbService.withUserContext(userId, async (tx) => {
      await tx
        .insert(favorites)
        .values({ userId, listingId })
        .onConflictDoNothing();
    });
  }

  async removeFavorite(userId: string, listingId: string): Promise<void> {
    if (!listingId || !UUID_REGEX.test(listingId)) {
      throw new BadRequestException(`Invalid listing ID: must be a valid UUID`);
    }

    await this.scopedDbService.withUserContext(userId, async (tx) => {
      await tx
        .delete(favorites)
        .where(
          and(
            eq(favorites.userId, userId),
            eq(favorites.listingId, listingId),
          ),
        );
    });
  }
}
