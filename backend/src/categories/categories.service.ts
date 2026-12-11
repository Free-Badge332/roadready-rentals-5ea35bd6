import { Injectable } from '@nestjs/common';
import { asc } from 'drizzle-orm';
import { ScopedDatabaseService } from '../database/scoped-database.service.js';
import { categories } from '../database/schema/index.js';

export interface CategoryResponse {
  id: string;
  kind: string;
  label: string;
  blurb: string;
  active: boolean;
  sort: number;
}

@Injectable()
export class CategoriesService {
  constructor(private readonly scopedDbService: ScopedDatabaseService) {}

  async findAll(userId?: string): Promise<CategoryResponse[]> {
    const queryFn = async (tx: any) => {
      const rows = await tx
        .select()
        .from(categories)
        .orderBy(asc(categories.sort));

      return rows.map((c: typeof categories.$inferSelect): CategoryResponse => ({
        id: c.id,
        kind: c.kind,
        label: c.label,
        blurb: c.blurb,
        active: c.active,
        sort: c.sort,
      }));
    };

    if (userId) {
      return this.scopedDbService.withUserContext(userId, queryFn);
    }
    return this.scopedDbService.withAnonContext(queryFn);
  }
}
