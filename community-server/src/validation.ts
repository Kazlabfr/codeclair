export function normalizeDomain(input: unknown): string | null {
  if (typeof input !== "string") return null;
  let value = input.trim().toLowerCase();
  if (!value || value.length > 253) return null;
  try {
    if (value.includes("://")) value = new URL(value).hostname;
  } catch {
    return null;
  }
  value = value.replace(/^www\./, "").replace(/\.$/, "");
  if (
    value === "localhost" ||
    /^127(?:\.\d{1,3}){3}$/.test(value) ||
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(value)
  ) return value;
  return null;
}

export function normalizeCouponCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim().replace(/\s+/g, "").toUpperCase();
  if (value.length < 3 || value.length > 40) return null;
  return /^[A-Z0-9][A-Z0-9_-]*$/.test(value) ? value : null;
}

export function safeCurrency(input: unknown): string | null {
  if (input === null || input === undefined) return null;
  if (typeof input !== "string") return null;
  const value = input.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(value) ? value : null;
}
