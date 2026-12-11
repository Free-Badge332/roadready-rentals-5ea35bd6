import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { ScopedDatabaseService } from '../database/scoped-database.service.js';
import { reports } from '../database/schema/index.js';
import { CreateReportDto } from './dto/create-report.dto.js';

export interface ReportResponse {
  id: string;
  reporter_id: string;
  listing_id: string | null;
  booking_id: string | null;
  kind: string;
  reason: string;
  details: string;
  status: string;
  admin_note: string;
  created_at: string;
}

@Injectable()
export class ReportsService {
  constructor(private readonly scopedDbService: ScopedDatabaseService) {}

  private serialize(row: typeof reports.$inferSelect): ReportResponse {
    return {
      id: row.id,
      reporter_id: row.reporterId,
      listing_id: row.listingId,
      booking_id: row.bookingId,
      kind: row.kind,
      reason: row.reason,
      details: row.details,
      status: row.status,
      admin_note: row.adminNote,
      created_at: row.createdAt?.toISOString() ?? new Date().toISOString(),
    };
  }

  async createReport(userId: string, dto: CreateReportDto): Promise<ReportResponse> {
    const listingId = dto.listingId ?? dto.listing_id ?? null;
    const bookingId = dto.bookingId ?? dto.booking_id ?? null;

    return this.scopedDbService.withUserContext(userId, async (tx) => {
      const [newReport] = await tx
        .insert(reports)
        .values({
          reporterId: userId,
          kind: dto.kind ?? 'listing',
          listingId,
          bookingId,
          reason: dto.reason,
          details: dto.details ?? '',
          status: 'open',
        })
        .returning();

      return this.serialize(newReport);
    });
  }

  async getRenterReports(userId: string): Promise<ReportResponse[]> {
    return this.scopedDbService.withUserContext(userId, async (tx) => {
      const rows = await tx
        .select()
        .from(reports)
        .where(eq(reports.reporterId, userId))
        .orderBy(desc(reports.createdAt));

      return rows.map((r) => this.serialize(r));
    });
  }
}
