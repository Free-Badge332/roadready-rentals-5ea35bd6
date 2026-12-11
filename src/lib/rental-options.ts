export function hourlyQuote(rate: number, start: string, end: string) {
  const milliseconds = Date.parse(end) - Date.parse(start);
  if (!Number.isFinite(milliseconds) || milliseconds <= 0 || !Number.isFinite(rate) || rate <= 0) return { units: 0, total: 0 };
  const units = Math.ceil(milliseconds / 3600000);
  return { units, total: units * rate };
}

export function discountQuote(base: number, percent: number) {
  if (!Number.isFinite(base) || base < 0 || !Number.isFinite(percent) || percent < 0 || percent > 100) throw new Error("Invalid discount");
  return Math.round(base * percent) / 100;
}

export function canInstantBook(enabled: boolean, ownerVerified: boolean) {
  return enabled && ownerVerified;
}