export type ScanState = "idle" | "ready" | "running" | "done" | "error";

export type CouponStatus = "accepted" | "rejected" | "unknown" | "best";

export interface CouponResult {
  code: string;
  status: CouponStatus;
  totalBefore: number | null;
  totalAfter: number | null;
  saving: number | null;
  message: string;
}

export interface PageSnapshot {
  url: string;
  domain: string;
  fieldFound: boolean;
  buttonFound: boolean;
  baselineTotal: number | null;
  currency: string | null;
  detectedCodes: string[];
}

export interface TestProgress {
  current: number;
  total: number;
  code: string;
  result?: CouponResult;
}

export interface TestSummary {
  baselineTotal: number | null;
  finalTotal: number | null;
  currency: string | null;
  bestCode: string | null;
  saving: number | null;
  results: CouponResult[];
}

export interface Settings {
  globalCodes: string[];
  domainCodes: Record<string, string[]>;
  includeStarterCodes: boolean;
  includePageCodes: boolean;
  testDelayMs: number;
  communityEnabled: boolean;
  contributeAnonymous: boolean;
  apiBaseUrl: string;
}

export interface CommunityCoupon {
  code: string;
  score: number;
  confidence: "verified" | "promising" | "new";
  successes: number;
  failures: number;
  uniqueTesters: number;
  lastSuccess: string | null;
  averageSavingCents: number | null;
  currency: string | null;
  source: "community" | "page" | "merchant" | "admin";
}

export interface CommunityCouponResponse {
  domain: string;
  coupons: CommunityCoupon[];
  generatedAt: string;
  privacy: "domain-only";
}

export interface CommunityStatus {
  state: "disabled" | "loading" | "online" | "offline";
  count: number;
  message: string;
}

export interface HistoryItem {
  id: string;
  domain: string;
  date: string;
  bestCode: string | null;
  saving: number | null;
  currency: string | null;
  testedCount: number;
}

export interface RuntimeMessage {
  type: "CODECLAIR_PROGRESS";
  payload: TestProgress;
}

export const DEFAULT_SETTINGS: Settings = {
  globalCodes: [],
  domainCodes: {},
  includeStarterCodes: true,
  includePageCodes: true,
  testDelayMs: 1400,
  communityEnabled: true,
  contributeAnonymous: false,
  apiBaseUrl: "https://codeclair-community.kazlab.workers.dev"
};

export const STARTER_CODES = [
  "WELCOME10",
  "BIENVENUE10",
  "WELCOME15",
  "WELCOME20",
  "WELCOME",
  "BIENVENUE",
  "FIRST10",
  "FIRST15",
  "FIRST20",
  "FIRSTORDER",
  "NEW10",
  "NEW15",
  "NEW20",
  "NEWUSER",
  "SAVE10",
  "SAVE15",
  "SAVE20",
  "OFF10",
  "OFF15",
  "OFF20",
  "FREESHIP",
  "FREESHIPPING",
  "LIVRAISON",
  "MERCI10",
  "VIP10",
  "VIP15"
];
