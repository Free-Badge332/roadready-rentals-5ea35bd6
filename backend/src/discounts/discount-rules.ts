import { BadRequestException } from '@nestjs/common';

export type PromoRow = {
  code: string;
  percent: number | string;
  active: boolean;
  expires_at: Date | string | null;
};

export function normalizePromoCode(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 50) {
    throw new BadRequestException('Enter a promotional code of 1 to 50 characters.');
  }
  return value.trim().toUpperCase();
}

export function validatePromo(row: PromoRow | undefined, now = Date.now()): { code: string; percent: number } {
  const percent = Number(row?.percent);
  const expiresAt = row?.expires_at == null ? null : new Date(row.expires_at).getTime();
  if (!row || row.active !== true || !Number.isFinite(percent) || percent <= 0 || percent > 100 ||
      (expiresAt !== null && (!Number.isFinite(expiresAt) || expiresAt <= now))) {
    throw new BadRequestException('This code is invalid or expired.');
  }
  return { code: row.code, percent };
}