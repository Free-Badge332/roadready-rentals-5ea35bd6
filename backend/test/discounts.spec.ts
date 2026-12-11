import 'reflect-metadata';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DiscountsModule } from '../src/discounts/discounts.module.js';
import { DiscountsService } from '../src/discounts/discounts.service.js';
import { ScopedDatabaseService } from '../src/database/scoped-database.service.js';
import { OptionalAuthGuard } from '../src/auth/guards/optional-auth.guard.js';
import { normalizePromoCode, validatePromo } from '../src/discounts/discount-rules.js';
import type { PromoRow } from '../src/discounts/discount-rules.js';

const promo: PromoRow = { code: 'SAVE10', percent: '10', active: true, expires_at: null };
const now = Date.parse('2026-12-11T05:49:00Z');

describe('Promo-code validation', () => {
  it('normalizes surrounding spaces and lowercase codes', () => {
    expect(normalizePromoCode(' save10 ')).toBe('SAVE10');
  });
  it.each([undefined, null, 10, '', '  ', 'X'.repeat(51)])('rejects malformed input %s', value => {
    expect(() => normalizePromoCode(value)).toThrow();
  });
  it('returns only the code and numeric percentage', () => {
    expect(validatePromo(promo, now)).toEqual({ code: 'SAVE10', percent: 10 });
  });
  it('rejects an unknown code', () => {
    expect(() => validatePromo(undefined, now)).toThrow('This code is invalid or expired.');
  });
  it('rejects an inactive code', () => {
    expect(() => validatePromo({ ...promo, active: false }, now)).toThrow();
  });
  it('rejects a code at its expiration time', () => {
    expect(() => validatePromo({ ...promo, expires_at: new Date(now) }, now)).toThrow();
  });
  it('accepts a code before expiration', () => {
    expect(validatePromo({ ...promo, expires_at: new Date(now + 1) }, now).percent).toBe(10);
  });
  it('rejects an invalid expiration value', () => {
    expect(() => validatePromo({ ...promo, expires_at: 'invalid' }, now)).toThrow();
  });
  it.each([0, -1, 101, 'invalid'])('rejects unsafe discount percentages %s', percent => {
    expect(() => validatePromo({ ...promo, percent }, now)).toThrow();
  });
  it('allows a 100 percent code', () => {
    expect(validatePromo({ ...promo, percent: 100 }, now).percent).toBe(100);
  });
  it('uses authenticated database context when a user is present', async () => {
    const tx = { execute: vi.fn().mockResolvedValue([promo]) };
    const scoped = {
      withUserContext: vi.fn(async (_id, callback) => callback(tx)),
      withAnonContext: vi.fn(),
    };
    const service = new DiscountsService(scoped as unknown as ScopedDatabaseService);
    expect(await service.check('SAVE10', '11111111-1111-4111-8111-111111111111')).toEqual({ code: 'SAVE10', percent: 10 });
    expect(scoped.withUserContext).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111', expect.any(Function));
    expect(scoped.withAnonContext).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/discounts/check', () => {
  let app: INestApplication | undefined;
  afterEach(async () => { await app?.close(); });

  async function setup(rows: PromoRow[], failure?: Error) {
    const execute = failure ? vi.fn().mockRejectedValue(failure) : vi.fn().mockResolvedValue(rows);
    const module = await Test.createTestingModule({
      imports: [DiscountsModule],
    })
      .useMocker(token => token === ScopedDatabaseService
        ? { withAnonContext: (callback: (tx: unknown) => unknown) => callback({ execute }) }
        : undefined)
      .overrideGuard(OptionalAuthGuard).useValue({ canActivate: () => true })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    return { app, execute };
  }

  it('serves the exact URL used by Apply and reads a code from the database', async () => {
    const { app, execute } = await setup([promo]);
    const response = await request(app.getHttpServer()).post('/api/v1/discounts/check').send({ code: ' save10 ' });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ code: 'SAVE10', percent: 10 });
    expect(execute).toHaveBeenCalledOnce();
  });
  it('returns 400 rather than a missing-endpoint 404 for an unknown code', async () => {
    const { app } = await setup([]);
    const response = await request(app.getHttpServer()).post('/api/v1/discounts/check').send({ code: 'MISSING' });
    expect(response.status).toBe(400);
    expect(response.body.message).toBe('This code is invalid or expired.');
  });
  it('rejects invalid request bodies before querying the database', async () => {
    const { app, execute } = await setup([promo]);
    const response = await request(app.getHttpServer()).post('/api/v1/discounts/check').send({ code: 123 });
    expect(response.status).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });
  it('does not disguise database failures as invalid promotional codes', async () => {
    const { app } = await setup([], new Error('Database unavailable'));
    const response = await request(app.getHttpServer()).post('/api/v1/discounts/check').send({ code: 'SAVE10' });
    expect(response.status).toBe(500);
    expect(response.body.message).toBe('Internal server error');
  });
});