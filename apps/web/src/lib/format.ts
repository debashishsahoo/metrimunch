const audFormatter = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' });

/** Formats integer cents as Australian dollars, e.g. 1690 → "$16.90". */
export function formatCents(cents: number): string {
  return audFormatter.format(cents / 100);
}

/** Rounds for display only. Calculations always use the unrounded value. */
export function formatNumber(value: number, maximumFractionDigits = 0): string {
  return new Intl.NumberFormat('en-AU', { maximumFractionDigits }).format(value);
}
