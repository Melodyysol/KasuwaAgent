export function formatNaira(amount: number): string {
  const safeInt = Math.trunc(amount || 0);
  return `₦${safeInt.toLocaleString('en-NG')}`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-NG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `kasuwa-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
