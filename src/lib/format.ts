export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safe < 0 ? '-' : '';
  const digits = Math.abs(safe).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}Rp ${grouped}`;
}

export function formatGrams(grams: number): string {
  return `${grams}g`;
}

export function formatOrderDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(timestamp));
}

export function formatIndonesianDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(timestamp));
}
