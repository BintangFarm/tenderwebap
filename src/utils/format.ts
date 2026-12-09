export function formatNumber(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return new Intl.NumberFormat('en-US').format(val);
}

export function formatCurrency(val: number | null | undefined, currency = 'IDR'): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const abs = Math.abs(val);
  if (currency === 'IDR') {
    if (abs >= 1_000_000_000_000) return `IDR ${(val / 1_000_000_000_000).toFixed(2)}T`;
    if (abs >= 1_000_000_000) return `IDR ${(val / 1_000_000_000).toFixed(2)}B`;
    if (abs >= 1_000_000) return `IDR ${(val / 1_000_000).toFixed(2)}M`;
    return `IDR ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(val)}`;
  }
  return `${currency} ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(val)}`;
}

export function formatExactCurrency(val: number | null | undefined, currency = 'IDR'): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return `${currency} ${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(val)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
