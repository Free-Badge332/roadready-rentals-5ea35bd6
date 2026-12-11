import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { ScopedDatabaseService } from '../database/scoped-database.service.js';
import { normalizePromoCode, validatePromo } from './discount-rules.js';
import type { PromoRow } from './discount-rules.js';

@Injectable()
export class DiscountsService {
  constructor(private readonly scopedDbService: ScopedDatabaseService) {}

  async check(value: unknown): Promise<{ code: string; percent: number }> {
    const code = normalizePromoCode(value);
    // promo_codes is not readable by renters (access policies hide it), so the
    // server looks up exactly the submitted code with its own connection and
    // returns only the code and percent — never the table itself.
    const rows = await this.scopedDbService.getRawDb().execute<PromoRow>(sql`
      SELECT code, percent, active, expires_at
      FROM public.promo_codes
      WHERE upper(code) = ${code}
      LIMIT 1
    `);
    return validatePromo(rows[0]);
  }
}
