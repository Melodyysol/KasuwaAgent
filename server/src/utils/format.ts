export function formatNaira(amount: number): string {
  const safeInt = Math.trunc(amount);
  return `₦${safeInt.toLocaleString('en-NG')}`;
}

export function parseAliases(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => String(item).trim())
        .filter((item) => item.length > 0);
    }
  } catch {
    // Fallback if aliases was stored as comma-separated text
  }
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function serializeAliases(aliases: string[]): string {
  const cleaned = Array.from(
    new Set(aliases.map((a) => a.trim().toLowerCase()).filter(Boolean)),
  );
  return JSON.stringify(cleaned);
}

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
