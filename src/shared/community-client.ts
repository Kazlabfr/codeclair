import { getAnonymousId } from "./storage";
import type {
  CommunityCouponResponse,
  CouponResult,
  Settings
} from "./types";

const REQUEST_TIMEOUT_MS = 3500;

function apiUrl(settings: Settings, path: string): string {
  return `${settings.apiBaseUrl.replace(/\/+$/, "")}${path}`;
}

async function fetchWithTimeout(input: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchCommunityCoupons(
  settings: Settings,
  domain: string
): Promise<CommunityCouponResponse> {
  if (!settings.communityEnabled) {
    return {
      domain,
      coupons: [],
      generatedAt: new Date().toISOString(),
      privacy: "domain-only"
    };
  }
  const response = await fetchWithTimeout(
    apiUrl(settings, `/v1/coupons?domain=${encodeURIComponent(domain)}`),
    { headers: { Accept: "application/json" } }
  );
  if (!response.ok) throw new Error(`Communauté indisponible (${response.status})`);
  return response.json() as Promise<CommunityCouponResponse>;
}

export async function reportCommunityResults(
  settings: Settings,
  domain: string,
  results: CouponResult[],
  currency: string | null
): Promise<void> {
  if (!settings.communityEnabled || !settings.contributeAnonymous) return;
  const useful = results
    .filter((result) => result.status !== "unknown")
    .slice(0, 40)
    .map((result) => ({
      code: result.code,
      result: result.status === "rejected" ? "failure" : "success",
      savingCents: result.saving === null ? null : Math.max(0, Math.round(result.saving * 100)),
      currency
    }));
  if (!useful.length) return;
  const anonymousId = await getAnonymousId();
  const response = await fetchWithTimeout(apiUrl(settings, "/v1/reports"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domain, anonymousId, reports: useful })
  });
  if (!response.ok) throw new Error(`Contribution refusée (${response.status})`);
}
