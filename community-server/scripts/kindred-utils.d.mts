export interface KindredBrand {
  name?: unknown;
  domains?: unknown;
  domain?: unknown;
}

export function normalizeImportedCode(value: unknown): string | null;
export function normalizeImportedDomain(value: unknown): string | null;
export function extractExplicitCodes(summary: unknown, redeemUrl: unknown): string[];
export function domainsFromBrand(brand: KindredBrand | null | undefined): string[];
export function isBrandLikeCode(code: unknown, domain: unknown): boolean;
