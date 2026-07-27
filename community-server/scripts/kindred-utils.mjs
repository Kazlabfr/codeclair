const CODE_MARKERS = [
  /\b(?:promo(?:tional)?|coupon|discount|voucher)\s+code\s*(?:is|:|=|-)?\s*["“'‘]?([a-z0-9][a-z0-9_-]{2,39})/gi,
  /\b(?:code\s+(?:promo|promotionnel|de réduction|avantage)|avec\s+le\s+code)\s*(?:est|:|=|-)?\s*["“'‘]?([a-z0-9][a-z0-9_-]{2,39})/gi,
  /\b(?:use|apply|enter|redeem)\s+(?:the\s+)?code\s*["“'‘]?([a-z0-9][a-z0-9_-]{2,39})/gi,
  /\b(?:utilisez|appliquez|entrez|saisissez)\s+(?:le\s+)?code\s*["“'‘]?([a-z0-9][a-z0-9_-]{2,39})/gi
];

const URL_CODE_KEYS = new Set([
  "code",
  "coupon",
  "coupon_code",
  "couponcode",
  "promo",
  "promo_code",
  "promocode",
  "voucher",
  "voucher_code"
]);

const STOP_WORDS = new Set([
  "PROMO",
  "COUPON",
  "CODE",
  "DISCOUNT",
  "VOUCHER",
  "HERE",
  "NOW",
  "TODAY",
  "CHECKOUT",
  "ONLINE",
  "OFFER",
  "SALE",
  "NONE",
  "NULL"
]);

const AFFILIATE_HOSTS = [
  "pxf.io",
  "awin1.com",
  "linksynergy.com",
  "shareasale.com",
  "impact.com",
  "impactradius.com",
  "admitad.com",
  "linkshare.com"
];

export function normalizeImportedCode(value) {
  const code = String(value ?? "").trim().replace(/\s+/g, "").toUpperCase();
  if (
    code.length < 3 ||
    code.length > 40 ||
    !/^[A-Z0-9][A-Z0-9_-]*$/.test(code) ||
    STOP_WORDS.has(code)
  ) {
    return null;
  }
  return code;
}

export function normalizeImportedDomain(value) {
  let candidate = String(value ?? "").trim().toLowerCase();
  if (!candidate) return null;
  try {
    if (candidate.includes("://")) candidate = new URL(candidate).hostname;
  } catch {
    return null;
  }
  candidate = candidate.replace(/^www\./, "").replace(/\.$/, "");
  if (
    candidate.length > 253 ||
    !candidate.includes(".") ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(candidate)
  ) {
    return null;
  }
  return candidate;
}

export function extractExplicitCodes(summary, redeemUrl) {
  const codes = new Set();
  const text = String(summary ?? "");
  for (const pattern of CODE_MARKERS) {
    pattern.lastIndex = 0;
    for (const match of text.matchAll(pattern)) {
      const code = normalizeImportedCode(match[1]);
      if (code) codes.add(code);
    }
  }

  try {
    const url = new URL(String(redeemUrl ?? ""));
    for (const [key, value] of url.searchParams) {
      if (!URL_CODE_KEYS.has(key.toLowerCase())) continue;
      const code = normalizeImportedCode(value);
      if (code) codes.add(code);
    }
  } catch {
    // Certains liens du jeu de données sont absents ou historiques.
  }
  return [...codes];
}

// Écarte les pseudo-codes qui ne sont que le nom de la boutique
// (ex. « FNAC » pour fnac.com) : jamais de vrais codes promo.
export function isBrandLikeCode(code, domain) {
  const compactCode = String(code ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const label = String(domain ?? "").split(".")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!compactCode || !label) return false;
  return compactCode === label || compactCode === `${label}com` || compactCode === `${label}fr`;
}

export function domainsFromBrand(brand) {
  const raw = Array.isArray(brand?.domains)
    ? brand.domains
    : typeof brand?.domain === "string"
      ? [brand.domain]
      : [];
  const safe = [...new Set(raw.map(normalizeImportedDomain).filter(Boolean))]
    .filter((domain) => !AFFILIATE_HOSTS.some(
      (host) => domain === host || domain.endsWith(`.${host}`)
    ));
  const brandKey = String(brand?.name ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
  if (brandKey.length < 3) return safe;
  const matching = safe.filter((domain) =>
    domain.replace(/[^a-z0-9]/g, "").includes(brandKey)
  );
  return matching.length ? matching : safe;
}
