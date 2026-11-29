const audFormatter = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' });

/** Formats integer cents as Australian dollars, e.g. 1690 → "$16.90". */
export function formatCents(cents: number): string {
  return audFormatter.format(cents / 100);
}

/** Rounds for display only. Calculations always use the unrounded value. */
export function formatNumber(value: number, maximumFractionDigits = 0): string {
  return new Intl.NumberFormat('en-AU', { maximumFractionDigits }).format(value);
}

/** "170 g", "500 ml", "1 each". */
export function formatQuantity(amount: number, unit: 'g' | 'ml' | 'each'): string {
  return unit === 'each' ? `${formatNumber(amount, 1)} each` : `${formatNumber(amount, 1)} ${unit}`;
}

/** Unit price as shown on Australian shelf labels, e.g. "$1.47 per 100 g". */
export function formatUnitPrice(centsPer100: number, unit: 'g' | 'ml'): string {
  return `${formatCents(centsPer100)} per 100 ${unit}`;
}

const dateFormatter = new Intl.DateTimeFormat('en-AU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** "29 Nov 2026". */
export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}
