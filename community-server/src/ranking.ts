export interface CouponAggregate {
  code: string;
  source: "community" | "page" | "merchant" | "admin";
  successes: number;
  failures: number;
  uniqueTesters: number;
  lastSuccess: string | null;
  averageSavingCents: number | null;
  currency: string | null;
}

export interface RankedCoupon extends CouponAggregate {
  score: number;
  confidence: "verified" | "promising" | "new";
}

const SOURCE_TRUST: Record<CouponAggregate["source"], number> = {
  admin: 1,
  merchant: 0.95,
  community: 0.65,
  page: 0.4
};

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

export function rankCoupon(coupon: CouponAggregate, now = new Date()): RankedCoupon {
  const attempts = coupon.successes + coupon.failures;
  const bayesianSuccess = (coupon.successes + 1) / (attempts + 3);
  const daysSinceSuccess = coupon.lastSuccess
    ? Math.max(0, (now.getTime() - new Date(coupon.lastSuccess).getTime()) / 86_400_000)
    : 180;
  const recency = Math.exp(-daysSinceSuccess / 45);
  const testerCoverage = clamp(Math.log1p(coupon.uniqueTesters) / Math.log(8));
  const savingValue = clamp((coupon.averageSavingCents ?? 0) / 5000);
  const sourceTrust = SOURCE_TRUST[coupon.source];

  const rawScore = 100 * (
    0.45 * bayesianSuccess +
    0.25 * recency +
    0.15 * testerCoverage +
    0.1 * savingValue +
    0.05 * sourceTrust
  );
  const score = Math.round(clamp(rawScore / 100) * 1000) / 10;

  let confidence: RankedCoupon["confidence"] = "new";
  if (coupon.successes >= 3 && coupon.uniqueTesters >= 3 && bayesianSuccess >= 0.6 && daysSinceSuccess <= 30) {
    confidence = "verified";
  } else if (coupon.successes >= 1 && bayesianSuccess >= 0.4 && daysSinceSuccess <= 60) {
    confidence = "promising";
  }

  return { ...coupon, score, confidence };
}

export function rankCoupons(coupons: CouponAggregate[], now = new Date()): RankedCoupon[] {
  return coupons
    .map((coupon) => rankCoupon(coupon, now))
    .filter((coupon) => coupon.successes > 0 || coupon.failures < 3)
    .sort((left, right) => right.score - left.score || right.successes - left.successes)
    .slice(0, 25);
}
