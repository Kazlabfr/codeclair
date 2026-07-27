const CURRENCY_SYMBOLS: Record<string, string> = {
  "€": "EUR",
  "$": "USD",
  "£": "GBP",
  "CHF": "CHF",
  "EUR": "EUR",
  "USD": "USD",
  "GBP": "GBP"
};

export function normalizeCode(value: string): string {
  return value.trim().replace(/\s+/g, "").toUpperCase();
}

export function normalizeCodes(values: string[]): string[] {
  const seen = new Set<string>();
  const codes: string[] = [];

  for (const value of values) {
    const code = normalizeCode(value);
    if (!code || code.length < 3 || code.length > 40 || seen.has(code)) continue;
    if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(code)) continue;
    seen.add(code);
    codes.push(code);
  }

  return codes;
}

export function splitCodes(value: string): string[] {
  return normalizeCodes(value.split(/[\n,;]+/));
}

export function parsePrice(text: string): { amount: number; currency: string | null } | null {
  const compact = text.replace(/\u00a0|\u202f/g, " ").trim();
  const currencyMatch = compact.match(/€|\$|£|CHF|EUR|USD|GBP/i);
  const candidates = [...compact.matchAll(/\d(?:[\d\s.,]*\d)?/g)];
  if (!candidates.length) return null;

  const raw = candidates[candidates.length - 1][0].replace(/\s/g, "");
  let normalized = raw;
  const comma = raw.lastIndexOf(",");
  const dot = raw.lastIndexOf(".");

  if (comma > dot) {
    normalized = raw.replace(/\./g, "").replace(",", ".");
  } else if (dot > comma && dot !== -1) {
    const decimalDigits = raw.length - dot - 1;
    normalized = decimalDigits <= 2 ? raw.replace(/,/g, "") : raw.replace(/\./g, "");
  } else {
    normalized = raw.replace(/[.,]/g, "");
  }

  const amount = Number(normalized);
  if (!Number.isFinite(amount)) return null;

  const symbol = currencyMatch?.[0]?.toUpperCase() ?? null;
  return {
    amount,
    currency: symbol ? CURRENCY_SYMBOLS[symbol] ?? symbol : null
  };
}

export function formatMoney(amount: number | null, currency: string | null): string {
  if (amount === null) return "—";
  try {
    return new Intl.NumberFormat("fr-FR", {
      style: currency ? "currency" : "decimal",
      currency: currency ?? undefined,
      maximumFractionDigits: 2
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)}${currency ? ` ${currency}` : ""}`;
  }
}

export function uniqueCodesForDomain(
  domain: string,
  manualCodes: string[],
  settingsCodes: string[],
  domainCodes: string[],
  communityCodes: string[],
  starterCodes: string[],
  pageCodes: string[]
): string[] {
  void domain;
  return normalizeCodes([
    ...manualCodes,
    ...domainCodes,
    ...settingsCodes,
    ...communityCodes,
    ...pageCodes,
    ...starterCodes
  ]);
}
